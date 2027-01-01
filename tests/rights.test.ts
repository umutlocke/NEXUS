import { it, expect, afterEach } from 'vitest'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { Roster } from '../core/roster'
import { Proposals } from '../core/proposals'
import { Chat } from '../core/chat'
import { TaskRunner } from '../core/runner'
import { plan } from '../shared/plan'
import type { Invoke } from '../core/harness'
import {
  initialPolicy,
  proposalRights,
  rightKeys,
  rules,
  teamAction,
  unusedRights,
  type Permission,
  type Policy,
} from '../shared/api'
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

it('kennzeichnet genau die Rechte ohne Prüfstelle als wirkungslos', () => {
  const source = (name: string) =>
    readFileSync(new URL('../core/' + name + '.ts', import.meta.url), 'utf8')
  const all = ['roster', 'chat', 'runner', 'proposals'].map(source).join('\n')
  const checked = (text: string) => rightKeys.filter((key) => text.includes("'" + key + "'"))
  expect(checked(all)).toEqual(rightKeys.filter((key) => !unusedRights.includes(key)))
  expect(checked(source('proposals')).sort()).toEqual([...proposalRights].sort())
})

function crew(levels: Permission[]) {
  db = new History(':memory:')
  return levels.map((delegation, i) => {
    const position = db!.team.save({
      type: 'position',
      name: 'Rolle ' + i,
      unit: null,
      policy: {
        ...initialPolicy,
        online: 'allow',
        review: 'allow',
        context: 'allow',
        contact: 'allow',
        delegation,
      },
    })
    return db!.team.save({
      type: 'agent',
      name: 'Profil' + i,
      provider: 'claude',
      position,
      model: 'modell-' + i,
      instructions: '',
    }) as string
  })
}

function relay(levels: Permission[], approve = true) {
  const ids = crew(levels)
  const asked: string[][] = []
  let calls = 0
  let finish!: () => void
  const done = new Promise<void>((resolve) => (finish = resolve))
  const chat = new Chat(
    db!,
    async () => 'Antwort ' + ++calls,
    () => {
      if (!chat.active) finish()
    },
    (items) => {
      asked.push(items)
      return approve
    },
    () => true,
  )
  const room = chat.create('Team', ids)
  const start = () =>
    chat.start({
      room,
      id: randomUUID(),
      targets: ids,
      priority: 'normal',
      body: 'Frage',
      chain: { maxCalls: 3, seconds: 30 },
    })
  return { start, done, asked, room, calls: () => calls }
}

it('sperrt die automatische Übergabe ohne Delegationsrecht vor dem ersten Aufruf', () => {
  const { start, room, asked, calls } = relay(['allow', 'deny', 'allow'])
  expect(start).toThrow(/Profil1.*Aufgaben delegieren.*Positionen & Rechte/)
  expect(calls()).toBe(0)
  expect(asked).toEqual([])
  expect(db!.bus.read(room)).toEqual([])
})

it('verlangt das Delegationsrecht nicht vom letzten Profil der Übergabe', async () => {
  const { start, done, asked, calls } = relay(['allow', 'allow', 'deny'])
  start()
  await done
  expect(calls()).toBe(3)
  expect(asked).toEqual([])
})

it('fragt vor der Delegation und startet ohne Zustimmung nichts', () => {
  const { start, asked, calls } = relay(['ask', 'allow', 'allow'], false)
  expect(start).toThrow('nicht freigegeben')
  expect(asked[0].filter((line) => line.includes(rules.delegation))).toHaveLength(1)
  expect(calls()).toBe(0)
})

function board(delegation: Permission, answers: string[], approve = true) {
  const [worker, strong, reviewer] = crew([delegation, 'deny', 'deny'])
  const asked: string[][] = []
  const models: string[] = []
  const runner = new TaskRunner(
    db!,
    async (_, __, ___, ____, model) => {
      models.push(model ?? '')
      return answers[models.length - 1]
    },
    () => {},
    (items) => {
      asked.push(items)
      return approve
    },
    () => true,
  )
  const pool = [
    { id: worker, tier: 'low', effort: false },
    { id: strong, tier: 'high', effort: false },
  ]
  const task = db!.tasks.save({
    form: {
      title: 'Kurztext',
      criteria: 'Abnahme',
      reviewer,
      routing: { localOnly: false, vote: 'switch', pool },
    },
  })
  const steps = plan(task, db!.team.list(), () => true)
  const start = () =>
    runner.start({
      type: 'start',
      id: task.id,
      version: task.version,
      plan: JSON.stringify(steps),
    })
  return { steps, start, asked, models }
}
const raise = '{"nexus":"raise","reason":"Komplex"}'
const agree = '{"nexus":"approve","reason":"Nötig"}'

it('plant ohne Delegationsrecht keinen Modellwechsel', async () => {
  const { steps, start, asked, models } = board('deny', ['Fertig', 'Geprüft'])
  expect(steps[0].alternative).toBeUndefined()
  await start()
  expect(models).toEqual(['modell-0', 'modell-2'])
  expect(asked).toEqual([])
})

it('fragt vor einem geplanten Modellwechsel nach dem Delegationsrecht', async () => {
  const denied = board('ask', [], false)
  expect(denied.steps[0].alternative?.agent.name).toBe('Profil1')
  await expect(denied.start()).rejects.toThrow('Freigabe abgelehnt')
  expect(denied.asked).toEqual([['Profil0 · ' + rules.delegation]])
  expect(denied.models).toEqual([])
  db!.close()
  const agreed = board('ask', [raise, agree, 'Fertig', 'Geprüft'])
  await agreed.start()
  expect(agreed.models).toEqual(['modell-0', 'modell-2', 'modell-1', 'modell-2'])
})

it('fragt bei Aufträgen ohne Profil vor jedem Anbieter und startet ohne Zustimmung nichts', () => {
  db = new History(':memory:')
  const asked: string[][] = []
  const decide = (answer: boolean) => (items: string[]) => {
    asked.push(items)
    return answer
  }
  const review = { author: 'codex', mode: 'review', prompt: 'Frage' } as const
  expect(() => db!.begin(review, decide(false))).toThrow('nicht freigegeben')
  expect(() => db!.begin(review)).toThrow('nicht freigegeben')
  expect(db.runs()).toEqual([])
  expect(asked).toHaveLength(1)
  for (const p of ['codex', 'claude'])
    for (const action of [rules.online, rules.review])
      expect(asked[0]).toContain('Ohne Profil · ' + p + ' · CLI-Standard — ' + action)
  const run = db.begin({ ...review, mode: 'direct' }, decide(true))
  expect(asked[1]).toEqual(['Ohne Profil · codex · CLI-Standard — ' + rules.online])
  db.add(run, 'codex', 'Antwort')
  db.finish(run, 'done')
  const context = { source: run, senders: ['codex' as const] }
  expect(() => db!.begin({ ...review, mode: 'direct', context }, decide(false))).toThrow(
    'nicht freigegeben',
  )
  expect(asked[2]).toContainEqual(expect.stringContaining(rules.context))
  expect(asked[2]).toContainEqual(expect.stringContaining('Aktuelles Konto'))
})

it('fragt im gemischten Review nur für den Anbieter ohne Profil', () => {
  const [agent] = crew(['deny'])
  const asked: string[][] = []
  db!.begin(
    { author: 'claude', mode: 'review', prompt: 'Frage', agents: { claude: agent } },
    (items) => {
      asked.push(items)
      return true
    },
  )
  expect(asked).toHaveLength(1)
  expect(asked[0].every((line) => line.startsWith('Ohne Profil · codex'))).toBe(true)
})
