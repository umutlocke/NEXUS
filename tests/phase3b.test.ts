import { it, expect, afterEach, vi } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { History } from '../core/history'
import { Harness } from '../core/harness'
import { modelArgs } from '../core/providers'
import { initialPolicy, teamAction, type Policy, type Request } from '../shared/api'

const allowed: Policy = { online: 'allow', review: 'allow', context: 'allow' }
let db: History
afterEach(() => db?.close())
function setup(policy = allowed) {
  db = new History(':memory:')
  const position = db.team.save({ type: 'position', name: 'Technik', unit: null, policy })
  const profile = {
    type: 'agent',
    name: 'Atlas',
    position,
    model: 'example-1',
    provider: 'codex',
    instructions: 'Hallo',
  } as const
  const id = db.team.save(profile)
  const input: Request = { mode: 'direct', prompt: 'Test', author: 'codex', agents: { codex: id } }
  return { position, profile, id, input }
}
it('migriert 0.3.0 verlustfrei und wiederholbar', () => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  const legacy = new DatabaseSync(path)
  legacy.exec(`CREATE TABLE positions(id TEXT PRIMARY KEY,name TEXT UNIQUE);
 CREATE TABLE agents(id TEXT PRIMARY KEY,name TEXT UNIQUE,provider TEXT,position TEXT REFERENCES positions(id),instructions TEXT);
 INSERT INTO positions VALUES('p','Technik');
 INSERT INTO agents VALUES('a','Alt','codex','p','Original');`)
  legacy.close()
  db = new History(path)
  db.close()
  db = new History(path)
  expect(db.team.list().agents[0]).toMatchObject({
    name: 'Alt',
    instructions: 'Original',
    model: '',
    state: 'active',
  })
  expect(db.team.list().positions[0].policy).toEqual(initialPolicy)
})
it('verhindert indirekte Kreise und unbekannte Eltern', () => {
  setup()
  const a = db.team.save({ type: 'unit', name: 'A', parent: null })
  const b = db.team.save({ type: 'unit', name: 'B', parent: a })
  const c = db.team.save({ type: 'unit', name: 'C', parent: b })
  expect(() => db.team.save({ type: 'unit', id: a, name: 'A', parent: c })).toThrow('Kreis')
  expect(() => db.team.save({ type: 'unit', id: a, name: 'A', parent: randomUUID() })).toThrow()
  expect(db.team.list().units.find((u) => u.id === a)?.parent).toBeNull()
})
it('kopiert Profile ohne Historie und aktiviert sie nicht automatisch', () => {
  const { id, input, profile } = setup()
  const copy = db.team.save({ type: 'duplicate', id, name: 'Kopie' })
  expect(copy).not.toBe(id)
  expect(db.team.list().agents.find((a) => a.id === copy)).toMatchObject({
    state: 'inactive',
    model: profile.model,
    position: profile.position,
    instructions: profile.instructions,
  })
  const copyRun = { ...input, agents: { codex: copy } }
  expect(() => db.begin(copyRun)).toThrow('deaktiviert')
  db.team.save({ type: 'state', id: copy, state: 'active' })
  db.begin(copyRun)
  expect(db.runs()[0].cast?.codex?.id).toBe(copy)
})
it('keeps task ownership and historical sender while blocking follow-up after changing the model', () => {
  const { id, input, profile } = setup()
  const card = db.tasks.save({ form: { title: 'Beispiel', owner: id } })
  const source = db.begin(input)
  db.add(source, 'codex', 'Original')
  db.finish(source, 'done')
  const follow: Request = { ...input, agents: undefined, context: { source, senders: ['codex'] } }
  db.team.save({ ...profile, id, model: 'v2' })
  expect(db.tasks.get(card.id).owner).toBe(id)
  expect(db.runs()[0].cast?.codex?.model).toBe(profile.model)
  expect(() => db.begin(follow)).toThrow(/Besetzung/)
  db.team.save({ ...profile, id })
  expect(() => db.beginWithContext(follow)).toThrow('nicht freigegeben')
  const consent = vi.fn(() => true)
  expect(db.beginWithContext(follow, consent).cast.codex?.model).toBe(profile.model)
  expect(consent).toHaveBeenCalledWith([expect.stringContaining('codex · Atlas · example-1')])
})
it('sperrt archivierte Profile auch für Folgefragen ohne Historienverlust', () => {
  const { id, input, profile } = setup()
  const source = db.begin(input)
  db.add(source, 'codex', 'Original')
  db.finish(source, 'done')
  db.team.save({ type: 'state', id, state: 'archived' })
  expect(() => db.team.save({ type: 'state', id, state: 'active' })).toThrow('wiederherstellen')
  expect(() => db.team.save({ ...profile, id })).toThrow('wiederherstellen')
  expect(() =>
    db.begin({ ...input, agents: undefined, context: { source, senders: ['codex'] } }),
  ).toThrow('archiviert')
  db.team.save({ type: 'state', id, state: 'inactive' })
  expect(() => db.begin(input)).toThrow('deaktiviert')
  expect(db.messages(source)[1].body).toBe('Original')
  expect(db.runs()).toHaveLength(1)
})
it('prüft aktuelle Rechte statt historischer Freigaben', () => {
  const { input, position } = setup()
  const source = db.begin(input)
  db.finish(source, 'done')
  db.team.save({
    type: 'position',
    id: position,
    name: 'Technik',
    unit: null,
    policy: { ...allowed, context: 'deny' },
  })
  expect(() =>
    db.begin({ ...input, agents: undefined, context: { source, senders: ['user'] } }),
  ).toThrow('verbietet')
  expect(db.runs()).toHaveLength(1)
})
it('blockiert den gesamten Review bevor der erste Anbieter aufgerufen wird', () => {
  const { input, profile } = setup(initialPolicy)
  const position = db.team.save({
    type: 'position',
    name: 'Prüfung',
    unit: null,
    policy: { ...allowed, review: 'deny' },
  })
  const claude = db.team.save({ ...profile, name: 'Nova', provider: 'claude', position })
  const invoke = vi.fn(async () => 'unzulässig')
  const approve = vi.fn(() => true)
  const harness = new Harness(db, invoke, () => {}, approve)
  expect(() =>
    harness.start({ ...input, mode: 'review', agents: { ...input.agents, claude } }, () => true),
  ).toThrow('verbietet')
  expect(invoke).not.toHaveBeenCalled()
  expect(approve).not.toHaveBeenCalled()
  expect(db.runs()).toHaveLength(0)
})
it('fragt pro Auftrag erneut und verwirft abgelehnte Anfragen', async () => {
  const { input } = setup(initialPolicy)
  const approve = vi.fn(() => false).mockReturnValueOnce(true)
  const invoke = vi.fn(async () => 'Antwort')
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const harness = new Harness(
    db,
    invoke,
    () => {
      if (!harness.active) finish()
    },
    approve,
  )
  harness.start(input, () => true)
  await done
  expect(() => harness.start(input, () => true)).toThrow('nicht freigegeben')
  expect(approve).toHaveBeenCalledTimes(2)
  expect(invoke).toHaveBeenCalledTimes(1)
  expect(db.runs()).toHaveLength(1)
})
it('übergibt Modellkennungen für beide Schritte unabhängig', async () => {
  const { input, profile } = setup()
  const claude = db.team.save({ ...profile, name: 'Nova', provider: 'claude', model: 'sonnet' })
  const models: string[][] = []
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const harness = new Harness(
    db,
    async (_p, _text, _signal, _publish, model) => {
      models.push(modelArgs(model))
      return 'Text'
    },
    () => {
      if (!harness.active) finish()
    },
  )
  harness.start({ ...input, mode: 'review', agents: { ...input.agents, claude } }, () => true)
  await done
  expect(models).toEqual([
    ['--model', 'example-1'],
    ['--model', 'sonnet'],
  ])
  expect(db.runs()[0].cast?.claude?.model).toBe('sonnet')
})
it('akzeptiert keine zusätzlichen CLI-Optionen oder Rechte in Profilen', () => {
  const { profile } = setup()
  expect(modelArgs('')).toEqual([])
  expect(modelArgs('sonnet[1m]')).toEqual(['--model', 'sonnet[1m]'])
  for (const value of ['--option', 'name --flag', 'a;b', 'abc\ndef', 'x'.repeat(101)])
    expect(() => modelArgs(value)).toThrow()
  expect(() => teamAction.parse({ ...profile, policy: allowed })).toThrow()
  expect(() => teamAction.parse({ ...profile, state: 'active' })).toThrow()
})
