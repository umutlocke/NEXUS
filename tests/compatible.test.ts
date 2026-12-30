import { it, expect, vi } from 'vitest'
import { createServer } from 'node:http'
import { connection, endpoint } from '../core/compatible'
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
