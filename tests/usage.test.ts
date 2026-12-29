import { it, expect, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { UsageLog } from '../core/usage'
import type { Invoke } from '../core/harness'
const db = new DatabaseSync(':memory:')
const log = new UsageLog(db)
afterEach(() => db.exec('DELETE FROM model_calls;DELETE FROM usage_rules'))
const defaults = { scope: 'all', calls: 0, tokens: 0, usd: 0, hours: 0 } as const
it('blocks missing USD after restart without creating a phantom attempt', async () => {
  log.save({ ...defaults, usd: 1 })
  await run(async () => 'ok')
  const reopened = new UsageLog(db)
  expect(reopened.overview({ scope: 'all', hours: 0 }).blocked).toBe('Kosten unbekannt')
  await expect(
    reopened.track(context, async () => 'bad')(
      'claude',
      '',
      new AbortController().signal,
      () => {},
    ),
  ).rejects.toThrow(/Kosten unbekannt/)
  expect(reopened.totals().calls).toBe(1)
  log.save(defaults)
  await run(async () => 'ok')
})
it('enforces rolling windows at the start boundary and separates projects', async () => {
  const id = '66033f18-802a-4ee1-92d2-b11cd360c742'
  db.exec("CREATE TABLE projects(id TEXT);INSERT INTO projects VALUES('" + id + "')")
  log.save({ ...defaults, scope: id, hours: 1, calls: 1 })
  const invoke = () =>
    log.track({ ...context, project: id }, async () => 'ok')(
      'codex',
      '',
      new AbortController().signal,
      () => {},
    )
  await invoke()
  await expect(invoke()).rejects.toThrow(/Projekt/)
  await run(async () => 'ok')
  expect(log.overview({ scope: 'none', hours: 0 }).totals.calls).toBe(1)
  db.prepare('UPDATE model_calls SET started=? WHERE project=?').run(Date.now() - 3600000, id)
  expect(log.overview({ scope: id, hours: 1 }).recent).toHaveLength(0)
  await invoke()
  expect(log.overview({ scope: id, hours: 0 }).totals.calls).toBe(2)
})
it('checks per-order tokens separately from all calls and rejects unsupported cost reporting', async () => {
  log.save({ ...defaults, scope: 'each', tokens: 10 })
  await run(async (_p, _q, _s, _f, _m, report) => {
    report?.({ tokens: 10, usd: 0.1 })
    return 'ok'
  })
  await expect(run(async () => 'bad')).rejects.toThrow(/Tokenlimit/)
  await log.track({ ...context, item: 'b' }, async () => 'ok')(
    'claude',
    '',
    new AbortController().signal,
    () => {},
  )
  log.save({ ...defaults, scope: 'none', usd: 1 })
  await expect(
    log.track({ ...context, item: 'c' }, async () => 'bad')(
      'codex',
      '',
      new AbortController().signal,
      () => {},
    ),
  ).rejects.toThrow(/Kosten unbekannt/)
  db.exec('DELETE FROM model_calls')
  await expect(
    log.track(context, async () => 'bad')('codex', '', new AbortController().signal, () => {}),
  ).rejects.toThrow(/USD-Meldung/)
  expect(log.totals().calls).toBe(0)
})
it('rejects invalid limits and limits reached by reported USD', async () => {
  expect(() => log.save({ ...defaults, usd: -1 })).toThrow()
  expect(() => log.save({ ...defaults, scope: 'each', hours: 1 })).toThrow()
  log.save({ ...defaults, usd: 0.03 })
  await run(async (_p, _q, _s, _f, _m, report) => {
    report?.({ usd: 0.03 })
    return 'ok'
  })
  await expect(run(async () => 'bad')).rejects.toThrow(/Kostenlimit/)
})
const context = { source: 'Direkt', item: 'a' } as const
const run = (invoke: Invoke, signal = new AbortController().signal) =>
  log.track(context, invoke)('claude', 'PRIVATE', signal, () => {})
it('counts attempts once, keeps zero separate from missing and stores no content', async () => {
  await run(async (_p, _q, _s, _f, _m, report) => {
    report?.({ tokens: 1 })
    report?.({ tokens: 12, usd: 0 })
    return 'PRIVATE'
  })
  await expect(
    run(async () => {
      throw Error('PRIVATE')
    }),
  ).rejects.toThrow()
  expect(log.totals()).toEqual({ calls: 2, tokens: 12, usd: 0, missingTokens: 1, missingUsd: 1 })
  expect(JSON.stringify(db.prepare('SELECT * FROM model_calls').all())).not.toContain('PRIVATE')
})
it('recovers interrupted attempts once across repeated starts', () => {
  db.exec(
    "INSERT INTO model_calls(source,item,project,provider,model,started,state) VALUES('Chat','a','','codex','',123,'läuft')",
  )
  new UsageLog(db)
  const again = new UsageLog(db)
  expect(again.recent()).toMatchObject([
    { state: 'unterbrochen', tokens: null, usd: null, ms: null },
  ])
  expect(again.totals().calls).toBe(1)
})
it('preserves reported values on abort and ignores invalid numbers and pre-cancelled runs', async () => {
  const c = new AbortController()
  await run(async (_p, _q, _s, _f, _m, report) => {
    report?.({ tokens: 0, usd: 0.03 })
    c.abort()
    return ''
  }, c.signal)
  await expect(run(async () => '', c.signal)).rejects.toThrow()
  await run(async (_p, _q, _s, _f, _m, report) => {
    report?.({ tokens: -1, usd: Infinity })
    return ''
  })
  expect(log.recent()).toMatchObject([
    { tokens: null, usd: null },
    { state: 'abgebrochen', tokens: 0, usd: 0.03 },
  ])
})
