import { it, expect, vi } from 'vitest'
import { createServer } from 'node:http'
import { connection, endpoint } from '../core/compatible'
import { Harness } from '../core/harness'
import { History } from '../core/history'
import { Providers } from '../core/providers'
const cfg = { base: 'https://example.org/v1', key: false, model: 'org/x:small' }
it.each([
  'http://example.org/v1',
  'https://user@example.org/v1',
  'https://example.org/v1?key=x',
  'http://127.1:8000/v1',
  'http://127.0.0.1/v1',
  'https://example.org/../v1',
])('verwirft %s', (base) => expect(() => endpoint({ ...cfg, base })).toThrow())
it('bindet Kennung und Zugang an ein Ziel', () => {
  expect(endpoint(cfg).id).not.toBe(endpoint({ ...cfg, base: 'https://example.net/v1' }).id)
  expect(() =>
    connection({ ...cfg, base: 'http://127.0.0.1:8080/v1', key: true }, 'test-only'),
  ).toThrow()
  expect(() => connection(cfg, 'test-only')).toThrow()
  expect(() => connection({ ...cfg, key: true })).toThrow()
})
it('prüft Modell, Verbrauch, Abbruch, unvollständige Antwort und Weiterleitung', async () => {
  let calls = 0,
    auth: string | undefined,
    request: any,
    path = ''
  const server = createServer(async (req, res) => {
    calls++
    auth = req.headers.authorization
    path = req.url ?? ''
    let input = ''
    for await (const b of req) input += b
    request = JSON.parse(input)
    res.writeHead(calls === 2 ? 307 : 200, { 'content-type': 'application/json', location: '/bad' })
    if (calls === 4) return
    res.end(
      JSON.stringify({
        choices: [{ message: { content: 'ok' }, finish_reason: calls === 3 ? 'length' : 'stop' }],
        usage: { total_tokens: 12 },
      }),
    )
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error()
    const c = connection({ ...cfg, base: 'http://127.0.0.1:' + address.port + '/v1' })
    const ctrl = new AbortController(),
      report = vi.fn()
    const run = (id = c.id) => c.invoke(id, 'Test', ctrl.signal, vi.fn(), report)
    await expect(run(endpoint(cfg).id)).rejects.toThrow('Ziel')
    expect(await run()).toBe('ok')
    expect(path).toBe('/v1/chat/completions')
    expect(auth).toBeUndefined()
    expect(request.model).toBe(cfg.model)
    expect(report).toHaveBeenCalledWith({ tokens: 12 })
    await expect(run()).rejects.toThrow('Verbindung')
    await expect(run()).rejects.toThrow('Textantwort')
    const check = expect(run()).rejects.toThrow('Stopp')
    await vi.waitFor(() => expect(calls).toBe(4))
    ctrl.abort(Error('Stopp'))
    await check
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
it('sendet wartende Aufträge und Folgefragen nie an ein anderes Ziel', async () => {
  const paths: string[] = []
  const pending: (() => void)[] = []
  const server = createServer((req, res) => {
    paths.push(req.url ?? '')
    pending.push(() => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const db = new History(':memory:')
  try {
    const { port } = server.address() as import('node:net').AddressInfo
    const target = (path: string) =>
      connection({ ...cfg, base: `http://127.0.0.1:${port}/${path}/v1` })
    const providers = new Providers('.')
    providers.compatible = target('eins')
    const position = db.team.save({
      type: 'position',
      name: 'Test',
      unit: null,
      policy: { online: 'allow', review: 'allow', context: 'allow', paidModels: 'allow' },
    })
    const id = db.team.save({
      type: 'agent',
      name: 'API',
      position,
      instructions: '',
      model: providers.compatible.id,
      provider: 'compatible',
    })
    const h = new Harness(
      db,
      providers.invoke.bind(providers),
      () => {},
      (details) => details.some((x) => x.includes('Aktuelles Konto')),
    )
    const input = { mode: 'direct', author: 'compatible', agents: { compatible: id } }
    const state = (run: string) => db.runs().find((r) => r.id === run)!.state
    const first = h.start({ ...input, prompt: 'Erster' }, () => true)!
    const waiting = h.start({ ...input, prompt: 'Zweiter' }, () => true)!
    await vi.waitFor(() => expect(pending).toHaveLength(1))
    providers.compatible = target('zwei')
    pending[0]()
    await vi.waitFor(() => expect(state(first)).toBe('done'))
    await vi.waitFor(() => expect(state(waiting)).toBe('failed'))
    const context = { source: first, senders: ['compatible'] }
    const follow = h.start(
      { mode: 'direct', author: 'compatible', prompt: 'Weiter', context },
      () => true,
    )!
    await vi.waitFor(() => expect(state(follow)).toBe('failed'))
    expect(paths).toEqual(['/eins/v1/chat/completions'])
  } finally {
    db.close()
    server.closeAllConnections()
    server.close()
  }
})

it('bindet OpenRouter an den offiziellen Zielpfad und eine bewusste Schlüsselfreigabe', () => {
  const router = { base: 'https://openrouter.ai/api/v1', key: true, model: 'org/model:free' }
  expect(endpoint(router).notice).toContain('weitere Modellanbieter')
  expect(endpoint({ ...router, base: router.base + '/' }).id).toBe(endpoint(router).id)
  expect(
    endpoint({ ...router, base: 'https://openrouter.ai.example.org/api/v1' }).notice,
  ).toBeNull()
  expect(() => endpoint({ ...router, base: 'https://openrouter.ai/v1' })).toThrow(/OpenRouter/)
  expect(() => endpoint({ ...router, key: false })).toThrow(/OpenRouter/)
  expect(() => endpoint({ ...router, model: 'unspecified' })).toThrow(/OpenRouter/)
  expect(() => connection(router)).toThrow(/Schlüssel/)
  expect(connection(router, 'test-only').id).toBe(endpoint(router).id)
})
