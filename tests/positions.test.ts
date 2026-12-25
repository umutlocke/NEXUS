import { expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { Roster } from '../core/roster'
import { History } from '../core/history'
import { positionDraft, templates } from '../shared/positions'
import { teamAction, initialPolicy } from '../shared/api'
import { profileExport } from '../shared/profiles'
it('stellt 17 getrennte Vorlagen ohne automatische Rechte bereit', () => {
  expect(new Set(templates.map((t) => t[1])).size).toBe(17)
  for (const [, name] of templates) {
    const draft = positionDraft(name)
    expect(draft.brief).toBeTruthy()
    expect(teamAction.safeParse({ ...draft, id: undefined, type: 'position' }).success).toBe(true)
    expect(draft.policy).toEqual(initialPolicy)
    draft.policy.online = 'allow'
    expect(positionDraft(name).policy.online).toBe('ask')
  }
  expect(positionDraft('unbekannt').name).toBe('')
})
it('speichert und entfernt die Beschreibung unabhängig von Profilen und Rechten', () => {
  const db = new History(':memory:')
  try {
    expect(db.team.list().positions).toEqual([])
    const draft = positionDraft('Reviewer')
    const id = db.team.save({
      ...draft,
      type: 'position',
      id: undefined,
      name: 'Abnahme',
      brief: 'Nur lokal',
    })
    const agent = db.team.save({
      type: 'agent',
      name: 'Atlas',
      provider: 'codex',
      position: id,
      instructions: '',
      model: '',
    })
    db.team.save({ type: 'position', id, name: 'Prüfung', unit: null, policy: initialPolicy })
    const team = db.team.list()
    expect(team.positions[0]).toMatchObject({ name: 'Prüfung', brief: 'Nur lokal' })
    expect(profileExport(team.agents, true)).not.toContain('Nur lokal')
    const run = db.beginWithContext(
      { prompt: 'Test', author: 'codex', mode: 'direct', agents: { codex: agent } },
      () => true,
    )
    expect(JSON.stringify(run.cast)).not.toContain('Nur lokal')
    db.team.save({ ...team.positions[0], type: 'position', brief: '' })
    expect(db.team.list().positions[0].brief).toBeUndefined()
  } finally {
    db.close()
  }
})
it('verhindert Teiländerungen bei SQLite-Fehlern und begrenzt die Länge', () => {
  const db = new DatabaseSync(':memory:')
  try {
    const roster = new Roster(db)
    const action = {
      type: 'position' as const,
      name: 'Review',
      brief: 'Test',
      unit: null,
      policy: initialPolicy,
    }
    expect(teamAction.safeParse({ ...action, brief: 'x'.repeat(601) }).success).toBe(false)
    db.exec(
      "CREATE TRIGGER broken BEFORE INSERT ON position_briefs BEGIN SELECT RAISE(ABORT,'Testfehler'); END",
    )
    expect(() => roster.save(action)).toThrow('Testfehler')
    expect(roster.list().positions).toHaveLength(0)
  } finally {
    db.close()
  }
})
