import { it, expect, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { Roster } from '../core/roster'
import { Proposals } from '../core/proposals'
import type { Invoke } from '../core/harness'
import { initialPolicy, rightKeys, rules, teamAction, type Policy } from '../shared/api'
import { projectRight } from '../shared/project'

let root = ''
let db: History | undefined
afterEach(() => {
  db?.close()
  db = undefined
  if (root) rmSync(root, { recursive: true, force: true })
  root = ''
})
const ok = { ready: true, version: '1', label: 'Test' }
const providers = { codex: ok, claude: ok, ollama: ok, studio: ok }

function setup(options: { policy?: Partial<Policy> } = {}) {
  root = mkdtempSync(join(tmpdir(), 'nexus-rights-'))
  db = new History(':memory:')
  const dirs = [join(root, 'eins'), join(root, 'zwei')]
  for (const dir of dirs) {
    mkdirSync(join(dir, 'src'), { recursive: true })
    writeFileSync(join(dir, 'src', 'a.ts'), 'alt\n')
  }
  const position = db.team.save({
    type: 'position',
    name: 'Entwicklung',
    unit: null,
    policy: {
      online: 'allow',
      review: 'allow',
      context: 'allow',
      contact: 'allow',
      filesRead: 'allow',
      filesEdit: 'allow',
      ...options.policy,
    },
  })
  const agent = String(
    db.team.save({
      type: 'agent',
      name: 'Ada',
      provider: 'codex',
      position,
      model: 'mini',
      instructions: '',
    }),
  )
  const [a, b] = dirs.map((dir) => db!.projects.add(dir)[0])
  return { position, agent, a, b }
}

function proposals(invoke: Invoke, approve = true, lines?: string[][]) {
  return new Proposals(
    db!,
    invoke,
    () => {},
    (details) => {
      lines?.push(details)
      return approve
    },
  )
}

function input(id: string, agent: string) {
  return {
    id,
    path: 'src/a.ts',
    agent,
    instruction: 'Ändern',
    version: db!.projects.source({ id, path: 'src/a.ts' }).version,
  }
}

it('beginnt mit minimalen Rechten und ergänzt alte Positionen ohne Freigaben', () => {
  expect(rightKeys).toHaveLength(15)
  expect(Object.keys(rules).sort()).toEqual([...rightKeys].sort())
  for (const key of rightKeys.slice(4)) expect(initialPolicy[key]).toBe('deny')
  const raw = new DatabaseSync(':memory:')
  try {
    const roster = new Roster(raw)
    raw
      .prepare("INSERT INTO positions(id,name,unit,policy) VALUES('p','Alt',NULL,?)")
      .run(JSON.stringify({ online: 'allow', review: 'ask', context: 'ask', contact: 'allow' }))
    const policy = roster.list().positions[0].policy
    expect(policy.online).toBe('allow')
    expect(policy.contact).toBe('allow')
    for (const key of rightKeys.slice(4)) expect(policy[key]).toBe('deny')
    expect(policy).toEqual({ ...initialPolicy, online: 'allow', contact: 'allow' })
  } finally {
    raw.close()
  }
})

it('verweigert Dateirechte auch beim direkten Aufruf', async () => {
  const { position, agent, a } = setup({ policy: { filesRead: 'deny', filesEdit: 'deny' } })
  db!.projects.permit(a.id, () => true)
  let called = 0
  const invoke: Invoke = async () => {
    called++
    return JSON.stringify({ text: 'neu\n' })
  }
  const service = proposals(invoke)
  await expect(service.start(input(a.id, agent), providers)).rejects.toThrow(/Dateien lesen/)
  db!.rights.set(a.id, position, 'filesRead', 'allow')
  await expect(service.start(input(a.id, agent), providers)).rejects.toThrow(/Dateien bearbeiten/)
  db!.rights.set(a.id, position, 'filesEdit', 'allow')
  expect(await service.start(input(a.id, agent), providers)).toBe('neu\n')
  expect(called).toBe(1)
})

it('erlaubt Regeln je Rolle und Projekt und entfernt sie wieder', async () => {
  const { position, agent, a, b } = setup({ policy: { filesEdit: 'deny' } })
  const invoke: Invoke = async () => JSON.stringify({ text: 'neu\n' })
  for (const project of [a, b]) db!.projects.permit(project.id, () => true)
  const service = proposals(invoke)
  await expect(service.start(input(a.id, agent), providers)).rejects.toThrow(/Dateien bearbeiten/)
  db!.rights.set(a.id, position, 'filesEdit', 'allow')
  expect(await service.start(input(a.id, agent), providers)).toBe('neu\n')
  await expect(service.start(input(b.id, agent), providers)).rejects.toThrow(/Dateien bearbeiten/)
  db!.rights.set(a.id, position, 'filesEdit', null)
  await expect(service.start(input(a.id, agent), providers)).rejects.toThrow(/Dateien bearbeiten/)
  const role = db!.team.list().positions[0]
  db!.team.save({
    type: 'position',
    id: position,
    name: role.name,
    unit: null,
    policy: { ...role.policy, filesEdit: 'allow' },
  })
  db!.rights.set(b.id, position, 'filesEdit', 'deny')
  expect(await service.start(input(a.id, agent), providers)).toBe('neu\n')
  await expect(service.start(input(b.id, agent), providers)).rejects.toThrow(/Dateien bearbeiten/)
  expect(() =>
    db!.rights.set('00000000-0000-0000-0000-000000000000', position, 'filesEdit', 'allow'),
  ).toThrow(/Projekt/)
  expect(() =>
    db!.rights.set(a.id, '00000000-0000-0000-0000-000000000000', 'filesEdit', 'allow'),
  ).toThrow(/Position/)
  expect(() => db!.rights.set(a.id, position, 'shell' as never, 'allow')).toThrow()
  expect(db!.rights.list().map((row) => row.action)).toEqual(['filesEdit'])
  db!.rights.forget(b.id)
  expect(db!.rights.list()).toEqual([])
})

it('fragt bei „Vorher fragen“ und schickt ohne Zustimmung nichts', async () => {
  const { agent, a } = setup({ policy: { filesRead: 'ask', filesEdit: 'ask' } })
  db!.projects.permit(a.id, () => true)
  let called = 0
  const invoke: Invoke = async () => {
    called++
    return JSON.stringify({ text: 'neu\n' })
  }
  await expect(proposals(invoke, false).start(input(a.id, agent), providers)).rejects.toThrow(
    /Freigabe abgelehnt/,
  )
  expect(called).toBe(0)
  const lines: string[][] = []
  expect(await proposals(invoke, true, lines).start(input(a.id, agent), providers)).toBe('neu\n')
  expect(called).toBe(1)
  expect(lines[0].join('\n')).toContain('Vorher fragen: Dateien lesen, Dateien bearbeiten')
})

it('lässt Agenten keine Rechte erweitern', async () => {
  const { position, agent, a } = setup({ policy: { filesEdit: 'deny' } })
  db!.projects.permit(a.id, () => true)
  const invoke: Invoke = async () =>
    JSON.stringify({
      text: 'neu\n',
      policy: { ...initialPolicy, filesEdit: 'allow' },
      rechte: { filesEdit: 'allow' },
    })
  const service = proposals(invoke)
  await expect(service.start(input(a.id, agent), providers)).rejects.toThrow(/Dateien bearbeiten/)
  expect(db!.rights.list()).toEqual([])
  db!.rights.set(a.id, position, 'filesEdit', 'allow')
  const before = JSON.stringify(db!.team.list().positions[0].policy)
  await expect(service.start(input(a.id, agent), providers)).rejects.toThrow(/Ungültiger Vorschlag/)
  expect(JSON.stringify(db!.team.list().positions[0].policy)).toBe(before)
  expect(db!.rights.list()).toHaveLength(1)
  expect(db!.rights.list()[0].policy).toBe('allow')
  expect(() =>
    teamAction.parse({
      type: 'position',
      name: 'X',
      unit: null,
      policy: { ...initialPolicy, shell: 'allow' },
    }),
  ).toThrow()
  expect(
    projectRight.safeParse({ project: a.id, role: position, action: 'shell', policy: 'allow' })
      .success,
  ).toBe(false)
  expect(
    projectRight.safeParse({ project: a.id, role: position, action: 'filesEdit', policy: 'maybe' })
      .success,
  ).toBe(false)
  expect(
    projectRight.safeParse({
      project: a.id,
      role: position,
      action: 'filesEdit',
      policy: 'allow',
      extra: 1,
    }).success,
  ).toBe(false)
  expect(
    projectRight.safeParse({ project: a.id, role: position, action: 'filesEdit', policy: null })
      .success,
  ).toBe(true)
})
