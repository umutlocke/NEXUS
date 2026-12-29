import { it, expect } from 'vitest'
import { History } from '../core/history'
it('groups beyond the latest 50 and replaces independent assessments without ranking failures', async () => {
  const db = new History(':memory:')
  try {
    const log = db.usage
    for (let i = 0; i < 52; i++)
      await log.track({ item: 'a', source: i === 51 ? 'Chat' : 'Direkt' }, async () => 'ok')(
        'codex',
        '',
        new AbortController().signal,
        () => {},
        'v1',
      )
    const r = { id: 1, test: 1, verdict: -1, correction: 1 } as const
    log.rate(r)
    log.rate({ ...r, verdict: 1 })
    expect(log.overview({ scope: 'all', hours: 0 }).groups).toMatchObject([
      { source: 'Chat', attempts: 1 },
      {
        source: 'Direkt',
        attempts: 51,
        passed: 1,
        corrected: 1,
        positive: 1,
        negative: 0,
        unreviewed: 50,
      },
    ])
    expect(() => log.rate({ ...r, id: 500 })).toThrow()
    await expect(
      log.track({ item: 'a', source: 'Chat' }, async () => {
        throw Error()
      })('codex', '', new AbortController().signal, () => {}),
    ).rejects.toThrow()
    expect(() => log.rate({ ...r, id: 53 })).toThrow()
  } finally {
    db.close()
  }
})
