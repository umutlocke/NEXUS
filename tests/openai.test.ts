import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createServer } from 'node:http'
import { Providers } from '../core/providers'
import { processes } from '../core/processes'

const real = globalThis.fetch
const p = new Providers('.')
const key = 'dummy-private-value'
const delta = (text: string) =>
  'data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: text }) + '\r\n\r\n'
const end = (total_tokens?: number) =>
  'data: ' +
  JSON.stringify({
    type: 'response.completed',
    response: { status: 'completed', usage: { total_tokens } },
  }) +
  '\n\n'
let status = 200,
  body = '',
  hang = false,
  received: any,
  requests = 0
const server = createServer(async (req, res) => {
  requests++
  let input = ''
  for await (const part of req) input += part
  received = { body: JSON.parse(input), auth: req.headers.authorization }
  res.writeHead(status, { 'Content-Type': 'text/event-stream', Location: '/bad' })
  res.write(body.slice(0, 8))
  if (!hang) res.end(body.slice(8))
})
beforeEach(async () => {
  status = 200
  body = delta('Grüße') + delta('!') + end(17)
  hang = false
  requests = 0
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error()
  vi.stubGlobal('fetch', (url: string, options: RequestInit) => {
    expect(url).toBe('https://api.openai.com/v1/responses')
    return real('http://127.0.0.1:' + address.port, options)
  })
  p.api = {
    use: async (slot, work) => {
      expect(slot).toBe('openai')
      return work(key)
    },
  }
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})
function call(controller = new AbortController(), publish = vi.fn(), report = vi.fn()) {
  return p.invoke('openai', 'Test', controller.signal, publish, 'gpt-5.4-mini', report, 'low')
}
it('streamt kumulativ und meldet nur gemessene Tokens', async () => {
  const publish = vi.fn(),
    report = vi.fn()
  expect(await call(undefined, publish, report)).toBe('Grüße!')
  expect(publish.mock.calls).toEqual([['Grüße'], ['Grüße!']])
  expect(report.mock.calls).toEqual([[{ tokens: 17 }]])
  expect(received).toEqual({
    auth: 'Bearer ' + key,
    body: {
      input: 'Test',
      store: false,
      stream: true,
      model: 'gpt-5.4-mini',
      reasoning: { effort: 'low' },
    },
  })
})
it.each([
  [401, 'Schlüssel'],
  [429, 'Kontingent'],
  [307, 'Verbindung'],
  [500, 'Verbindung'],
] as const)('HTTP %i ohne Wiederholung', async (code, msg) => {
  status = code
  body = key
  await expect(call()).rejects.toThrow(msg)
  expect(requests).toBe(1)
})
it('bricht bei fehlendem Abschluss ab', async () => {
  body = delta('Teil')
  await expect(call()).rejects.toThrow('Verbindung')
})
it('fehlender Verbrauch bleibt unbekannt', async () => {
  body = delta('OK') + end()
  const report = vi.fn()
  await call(undefined, undefined, report)
  expect(report).toHaveBeenCalledWith({})
})
it.each(['Nutzer', 'Zeitlimit'])('beendet offenen Stream bei %s', async (reason) => {
  hang = true
  const c = new AbortController()
  if (reason === 'Zeitlimit') vi.spyOn(AbortSignal, 'timeout').mockReturnValue(c.signal)
  const task = call(reason === 'Nutzer' ? c : undefined)
  const check = expect(task).rejects.toThrow(reason)
  await vi.waitFor(() => expect(requests).toBe(1))
  c.abort(Error(reason))
  await check
})
it('bleibt bei Sperre oder deaktiviertem Zugang offline', async () => {
  vi.spyOn(processes, 'guard').mockImplementation(() => {
    throw Error('Notstopp')
  })
  await expect(call()).rejects.toThrow('Notstopp')
  vi.restoreAllMocks()
  p.api = undefined
  await expect(call()).rejects.toThrow('deaktiviert')
  expect(requests).toBe(0)
})
import { History } from '../core/history'
import { request } from '../shared/api'
it('prüft bezahlte Modelle separat vor der Übertragung', () => {
  const db = new History(':memory:')
  try {
    const input = { mode: 'direct', prompt: 'Test', author: 'openai' } as const
    expect(request.safeParse({ ...input, mode: 'review' }).success).toBe(false)
    expect(() => db.beginWithContext(input, () => true)).toThrow('Profil')
    for (const paidModels of ['deny', 'ask', 'allow'] as const) {
      const position = db.team.save({
        type: 'position',
        name: 'Position ' + paidModels,
        unit: null,
        policy: { online: 'allow', review: 'allow', context: 'allow', paidModels },
      })
      const id = db.team.save({
        type: 'agent',
        name: 'Profil ' + paidModels,
        position,
        instructions: '',
        model: 'gpt-5.4-mini',
        provider: 'openai',
      })
      const run = () => db.beginWithContext({ ...input, agents: { openai: id } }, () => false)
      if (paidModels === 'allow') expect(run().cast.openai?.model).toBe('gpt-5.4-mini')
      else expect(run).toThrow(paidModels === 'deny' ? 'verbietet' : 'nicht freigegeben')
    }
  } finally {
    db.close()
  }
})
import { capabilities } from '../shared/capabilities'
it('übersetzt die Profilauswahl ohne CLI-Fallback oder Dollar-Schätzung', async () => {
  const status = await p.probe('openai')
  expect(capabilities('openai', status, 'gpt-5.4:medium')).toMatchObject({
    available: true,
    access: 'api',
    usd: false,
  })
  const run = (model: string) =>
    p.invoke('openai', 'Test', new AbortController().signal, vi.fn(), model)
  await expect(run('gpt-5.4:unknown')).rejects.toThrow('Modell')
  expect(requests).toBe(0)
  await run('gpt-5.4:medium')
  expect(received.body).toMatchObject({ model: 'gpt-5.4', reasoning: { effort: 'medium' } })
})
it('verwirft unvollständige Antworten und erfasst gemeldete Token', async () => {
  body = delta('Teil') + end(4).replaceAll('completed', 'incomplete')
  const report = vi.fn()
  await expect(call(undefined, undefined, report)).rejects.toThrow('nicht vollständig')
  expect(report).toHaveBeenCalledWith({ tokens: 4 })
})
import { Harness } from '../core/harness'
it('führt einen freigegebenen Direktauftrag über K02 aus und sperrt bei USD-Limit', async () => {
  const db = new History(':memory:')
  try {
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
      model: 'gpt-5.4-mini:low',
      provider: 'openai',
    })
    const h = new Harness(db, p.invoke.bind(p), () => {})
    const input = { mode: 'direct', prompt: 'Test', author: 'openai', agents: { openai: id } }
    h.start(input, () => true)
    await vi.waitFor(() => expect(h.active).toBeNull())
    expect(db.runs()[0].state).toBe('done')
    expect(db.usage.totals()).toMatchObject({ calls: 1, tokens: 17, missingUsd: 1 })
    db.usage.save({ scope: 'all', calls: 0, tokens: 0, hours: 0, usd: 1 })
    h.start(input, () => true)
    await vi.waitFor(() => expect(h.active).toBeNull())
    expect(requests).toBe(1)
  } finally {
    db.close()
  }
})
it.each([
  ['openai', 'gpt-5.4-mini:low', 'Recht entzogen'],
  ['openai', 'gpt-5.4-mini:low', 'Zugang deaktiviert'],
  ['anthropic', 'claude-sonnet-4-6', 'Recht entzogen'],
  ['anthropic', 'claude-sonnet-4-6', 'Zugang deaktiviert'],
  ['compatible', 'compat:' + 'a'.repeat(32), 'Recht entzogen'],
  ['compatible', 'compat:' + 'a'.repeat(32), 'Zugang deaktiviert'],
] as const)(
  'startet einen wartenden API-Auftrag nicht mehr · %s · %s · %s',
  async (author, model, change) => {
    const db = new History(':memory:')
    try {
      const role = {
        type: 'position',
        name: 'Test',
        unit: null,
        policy: { online: 'allow', review: 'allow', context: 'allow', paidModels: 'allow' },
      }
      const position = db.team.save(role)
      const id = db.team.save({
        type: 'agent',
        name: 'API',
        position,
        instructions: '',
        model,
        provider: author,
      })
      let ready = true
      let finish = (_text: string) => {}
      const calls: string[] = []
      const h = new Harness(
        db,
        (_p, prompt) => {
          calls.push(prompt)
          return new Promise((resolve) => (finish = resolve))
        },
        () => {},
      )
      const start = (prompt: string) =>
        h.start({ mode: 'direct', prompt, author, agents: { [author]: id } }, () => ready)
      start('Erster')
      const waiting = start('Zweiter')
      await vi.waitFor(() => expect(calls).toHaveLength(1))
      if (change === 'Zugang deaktiviert') ready = false
      else db.team.save({ ...role, id: position, policy: { ...role.policy, paidModels: 'deny' } })
      finish('Antwort')
      await vi.waitFor(() => expect(db.runs().find((r) => r.id === waiting)!.state).toBe('stopped'))
      expect(calls).toHaveLength(1)
    } finally {
      db.close()
    }
  },
)
