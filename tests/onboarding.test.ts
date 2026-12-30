import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { initialPolicy, rightKeys } from '../shared/api'
import {
  blank,
  draft as draftShape,
  newRole,
  offered,
  onboardingAction,
  plain,
  problems,
  steps,
  suggestPerson,
  type Draft,
} from '../shared/onboarding'
import { starters, structure } from '../shared/templates'

let root: string, history: History
const path = () => join(root, 'nexus.sqlite')
beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-onboarding-')))
  history = new History(path())
})
afterEach(() => {
  history.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})
const reopen = () => {
  history.close()
  history = new History(path())
}
const from = (id: string): Draft => {
  const t = starters.find((s) => s.id === id)!
  return { ...blank(), template: id, units: plain(t).units, roles: plain(t).roles.map(newRole) }
}
const staffed = () => {
  const d = from('software')
  d.workspace = 'Werkbank'
  d.organization = 'Beispiel GmbH'
  d.providers = ['codex', 'ollama']
  Object.assign(d.roles[0], { provider: 'codex', person: 'Atlas' })
  Object.assign(d.roles[1], { provider: 'ollama', person: 'Nova', model: 'qwen3:8b' })
  return d
}
const apply = (draft: Draft) => history.onboarding.act({ type: 'apply', draft })
const folder = (name: string) => {
  mkdirSync(join(root, name))
  return join(root, name)
}

it.each(starters.map((t) => [t.id, t] as const))(
  'Vorlage %s ist gültig und rechtefrei',
  (id, t) => {
    const { id: _, name, description, ...data } = t
    expect(name && description).toBeTruthy()
    // The strict schema has no field for rights, providers or models.
    expect(structure.parse(data)).toEqual(data)
    expect(problems(from(id), { agents: [] })).toEqual([])
    apply(from(id))
    const team = history.team.list()
    expect(team.positions.map((p) => p.name).sort()).toEqual(t.roles.map((r) => r.name).sort())
    for (const p of team.positions) expect(p.policy).toEqual(initialPolicy)
    expect(team.agents).toEqual([])
  },
)
it('bietet die gewünschten Vorlagen an', () => {
  expect(starters.map((t) => t.id)).toEqual([
    'empty',
    'software',
    'startup',
    'research',
    'assistant',
    'projects',
  ])
  const rights = JSON.stringify(starters)
  for (const key of [...rightKeys, ...offered]) expect(rights).not.toContain('"' + key + '"')
})

it('beginnt leer und meldet vorhandene Arbeit', () => {
  expect(history.onboarding.read()).toMatchObject({ status: 'new', fresh: true, step: 'welcome' })
  history.team.save({ type: 'unit', name: 'Vorhanden', parent: null })
  expect(history.onboarding.read().fresh).toBe(false)
})
it('merkt sich jeden Schritt über einen Neustart', () => {
  const draft = { ...staffed(), skipped: ['projects' as const] }
  for (const step of steps) {
    history.onboarding.act({ type: 'save', step, draft })
    reopen()
    expect(history.onboarding.read()).toMatchObject({ status: 'open', step, draft })
  }
  // Nothing is created before the summary is confirmed.
  expect(history.team.list()).toEqual({ units: [], positions: [], agents: [] })
  history.onboarding.act({ type: 'hide' })
  reopen()
  expect(history.onboarding.read()).toMatchObject({ status: 'skipped', step: 'summary', draft })
  expect(history.onboarding.act({ type: 'restart' })).toMatchObject({
    step: 'welcome',
    draft: blank(),
  })
})
it('legt Struktur, Mitarbeiter und Projekte gemeinsam an', () => {
  const project = folder('projekt')
  expect(history.onboarding.addFolder(project).folders).toEqual([project])
  expect(history.projects.list()).toEqual([])
  const result = apply(staffed())
  expect(result).toMatchObject({
    status: 'done',
    workspace: 'Werkbank',
    draft: blank('Werkbank'),
    folders: [],
    applied: { units: 4, positions: 5, agents: 2, projects: 1 },
  })
  const { units, positions, agents } = history.team.list()
  const top = units.find((u) => u.name === 'Beispiel GmbH')!
  expect(units.filter((u) => u.parent === top.id)).toHaveLength(3)
  const owner = positions.find((p) => p.name === 'Produktleitung')!
  expect(owner.unit).toBe(units.find((u) => u.name === 'Produkt')!.id)
  expect(agents).toMatchObject([
    { name: 'Atlas', provider: 'codex', position: owner.id, model: '', instructions: owner.brief },
    { name: 'Nova', provider: 'ollama', model: 'qwen3:8b' },
  ])
  // Opened for reading only. Writing needs its own approval in every session.
  expect(history.projects.list()).toMatchObject([{ root: project, writable: false }])
  expect(history.runs()).toEqual([])
})
it('erteilt nur einzeln gewählte Rechte', () => {
  const draft = staffed()
  draft.roles[0].rights = { filesRead: 'ask', review: 'allow' }
  apply(draft)
  const { positions } = history.team.list()
  expect(positions.find((p) => p.name === 'Produktleitung')!.policy).toEqual({
    ...initialPolicy,
    filesRead: 'ask',
    review: 'allow',
  })
  expect(positions.find((p) => p.name === 'IT-Sicherheit')!.policy).toEqual(initialPolicy)
  const paid = structuredClone(draft) as { roles: { rights: object }[] }
  paid.roles[0].rights = { paidModels: 'allow' }
  expect(draftShape.safeParse(paid).success).toBe(false)
  expect(draftShape.safeParse({ ...draft, providers: ['openai'] }).success).toBe(false)
})
it('lässt übersprungene Schritte ohne Wirkung und behält die Eingaben', () => {
  history.onboarding.addFolder(folder('projekt'))
  const draft = staffed()
  draft.roles[0].rights = { review: 'allow' }
  draft.skipped = ['organization', 'projects', 'providers', 'rights']
  const { applied, workspace } = apply(draft)
  expect(applied).toMatchObject({ units: 0, positions: 5, agents: 0, projects: 0 })
  expect(workspace).toBe('')
  expect(history.team.list().positions.every((p) => p.policy.review === 'ask' && !p.unit)).toBe(
    true,
  )
  expect(apply({ ...draft, skipped: ['team', 'organization'] }).applied).toMatchObject({
    units: 0,
    positions: 0,
    agents: 0,
  })
})
it('überschreibt vorhandene Einträge nicht', () => {
  const top = history.team.save({ type: 'unit', name: 'Bestand', parent: null })
  history.team.save({ type: 'unit', name: 'produkt', parent: top })
  const position = history.team.save({
    type: 'position',
    name: 'PRODUKTLEITUNG',
    unit: top,
    brief: 'Bleibt',
    policy: { ...initialPolicy, online: 'deny' },
  })
  const agent = history.team.save({
    type: 'agent',
    name: 'Atlas',
    provider: 'claude',
    position,
    instructions: 'Original',
    model: 'sonnet',
  })
  const before = history.team.list()
  const draft = staffed()
  expect(() => apply(draft)).toThrow('„Atlas“ gibt es schon')
  expect(history.team.list()).toEqual(before)
  draft.roles[0].person = 'Vega'
  draft.roles[0].rights = { online: 'allow' }
  apply(draft)
  const after = history.team.list()
  for (const kind of ['units', 'positions', 'agents'] as const)
    expect(after[kind]).toEqual(expect.arrayContaining(before[kind]))
  expect(after.agents.find((a) => a.id === agent)!.instructions).toBe('Original')
  expect(after.agents.find((a) => a.name === 'Vega')!.position).toBe(position)
  expect(after.units).toHaveLength(5)
})
it('macht bei einem Fehler alles rückgängig und behält den Entwurf', () => {
  const project = folder('projekt')
  history.onboarding.addFolder(project)
  const draft = staffed()
  history.onboarding.act({ type: 'save', step: 'summary', draft })
  rmSync(project, { recursive: true })
  expect(() => apply(draft)).toThrow(/Projektordner .* nicht erreichbar/)
  expect(history.team.list()).toEqual({ units: [], positions: [], agents: [] })
  expect(history.onboarding.read()).toMatchObject({ status: 'open', step: 'summary', draft })
  history.onboarding.act({ type: 'drop-folder', path: project })
  expect(apply(draft).applied!.agents).toBe(2)
})
it('nimmt nur Ordner an, die auch als Projekt zulässig sind', () => {
  expect(() => history.onboarding.addFolder(join(root, 'fehlt'))).toThrow()
  expect(() =>
    history.onboarding.addFolder(join(root, '..', '..', '..', '..', '..', '..', '..')),
  ).toThrow()
  expect(history.onboarding.read().folders).toEqual([])
  // The renderer has no way to name a folder of its own.
  expect(onboardingAction.safeParse({ type: 'pick-folder', path: 'C:\\' }).success).toBe(false)
  expect(draftShape.safeParse({ ...blank(), folders: ['x'] }).success).toBe(false)
})
it('speichert eigene Vorlagen ohne Personen, Modelle und Rechte', () => {
  const draft = staffed()
  draft.roles[0].rights = { review: 'allow' }
  draft.saveAs = 'Mein Team'
  const { templates, applied } = apply(draft)
  expect(applied!.template).toBe('Mein Team')
  expect(templates).toEqual([{ ...plain(draft), id: templates[0].id, name: 'Mein Team' }])
  expect(
    problems({ ...from('software'), saveAs: 'mein team' }, { agents: [] }, templates),
  ).toMatchObject([{ step: 'summary', field: 'saveAs' }])
  reopen()
  const { id } = history.onboarding.read().templates[0]
  expect(history.onboarding.act({ type: 'drop-template', id }).templates).toEqual([])
})
it('nennt Schritt und Feld bei unvollständigen Angaben', () => {
  const draft = staffed()
  draft.units[1].name = 'produkt'
  draft.units[2].parent = draft.units[2].key
  draft.roles[0].person = ' '
  draft.roles[1].model = ''
  draft.roles[2].name = ''
  draft.roles[3].unit = 'weg'
  draft.roles[4].name = 'IT\u202eSicherheit'
  expect(problems(draft, { agents: [] }).map((p) => [p.step, p.key, p.field])).toEqual([
    ['organization', 'development', 'name'],
    ['organization', 'quality', 'parent'],
    ['team', 'owner', 'person'],
    ['team', 'architect', 'model'],
    ['team', 'developer', 'name'],
    ['team', 'tester', 'unit'],
    ['team', 'security', 'name'],
  ])
})
it('öffnet einen unlesbaren Zwischenstand als neuen Anfang', () => {
  history.close()
  const db = new DatabaseSync(path())
  db.exec("UPDATE onboarding SET draft='{defekt',folders='x',status='open',step='team'")
  db.close()
  history = new History(path())
  expect(history.onboarding.read()).toMatchObject({
    damaged: true,
    step: 'welcome',
    draft: blank(),
    folders: [],
  })
})
it('schlägt freie Namen vor', () => {
  expect(suggestPerson([])).toBe('Atlas')
  expect(suggestPerson(['atlas', 'NOVA'])).toBe('Vega')
  const taken: string[] = []
  for (let i = 0; i < 12; i++) taken.push(suggestPerson(taken))
  expect(new Set(taken).size).toBe(12)
})
