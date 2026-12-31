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
    let allow = true
    let asked: string[] = []
    const h = new Harness(
      db,
      invoke,
      () => {},
      (details) => {
        asked = details
        return allow
      },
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
      { author: 'openai' },
      { author: 'anthropic' },
      { author: 'compatible' },
      { mode: 'review' },
      { vault: 'a'.repeat(24001) },
      { vault: 'ghp_' + 'a'.repeat(32) },
      { vault: 'Harmlos \u202egedreht' },
      { vault: 'Versteckt \u{e0041}\u{e0042}' },
      { author: 'studio' },
      { agents: {} },
    ])
      expect(() => h.start({ ...input, ...change }, () => true)).toThrow()
    expect(asked).toEqual([])
    allow = false
    expect(() => h.start(input, () => true)).toThrow('nicht freigegeben')
    expect(db.runs()).toHaveLength(0)
    expect(asked.join()).toContain('Obsidian-Notiz')
    allow = true
    const key = h.start(input, () => true)
    await vi.waitFor(() => expect(h.active).toBeNull())
    expect(invoke.mock.calls[0][1]).toContain('Private Notiz')
    expect(JSON.stringify(db.messages(key))).not.toContain('Private Notiz')
    expect(db.usage.totals().calls).toBe(1)
    const stored = db.inspect((raw) =>
      raw
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map(({ name }) => JSON.stringify(raw.prepare(`SELECT * FROM "${name}"`).all()))
        .join(),
    )
    expect(stored).not.toContain('Private Notiz')
    // The answer may repeat the note, so a follow-up must stay with the local model.
    const context = { source: key, senders: ['ollama'] }
    for (const author of ['codex', 'claude', 'openai', 'anthropic', 'compatible'])
      expect(() =>
        h.start({ author, mode: 'direct', prompt: 'Weiter', context }, () => true),
      ).toThrow('nicht wechseln')
    expect(() => h.start({ ...input, context }, () => true)).toThrow('Obsidian')
    expect(invoke).toHaveBeenCalledTimes(1)
  } finally {
    db.close()
  }
})
