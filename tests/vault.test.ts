import { expect, it, vi } from 'vitest'
import { History } from '../core/history'
import { Harness } from '../core/harness'
it('limits vault text to approved local direct calls without persisting the source', async () => {
  const db = new History(':memory:')
  try {
    const position = db.team.save({
      type: 'position',
      name: 'Test',
      unit: null,
      policy: { context: 'ask', review: 'allow', online: 'allow' },
    })
    const id = db.team.save({
      type: 'agent',
      name: 'Atlas',
      provider: 'ollama',
      model: 'mini',
      position,
      instructions: '',
    })
    const invoke = vi.fn(async (_p: string, _q: string) => 'Antwort')
    let allow = false
    const h = new Harness(
      db,
      invoke,
      () => {},
      () => allow,
    )
    const input = {
      author: 'ollama',
      mode: 'direct',
      agents: { ollama: id },
      prompt: 'Frage',
      vault: 'Private Notiz',
    }
    for (const change of [
      { author: 'codex' },
      { author: 'claude' },
      { mode: 'review' },
      { vault: 'a'.repeat(24001) },
      { vault: 'ghp_' + 'a'.repeat(32) },
      {},
    ])
      expect(() => h.start({ ...input, ...change }, () => true)).toThrow()
    expect(db.runs()).toHaveLength(0)
    allow = true
    const key = h.start(input, () => true)
    await vi.waitFor(() => expect(h.active).toBeNull())
    expect(invoke.mock.calls[0][1]).toContain('Private Notiz')
    expect(JSON.stringify(db.messages(key))).not.toContain('Private Notiz')
    expect(db.usage.totals().calls).toBe(1)
  } finally {
    db.close()
  }
})
