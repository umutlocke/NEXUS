import { afterEach, beforeEach, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { search } from '../core/results'
import { saveProfile, restoreProfile } from '../core/backup'
import { oldProfile } from './fixtures/old-profile'

let root: string
let active: History[]
const raw = (h: History) => (h as unknown as { db: DatabaseSync }).db

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-j12-'))
  active = []
})
afterEach(() => {
  for (const h of active) h.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})

function projects(h: History) {
  const make = (name: string) => {
    const dir = join(root, name)
    mkdirSync(dir, { recursive: true })
    return h.projects.add(dir).find((p) => p.root === dir)!.id
  }
  return { a: make('alpha'), b: make('beta') }
}

function team(h: History) {
  const position = h.team.save({
    type: 'position',
    name: 'Technik',
    unit: null,
    policy: { online: 'ask', review: 'allow', context: 'allow', delegation: 'allow' },
  })
  const agent = (name: string, provider: 'codex' | 'claude' = 'codex') =>
    h.team.save({ type: 'agent', name, position, model: 'example', instructions: '', provider })
  return { position, ada: agent('Ada'), beta: agent('Beta', 'claude') }
}

const find = (h: History, input: Record<string, unknown> = {}) =>
  search(raw(h), {
    query: '',
    agent: '',
    kind: '',
    project: '',
    from: 0,
    until: Date.now() + 10000,
    ...input,
  } as Parameters<typeof search>[1])

function workspace() {
  const dir = join(root, 'main')
  mkdirSync(dir, { recursive: true })
  const h = new History(join(dir, 'nexus.sqlite'))
  active.push(h)
  const ids = projects(h)
  const t = team(h)
  h.scope.assignAgent({ project: ids.a, agent: t.ada, role: 'Entwicklung', assigned: true })
  h.scope.assignAgent({ project: ids.b, agent: t.beta, role: 'Prüfung', assigned: true })
  return { h, ids, t }
}

it('trennt Aufgaben, Chats, Aufträge, Wissen, Ergebnisse, Kosten, Leitstand und Graph zwischen A, B und unzugeordnet', () => {
  const dir = join(root, 'main')
  mkdirSync(dir, { recursive: true })
  const h = new History(join(dir, 'nexus.sqlite'))
  active.push(h)
  const { a, b } = projects(h)
  const { position, ada, beta } = team(h)
  const agents = h.team.list().agents
  h.scope.assignAgent({ project: a, agent: ada, role: 'Entwicklung', assigned: true })
  h.scope.assignAgent({ project: b, agent: beta, role: 'Prüfung', assigned: true })

  const roomA = h.bus.create('Chat A', [agents.find((x) => x.id === ada)!], a)
  const roomB = h.bus.create('Chat B', [agents.find((x) => x.id === beta)!], b)
  const roomNone = h.bus.create('Altchat', [agents.find((x) => x.id === ada)!])
  h.bus.post(
    {
      room: roomA,
      id: randomUUID(),
      body: 'Sichtbare Nachricht A',
      targets: [ada],
      priority: 'normal',
    },
    a,
  )
  h.bus.post(
    {
      room: roomB,
      id: randomUUID(),
      body: 'Sichtbare Nachricht B',
      targets: [beta],
      priority: 'normal',
    },
    b,
  )
  const msgA = h.bus.manual({ type: 'request', room: roomA, body: 'Geheim A' }, a)
  const msgB = h.bus.manual({ type: 'request', room: roomB, body: 'Geheim B' }, b)
  h.bus.manual({ type: 'request', room: roomNone, body: 'Altbestand' })
  expect(() => h.bus.manual({ type: 'request', room: roomB, body: 'Falsch' }, a)).toThrow(
    /Chat nicht gefunden/,
  )

  const taskA = h.tasks.save({ form: { title: 'Aufgabe A', owner: ada, room: roomA } }, a)
  const taskB = h.tasks.save({ form: { title: 'Aufgabe B', owner: beta } }, b)
  const legacy = h.tasks.save({ form: { title: 'Altaufgabe' } })
  expect(h.tasks.list(a).map((t) => t.id)).toEqual([taskA.id])
  expect(h.tasks.list(b).map((t) => t.id)).toEqual([taskB.id])
  expect(h.tasks.list(null).map((t) => t.id)).toEqual([legacy.id])
  expect(h.tasks.list()).toHaveLength(3)
  expect(h.tasks.cards(a).map((t) => t.id)).toEqual([taskA.id])
  expect(() => h.tasks.get(taskB.id, a)).toThrow(/nicht gefunden/)
  expect(() =>
    h.tasks.save({ id: taskB.id, version: taskB.version, form: { title: 'Fremd' } }, a),
  ).toThrow(/nicht gefunden/)
  expect(() => h.tasks.save({ form: { title: 'Falsches Profil', owner: beta } }, a)).toThrow(
    /nicht zugeordnet/,
  )
  expect(() => h.tasks.save({ form: { title: 'Falscher Chat', room: roomB } }, a)).toThrow(
    /Chat nicht gefunden/,
  )
  expect(() =>
    h.tasks.decide(
      {
        id: taskB.id,
        version: taskB.version,
        choice: 'Freigeben',
        note: 'geprüft',
        confirmed: true,
      },
      a,
    ),
  ).toThrow(/nicht gefunden/)

  const noteA = h.memory.edit(
    {
      type: 'save',
      form: {
        title: 'Wissen A',
        body: 'Alpha geheim',
        scope: 'Projekt',
        visible: true,
        grants: [beta],
      },
    },
    a,
  )!
  const noteB = h.memory.edit(
    {
      type: 'save',
      form: {
        title: 'Wissen B',
        body: 'Beta geheim',
        scope: 'Projekt',
        visible: true,
        grants: [ada],
      },
    },
    b,
  )!
  const noteNone = h.memory.edit({
    type: 'save',
    form: { title: 'Altnotiz', body: 'Altbestand' },
  })!
  expect(h.memory.list({}, a).map((n) => n.id)).toEqual([noteA.id])
  expect(h.memory.list({ query: 'geheim' }, b).map((n) => n.id)).toEqual([noteB.id])
  expect(h.memory.list({}, null).map((n) => n.id)).toEqual([noteNone.id])
  expect(() => h.memory.read(noteB.id, undefined, a)).toThrow(/nicht mehr verfügbar/)
  expect(() =>
    h.memory.edit(
      {
        type: 'save',
        base: { id: noteB.id, version: 1 },
        form: { title: 'Wissen B', body: 'Neu' },
      },
      a,
    ),
  ).toThrow(/schreibgeschützt|nicht mehr verfügbar/)
  expect(() => h.memory.exportFile([{ id: noteB.id, version: 1 }], a)).toThrow(
    /nicht mehr verfügbar/,
  )

  const runA = h.begin({ prompt: 'Auftrag A', author: 'codex', mode: 'direct' }, () => true, a)
  h.add(runA, 'codex', 'Antwort A geheim')
  h.finish(runA, 'done')
  const runB = h.begin({ prompt: 'Auftrag B', author: 'codex', mode: 'direct' }, () => true, b)
  h.add(runB, 'codex', 'Antwort B geheim')
  h.finish(runB, 'done')
  expect(h.runs(a).map((r) => r.id)).toEqual([runA])
  expect(h.runs(b).map((r) => r.id)).toEqual([runB])
  expect(h.runs(null)).toHaveLength(0)
  expect(() => h.messages(runB, a)).toThrow(/nicht gefunden/)
  expect(() =>
    h.beginWithContext(
      {
        prompt: 'Weiter mit B',
        author: 'codex',
        mode: 'direct',
        context: { source: runA, senders: ['user', 'codex'] },
      },
      () => true,
      b,
    ),
  ).toThrow(/nicht mehr verfügbar/)
  expect(() =>
    h.beginWithContext(
      { prompt: 'Falsches Profil', author: 'claude', mode: 'direct', agents: { claude: beta } },
      () => true,
      a,
    ),
  ).toThrow(/nicht zugeordnet/)
  expect(() =>
    h.begin({ prompt: 'Ohne Projekt', author: 'codex', mode: 'direct' }, () => true, randomUUID()),
  ).toThrow(/Projekt nicht gefunden/)

  // Project-specific rights override global role policies.
  h.rights.set(a, position, 'online', 'deny')
  expect(() =>
    h.begin(
      { prompt: 'Gesperrt', author: 'codex', mode: 'direct', agents: { codex: ada } },
      () => true,
      a,
    ),
  ).toThrow(/verbietet/)
  h.rights.set(a, position, 'online', 'ask')

  // Search sees only the active area (plus later explicitly shared knowledge).
  expect(
    find(h, { query: 'geheim', project: a })
      .rows.map((r) => r.id)
      .sort(),
  ).toEqual([msgA, noteA.id, runA].sort())
  expect(
    find(h, { query: 'geheim', project: b })
      .rows.map((r) => r.id)
      .sort(),
  ).toEqual([msgB, noteB.id, runB].sort())
  expect(find(h, { query: 'geheim', project: 'none' }).rows).toHaveLength(0)
  expect(find(h, { query: 'geheim', project: a }).rows.every((r) => r.project === a)).toBe(true)

  // Costs are recorded per project and only appear in their own area.
  const now = Date.now()
  const call = raw(h).prepare(
    "INSERT INTO model_calls(source,item,project,provider,model,started,ms,state,tokens,usd) VALUES('Direkt',?,?,'codex','m',?,1,'beendet',10,0.1)",
  )
  call.run(runA, a, now)
  call.run(runB, b, now)
  call.run('alt', '', now)
  expect(h.usage.overview({ scope: a, hours: 0 }).totals.calls).toBe(1)
  expect(h.usage.overview({ scope: b, hours: 0 }).totals.calls).toBe(1)
  expect(h.usage.overview({ scope: 'none', hours: 0 }).totals.calls).toBe(1)
  expect(h.usage.project('Aufgabe', taskA.id)).toBe(a)
  expect(h.usage.project('Aufgabe', legacy.id)).toBe('')
  expect(h.usage.project('Auftrag', runB)).toBe(b)

  // Dashboard and graph do not include foreign tasks or messages.
  expect(h.dashboard(a).cards.map((c) => c.id)).toEqual([taskA.id])
  expect(h.dashboard(b).cards.map((c) => c.id)).toEqual([taskB.id])
  expect(h.dashboard(null).cards.map((c) => c.id)).toEqual([legacy.id])
  const graphA = h.graph(a)
  expect(graphA.points.some((p) => p.id === taskB.id || p.id === roomB || p.id === noteB.id)).toBe(
    false,
  )
  expect(
    graphA.facts.some((f) => f.text.includes('Geheim B') || f.text.includes('Beta geheim')),
  ).toBe(false)
  expect(
    graphA.facts.some((f) => f.project === a && f.text.includes('Sichtbare Nachricht A')),
  ).toBe(true)
  expect(graphA.facts.some((f) => f.text.includes('Sichtbare Nachricht B'))).toBe(false)
  expect(h.graph(b).facts.some((f) => f.text.includes('Sichtbare Nachricht A'))).toBe(false)
})

it('gibt Wissen nur nach ausdrücklicher Freigabe frei, schützt es im Zielfremdprojekt und widerruft sauber', () => {
  const { h, ids, t } = workspace()
  const note = h.memory.edit(
    {
      type: 'save',
      form: {
        title: 'Projektwissen A',
        body: 'Vertraulicher Inhalt A',
        scope: 'Projekt',
        visible: true,
        grants: [t.beta],
      },
    },
    ids.a,
  )!
  const castB = {
    codex: { ...h.team.list().agents.find((a) => a.id === t.beta)!, role: 'Prüfung' },
  }
  expect(() =>
    h.memory.context([{ id: note.id, version: 1, summary: false }], castB, 'direct', ids.b),
  ).toThrow(/nicht für alle Profile freigegeben|nicht mehr verfügbar/)
  expect(find(h, { query: 'vertraulich', project: ids.b }).rows).toHaveLength(0)
  expect(h.memory.list({}, ids.b)).toHaveLength(0)

  h.scope.shareKnowledge({ note: note.id, project: ids.b, approved: true })
  expect(h.memory.list({}, ids.b).map((n) => n.id)).toEqual([note.id])
  expect(h.memory.read(note.id, undefined, ids.b).body).toContain('Vertraulich')
  expect(
    h.memory.context([{ id: note.id, version: 1, summary: false }], castB, 'direct', ids.b)[0]
      .inhalt,
  ).toContain('Vertraulich')
  expect(find(h, { query: 'vertraulich', project: ids.b }).rows[0].id).toBe(note.id)
  expect(find(h, { query: 'vertraulich', project: ids.a }).rows[0].id).toBe(note.id)
  // Shared knowledge is read-only in the target project, including links and delete.
  expect(() =>
    h.memory.edit(
      {
        type: 'save',
        base: { id: note.id, version: 1 },
        form: { title: 'Projektwissen A', body: 'Überschrieben' },
      },
      ids.b,
    ),
  ).toThrow(/schreibgeschützt/)
  expect(() => h.memory.edit({ type: 'delete', base: { id: note.id, version: 1 } }, ids.b)).toThrow(
    /schreibgeschützt/,
  )
  expect(h.memory.read(note.id, undefined, ids.a).body).toContain('Vertraulich')

  // own-only hides incoming shares without deleting the approval.
  h.scope.saveSetting({ project: ids.b, key: 'knowledgeMode', value: 'own-only' })
  expect(h.memory.list({}, ids.b)).toHaveLength(0)
  expect(find(h, { query: 'vertraulich', project: ids.b }).rows).toHaveLength(0)
  expect(() =>
    h.memory.context([{ id: note.id, version: 1, summary: false }], castB, 'direct', ids.b),
  ).toThrow(/nicht/)
  expect(h.scope.shares(ids.b)).toHaveLength(1)
  h.scope.saveSetting({ project: ids.b, key: 'knowledgeMode', value: 'explicit' })
  expect(h.memory.list({}, ids.b)).toHaveLength(1)
  h.scope.shareKnowledge({ note: note.id, project: ids.b, approved: false })
  expect(h.memory.list({}, ids.b)).toHaveLength(0)
  expect(find(h, { query: 'vertraulich', project: ids.b }).rows).toHaveLength(0)

  // Unassigned legacy knowledge is shared only on explicit approval as well.
  const legacy = h.memory.edit({
    type: 'save',
    form: { title: 'Altnotiz', body: 'Alt geheim' },
  })!
  expect(h.memory.list({}, null).map((n) => n.id)).toEqual([legacy.id])
  expect(h.memory.list({}, ids.a)).toHaveLength(1)
  h.scope.shareKnowledge({ note: legacy.id, project: ids.a, approved: true })
  expect(
    h.memory
      .list({}, ids.a)
      .map((n) => n.id)
      .sort(),
  ).toEqual([legacy.id, note.id].sort())
  expect(find(h, { query: 'alt geheim', project: ids.a }).rows[0].id).toBe(legacy.id)
  expect(find(h, { query: 'alt geheim', project: ids.b }).rows).toHaveLength(0)
  h.scope.shareKnowledge({ note: legacy.id, project: ids.a, approved: false })
  expect(h.memory.list({}, ids.a).map((n) => n.id)).toEqual([note.id])
})

it('behält Zuordnungen, Freigaben, Mitglieder und Einstellungen über Neustart und Sicherung', async () => {
  const dir = join(root, 'profil')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'nexus.sqlite')
  const h = new History(file)
  active.push(h)
  const { a, b } = projects(h)
  const { ada } = team(h)
  h.scope.assignAgent({ project: a, agent: ada, role: 'Entwicklung', assigned: true })
  h.scope.saveSetting({ project: a, key: 'defaultProvider', value: 'codex' })
  h.scope.saveSetting({ project: a, key: 'defaultMode', value: 'direct' })
  const taskA = h.tasks.save({ form: { title: 'Bleibt A', owner: ada } }, a)
  const taskB = h.tasks.save({ form: { title: 'Bleibt B' } }, b)
  const legacy = h.tasks.save({ form: { title: 'Bleibt unzugeordnet' } })
  const note = h.memory.edit(
    { type: 'save', form: { title: 'Geteilt', body: 'Geteilter Inhalt' } },
    a,
  )!
  h.scope.shareKnowledge({ note: note.id, project: b, approved: true })
  const room = h.bus.create('Raum A', h.team.list().agents, a)
  h.close()
  active = active.filter((x) => x !== h)

  const reopened = new History(file)
  active.push(reopened)
  expect(reopened.tasks.list(a).map((t) => t.id)).toEqual([taskA.id])
  expect(reopened.tasks.list(b).map((t) => t.id)).toEqual([taskB.id])
  expect(reopened.tasks.list(null).map((t) => t.id)).toEqual([legacy.id])
  expect(reopened.bus.rooms(a).map((r) => r.id)).toEqual([room])
  expect(reopened.bus.rooms(b)).toHaveLength(0)
  expect(reopened.scope.members(a)).toMatchObject([{ project: a, agent: ada, role: 'Entwicklung' }])
  expect(reopened.scope.settings(a)).toMatchObject({
    defaultProvider: 'codex',
    defaultMode: 'direct',
  })
  expect(reopened.scope.noteVisible(note.id, b)).toBe(true)
  expect(reopened.memory.read(note.id, undefined, b).body).toBe('Geteilter Inhalt')
  expect(reopened.scope.shares(b)).toHaveLength(1)
  expect(reopened.scope.info(a, reopened.projects.list()).members).toHaveLength(1)

  // A profile backup and restore keep the complete separated state.
  const saved = join(root, 'sicherung')
  const copy = join(root, 'kopie')
  await saveProfile(file, saved, 'Test')
  await restoreProfile(saved, copy)
  const restored = new History(join(copy, 'nexus.sqlite'))
  active.push(restored)
  expect(restored.tasks.list(a).map((t) => t.id)).toEqual([taskA.id])
  expect(restored.tasks.list(b).map((t) => t.id)).toEqual([taskB.id])
  expect(restored.tasks.list(null).map((t) => t.id)).toEqual([legacy.id])
  expect(restored.scope.noteVisible(note.id, b)).toBe(true)
  expect(restored.scope.members(a)).toHaveLength(1)
  expect(restored.scope.settings(a).defaultMode).toBe('direct')
})

it('übernimmt ausdrückliche Altzuteilungen einmalig und lässt nicht zuordenbare Altdaten unzugeordnet', () => {
  const dir = join(root, 'alt')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'nexus.sqlite')
  const h = new History(file)
  active.push(h)
  const { a, b } = projects(h)
  team(h)
  const taskA = h.tasks.save({ form: { title: 'Alt mit Zuordnung' } })
  const taskLegacy = h.tasks.save({ form: { title: 'Alt ohne Zuordnung' } })
  const room = h.bus.create('Altchat', [h.team.list().agents[0]])
  const letter = h.bus.manual({ type: 'request', room, body: 'Altnachricht' })
  const note = h.memory.edit({ type: 'save', form: { title: 'Altnotiz', body: 'Alt' } })!
  const run = h.begin({ prompt: 'Altauftrag', author: 'codex', mode: 'direct' }, () => true)
  h.finish(run, 'done')
  h.close()
  active = active.filter((x) => x !== h)

  const db = new DatabaseSync(file)
  try {
    db.exec('DELETE FROM project_items; DELETE FROM project_meta; DELETE FROM result_bookmarks;')
    const add = db.prepare('INSERT INTO result_projects(kind,item,project) VALUES(?,?,?)')
    add.run('Aufgabe', taskA.id, a)
    add.run('Chat', letter, a)
    add.run('Wissen', note.id, a)
    add.run('Auftrag', run, b)
  } finally {
    db.close()
  }

  const migrated = new History(file)
  active.push(migrated)
  expect(migrated.tasks.list(a).map((t) => t.id)).toEqual([taskA.id])
  expect(migrated.tasks.list(b)).toHaveLength(0)
  expect(migrated.tasks.list(null).map((t) => t.id)).toEqual([taskLegacy.id])
  expect(migrated.bus.rooms(a).map((r) => r.id)).toEqual([room])
  expect(migrated.memory.list({}, a).map((n) => n.id)).toEqual([note.id])
  expect(migrated.runs(b).map((r) => r.id)).toEqual([run])
  expect(raw(migrated).prepare('SELECT count(*) n FROM result_projects').get()?.n).toBe(4)
  expect(migrated.scope.migrateLegacy()).toBe(0)
  const before = raw(migrated).prepare('SELECT count(*) n FROM project_items').get()?.n
  migrated.close()
  active = active.filter((x) => x !== migrated)
  const again = new History(file)
  active.push(again)
  expect(raw(again).prepare('SELECT count(*) n FROM project_items').get()?.n).toBe(before)
  expect(again.tasks.list(a).map((t) => t.id)).toEqual([taskA.id])
  expect(again.tasks.list(null).map((t) => t.id)).toEqual([taskLegacy.id])
})

it('erhält alle Inhalte beim Vergessen eines Projekts und ordnet keine fremden Daten zu', () => {
  const dir = join(root, 'forget')
  mkdirSync(dir, { recursive: true })
  const h = new History(join(dir, 'nexus.sqlite'))
  active.push(h)
  const { a, b } = projects(h)
  const { ada } = team(h)
  const marker = join(root, 'alpha', 'datei.txt')
  writeFileSync(marker, 'Bleibt im Projektordner')
  h.scope.assignAgent({ project: a, agent: ada, assigned: true })
  h.scope.saveSetting({ project: a, key: 'defaultMode', value: 'direct' })
  const taskA = h.tasks.save({ form: { title: 'Aufgabe A', owner: ada } }, a)
  const roomA = h.bus.create('Chat A', h.team.list().agents, a)
  const noteA = h.memory.edit(
    { type: 'save', form: { title: 'Notiz A', body: 'Inhalt bleibt' } },
    a,
  )!
  h.scope.shareKnowledge({ note: noteA.id, project: b, approved: true })
  expect(h.memory.list({}, b).map((n) => n.id)).toEqual([noteA.id])

  h.forgetProject(a)
  expect(h.projects.list().map((p) => p.id)).toEqual([b])
  expect(h.tasks.list()).toHaveLength(1)
  expect(h.tasks.get(taskA.id).title).toBe('Aufgabe A')
  expect(h.bus.rooms().map((r) => r.id)).toEqual([roomA])
  expect(h.memory.read(noteA.id).body).toBe('Inhalt bleibt')
  expect(h.memory.list({}, b)).toHaveLength(0)
  expect(h.scope.members(a)).toHaveLength(0)
  expect(h.scope.settings(a)).toEqual({
    defaultProvider: '',
    defaultMode: 'review',
    knowledgeMode: 'explicit',
  })
  expect(h.tasks.list(null).map((t) => t.id)).toEqual([taskA.id])
  expect(h.bus.rooms(null).map((r) => r.id)).toEqual([roomA])
})

it('migriert ein Altprofil ohne Datenverlust und ohne automatische Zuordnung', () => {
  const file = join(root, 'altprofil', 'nexus.sqlite')
  mkdirSync(join(root, 'altprofil'), { recursive: true })
  oldProfile(file)
  const h = new History(file)
  active.push(h)
  expect(
    h
      .runs()
      .map((r) => r.id)
      .sort(),
  ).toEqual(['r1', 'r2'])
  expect(
    h
      .runs(null)
      .map((r) => r.id)
      .sort(),
  ).toEqual(['r1', 'r2'])
  expect(h.messages('r1').map((m) => m.body)).toEqual(['Frage', 'Antwort ä 🚀'])
  const { a } = projects(h)
  expect(h.runs(a)).toHaveLength(0)
  expect(h.team.list().agents[0]).toMatchObject({ name: 'Atlas', state: 'active' })
  expect(raw(h).prepare('SELECT count(*) n FROM project_items').get()?.n).toBe(0)
})
