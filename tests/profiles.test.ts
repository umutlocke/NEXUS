import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { Roster } from '../core/roster'
import { teamAction, type ProfileData } from '../shared/api'
import {
  parseProfiles,
  profileExport,
  suggestNames,
  validateNames,
  maxProfileBytes,
} from '../shared/profiles'
const a: ProfileData = { name: 'Atlas', provider: 'codex', instructions: 'Nur intern', model: '' }
const b: ProfileData = {
  name: 'Nova',
  provider: 'claude',
  instructions: 'Überprüfen',
  model: 'sonnet',
}

it('liest die gemeinsame Beispieldatei und kann beide Profile ohne Hinweise weitergeben', () => {
  const data = readFileSync(
    new URL('./fixtures/beta/Beispiel-Profile.json', import.meta.url),
    'utf8',
  )
  const profiles = parseProfiles(data)
  expect(profiles.every((p) => p.instructions.length > 0)).toBe(true)
  expect(teamAction.safeParse({ type: 'import-profiles', profiles }).success).toBe(true)
  expect(parseProfiles(profileExport(profiles, false))).toEqual([
    { name: 'Atlas', provider: 'codex', model: '', instructions: '' },
    { name: 'Nova', provider: 'claude', model: '', instructions: '' },
  ])
})

it('exportiert nur freigegebene Felder und blendet Hinweise standardmäßig aus', () => {
  const full = {
    ...a,
    id: 'intern',
    position: 'Entwicklung',
    state: 'active',
    policy: { online: 'allow' },
    body: 'privat',
  }
  const text = profileExport([full], false)
  expect(JSON.parse(text)).toEqual({
    format: 'nexus-profiles-1',
    profiles: [{ name: 'Atlas', provider: 'codex', model: '' }],
  })
  expect(parseProfiles(text)[0].instructions).toBe('')
  expect(parseProfiles('\uFEFF' + profileExport([full, b], true))).toEqual([a, b])
})
it('verwirft fremde Rechte, Modelloptionen, zusätzliche Steuerfelder und unbekannte Formate', () => {
  for (const extra of [
    { model: '--help' },
    { position: null },
    { id: 'test' },
    { state: 'active' },
    { policy: {} },
    { provider: 'local' },
    { name: 'a\0b' },
    { name: 'a\ud800' },
    { instructions: 'a'.repeat(2001) },
  ]) {
    const profiles = [a, { ...b, ...extra }]
    expect(() => parseProfiles(JSON.stringify({ format: 'nexus-profiles-1', profiles }))).toThrow(
      'Ungültige',
    )
    expect(teamAction.safeParse({ type: 'import-profiles', profiles }).success).toBe(false)
  }
  for (const text of [
    '{',
    'null',
    '{"format":"v2"}',
    JSON.stringify({ format: 'nexus-profiles-1', profiles: [] }),
  ])
    expect(() => parseProfiles(text)).toThrow('Ungültige')
})
it('begrenzt Profilanzahl und Dateigröße', () => {
  expect(() => profileExport(Array(51).fill(a), true)).toThrow()
  expect(() => parseProfiles('ä'.repeat(maxProfileBytes / 2 + 1))).toThrow('768')
  expect(
    teamAction.safeParse({ type: 'import-profiles', profiles: Array(51).fill(a) }).success,
  ).toBe(false)
})
it('schlägt auch bei Unicode und wiederholten Konflikten gültige Namen vor', () => {
  const name = 'X'.repeat(39) + '🚀1234567'
  const used = ['ATLAS', 'Atlas (Kopie)', name, 'Änne']
  const names = suggestNames([a, a, { ...a, name }, { ...b, name: 'A\u0308nne' }], used)
  expect(names[0]).toBe('Atlas (Kopie 2)')
  expect(names[1]).toBe('Atlas (Kopie 3)')
  expect(names.every((n) => n.length <= 48 && n.endsWith(')'))).toBe(true)
  expect(validateNames(names, used).filter(Boolean)).toHaveLength(0)
})
it('erstellt neue inaktive Profile ohne Position und ohne Zugriff auf altes Wissen', () => {
  const db = new History(':memory:')
  try {
    const position = db.team.save({
      type: 'position',
      name: 'Test',
      unit: null,
      policy: { online: 'allow', contact: 'allow', review: 'allow', context: 'allow' },
    })
    const original = db.team.save({ type: 'agent', ...a, position })
    const note = db.memory.edit({
      type: 'save',
      form: { title: 'Intern', body: 'Nur Atlas', grants: [original] },
    })!
    db.team.save({ type: 'state', id: original, state: 'archived' })
    expect(() => db.team.save({ type: 'import-profiles', profiles: [b, a] })).toThrow('vergeben')
    expect(db.team.list().agents).toHaveLength(1)
    const ids = db.team.save({ type: 'import-profiles', profiles: [{ ...a, name: 'Kopie' }, b] })
    expect(new Set([...ids, original]).size).toBe(3)
    expect(
      db.team
        .list()
        .agents.filter((agent) => ids.includes(agent.id))
        .every((agent) => agent.state === 'inactive' && agent.position === null),
    ).toBe(true)
    expect(() =>
      db.begin({ mode: 'direct', author: 'codex', prompt: 'Test', agents: { codex: ids[0] } }),
    ).toThrow()
    db.team.save({ type: 'agent', id: ids[0], ...a, name: 'Kopie', position })
    db.team.save({ type: 'state', id: ids[0], state: 'active' })
    expect(() =>
      db.begin(
        {
          mode: 'direct',
          author: 'codex',
          prompt: 'Test',
          agents: { codex: ids[0] },
          knowledge: [{ id: note.id, version: 1, summary: false }],
        },
        () => true,
      ),
    ).toThrow(/freigegeben/)
    expect(db.runs()).toEqual([])
  } finally {
    db.close()
  }
})
it('rollt auch bei einem Speicherfehler nach dem ersten Profil alles zurück', () => {
  const db = new DatabaseSync(':memory:')
  try {
    const roster = new Roster(db)
    db.exec(
      "CREATE TRIGGER broken BEFORE INSERT ON agents WHEN NEW.name='Nova' BEGIN SELECT RAISE(ABORT,'Testfehler'); END",
    )
    expect(() => roster.save({ type: 'import-profiles', profiles: [a, b] })).toThrow('Testfehler')
    expect(roster.list().agents).toEqual([])
    expect(roster.save({ type: 'import-profiles', profiles: [a] })).toHaveLength(1)
  } finally {
    db.close()
  }
})
