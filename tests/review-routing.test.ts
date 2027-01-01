import { it, expect, vi } from 'vitest'
import { History } from '../core/history'
import { Harness } from '../core/harness'
import { reviewOptions, reviewer, type Request } from '../shared/api'

function setup() {
  const db = new History(':memory:')
  const position = db.team.save({
    type: 'position',
    name: 'Team',
    unit: null,
    policy: { review: 'allow', online: 'allow', context: 'allow' },
  })
  const agent = (provider: 'codex' | 'ollama', name: string) =>
    db.team.save({ type: 'agent', provider, name, position, model: 'mini', instructions: '' })
  const agents = { codex: agent('codex', 'Prüfung'), ollama: agent('ollama', 'Entwurf') }
  const input: Request = { mode: 'review', author: 'ollama', agents, prompt: 'Aufgabe' }
  return { db, agents, input }
}
it('schließt Selbstprüfung und reine Direktanbieter aus', () => {
  expect(reviewOptions('codex')).toEqual(['claude', 'ollama', 'studio'])
  expect(reviewOptions('compatible')).toEqual([])
})
it('blockiert fehlende Freigabe, dritte Empfänger und nicht verfügbare Modelle', () => {
  const { db, input, agents } = setup()
  try {
    expect(() => db.begin(input)).toThrow('nicht freigegeben')
    expect(() =>
      db.begin({ ...input, agents: { ...agents, claude: agents.codex } }, () => true),
    ).toThrow()
    const h = new Harness(
      db,
      async () => '',
      () => {},
      () => true,
    )
    expect(() => h.start(input, (p, m) => p !== 'codex' || m !== 'mini')).toThrow('Modell')
    expect(db.runs()).toEqual([])
  } finally {
    db.close()
  }
})
it('bindet gemischte Reviews, Folgefragen und Neustart an dieselben Profile', async () => {
  const { db, input } = setup()
  try {
    const calls: string[] = []
    let finish!: () => void
    const done = new Promise<void>((r) => {
      finish = r
    })
    const h = new Harness(
      db,
      async (p) => {
        calls.push(p)
        return 'Text'
      },
      () => {
        if (!h.active) finish()
      },
      (details) => details.some((d) => d.includes('Gemischtes Review')),
    )
    const source = h.start(input, () => true)
    await done
    expect(calls).toEqual(['ollama', 'codex'])
    const next = db.begin(
      { ...input, agents: undefined, context: { source, senders: ['codex'] } },
      () => true,
    )
    db.add(next, 'ollama', 'Entwurf')
    db.finish(next, 'stopped')
    const reopened = db.reopen(next)
    expect(reviewer(reopened.input.author, reopened.cast)).toBe('codex')
    expect(reopened.selected.map((m) => m.sender)).toEqual(['codex'])
  } finally {
    db.close()
  }
})
it('gibt nach Widerruf während des Entwurfs nichts an den Reviewer weiter', async () => {
  const { db, input } = setup()
  try {
    let online = true
    let finish!: () => void
    const done = new Promise<void>((r) => {
      finish = r
    })
    const h = new Harness(
      db,
      async () => {
        online = false
        return 'Entwurf'
      },
      () => {
        if (!h.active) finish()
      },
      () => true,
    )
    const id = h.start(input, (p) => p !== 'codex' || online)
    await done
    expect(db.messages(id).map((m) => m.sender)).toEqual(['user', 'ollama'])
    expect(db.runs()[0].state).toBe('failed')
  } finally {
    db.close()
  }
})
it('übergibt nach einem Notstopp im Entwurf nichts an die Online-Prüfung', async () => {
  const { db, input } = setup()
  try {
    const calls: string[] = []
    const h = new Harness(
      db,
      (p, _prompt, signal) => {
        calls.push(p)
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('beendet')), { once: true }),
        )
      },
      () => {},
      () => true,
    )
    const id = h.start(input, () => true)
    await vi.waitFor(() => expect(calls).toEqual(['ollama']))
    db.queue.halt()
    await vi.waitFor(() => expect(db.runs()[0].state).toBe('stopped'))
    expect(calls).toEqual(['ollama'])
    expect(db.messages(id).map((m) => m.sender)).toEqual(['user'])
  } finally {
    db.close()
  }
})
it('schickt Obsidian-Notizen weder in ein Review noch an einen zweiten Empfänger', () => {
  const { db, input } = setup()
  try {
    const calls: string[] = []
    const h = new Harness(
      db,
      async (p) => {
        calls.push(p)
        return 'Text'
      },
      () => {},
      () => true,
    )
    const secret = { ...input, vault: 'Private Notiz' }
    expect(() => h.start(secret, () => true)).toThrow('Obsidian nur')
    expect(() => h.start({ ...secret, mode: 'direct' }, () => true)).toThrow()
    expect(calls).toEqual([])
    expect(db.runs()).toEqual([])
  } finally {
    db.close()
  }
})
