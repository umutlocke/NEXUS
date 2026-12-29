import { it, expect, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { UsageLog } from '../core/usage'
import type { Invoke } from '../core/harness'
const db = new DatabaseSync(':memory:')
const log = new UsageLog(db)
afterEach(() => db.exec('DELETE FROM model_calls'))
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
