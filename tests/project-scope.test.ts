import { afterEach, beforeEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { ProjectScope } from '../core/project-scope'

let db: DatabaseSync
let scope: ProjectScope
let a: string
let b: string
let ada: string
let beta: string

function setup() {
  db = new DatabaseSync(':memory:')
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE projects(id TEXT PRIMARY KEY, root TEXT UNIQUE NOT NULL, identity TEXT NOT NULL);
    CREATE TABLE agents(id TEXT PRIMARY KEY, name TEXT NOT NULL, provider TEXT NOT NULL);
    CREATE TABLE tasks(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE rooms(id TEXT PRIMARY KEY, title TEXT NOT NULL, members TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE letters(id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id), sender TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, kind TEXT NOT NULL, model TEXT NOT NULL, priority TEXT NOT NULL, reply TEXT, task TEXT NOT NULL, project TEXT NOT NULL DEFAULT 'local', attachments TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE runs(id TEXT PRIMARY KEY, created INTEGER, title TEXT, author TEXT, mode TEXT, state TEXT, error TEXT DEFAULT '');
    CREATE TABLE notes(id TEXT PRIMARY KEY, version INTEGER NOT NULL, updated INTEGER NOT NULL, archived INTEGER NOT NULL, meta TEXT NOT NULL);
    CREATE TABLE result_projects(kind TEXT NOT NULL, item TEXT NOT NULL, project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, PRIMARY KEY(kind, item));
    INSERT INTO projects VALUES('${(a = randomUUID())}','/tmp/a','1'),('${(b = randomUUID())}','/tmp/b','2');
    INSERT INTO agents VALUES('${(ada = randomUUID())}','Ada','codex'),('${(beta = randomUUID())}','Beta','claude');
  `)
  scope = new ProjectScope(db)
}
const note = (title: string) => {
  const id = randomUUID()
  db.prepare('INSERT INTO notes VALUES(?,1,1,0,?)').run(id, JSON.stringify({ title }))
  return id
}
beforeEach(setup)
afterEach(() => db.close())

it('ordnet Einträge ausdrücklich zu und filtert je Bereich', () => {
  const taskA = randomUUID(), taskB = randomUUID(), taskNone = randomUUID()
  for (const id of [taskA, taskB, taskNone])
    db.prepare("INSERT INTO tasks VALUES(?,1,'{}')").run(id)
  scope.assign('Aufgabe', taskA, a)
  scope.assign('Aufgabe', taskB, b)
  expect(scope.projectOf('Aufgabe', taskA)).toBe(a)
  expect(scope.projectOf('Aufgabe', taskNone)).toBeNull()
  const rows = (project: string | null | undefined) => {
    const f = scope.match('Aufgabe', 't.id', project)
    return db
      .prepare(`SELECT t.id FROM tasks t WHERE ${f.sql} ORDER BY t.id`)
      .all(...f.args)
      .map((r) => String(r.id))
  }
  expect(rows(a)).toEqual([taskA])
  expect(rows(b)).toEqual([taskB])
  expect(rows(null)).toEqual([taskNone])
  expect(rows(undefined)).toHaveLength(3)
  expect(() => scope.assign('Aufgabe', taskA, randomUUID())).toThrow(/Projekt nicht gefunden/)
  expect(() => scope.assign('Aufgabe', randomUUID(), a)).toThrow(/Quelle fehlt/)
})

it('übernimmt ausdrückliche Altzuteilungen einmalig und lässt Altdaten unzugeordnet', () => {
  const task = randomUUID(), room = randomUUID(), letter = randomUUID(), noteId = note('Altnotiz')
  db.prepare("INSERT INTO tasks VALUES(?,1,'{}')").run(task)
  db.prepare("INSERT INTO rooms VALUES(?,'Altchat','[]',1)").run(room)
  db.prepare(
    "INSERT INTO letters(id,room,sender,name,body,created,kind,model,priority,task) VALUES(?,?,'user','Du','Hallo',1,'message','','normal',?)",
  ).run(letter, room, letter)
  db.prepare('INSERT INTO result_projects VALUES(?,?,?)').run('Aufgabe', task, a)
  db.prepare('INSERT INTO result_projects VALUES(?,?,?)').run('Wissen', noteId, a)
  db.prepare('INSERT INTO result_projects VALUES(?,?,?)').run('Chat', letter, b)
  expect(scope.migrateLegacy()).toBe(3)
  expect(scope.projectOf('Aufgabe', task)).toBe(a)
  expect(scope.projectOf('Wissen', noteId)).toBe(a)
  expect(scope.projectOf('Chat', room)).toBe(b)
  // Legacy table is kept unchanged and a second migration changes nothing.
  expect(db.prepare('SELECT count(*) n FROM result_projects').get()?.n).toBe(3)
  expect(scope.migrateLegacy()).toBe(0)
  // Conflicting per-letter chat assignments are not guessed into a room.
  const room2 = randomUUID(), l1 = randomUUID(), l2 = randomUUID()
  db.prepare("INSERT INTO rooms VALUES(?,'Streit','[]',1)").run(room2)
  for (const id of [l1, l2])
    db.prepare(
      "INSERT INTO letters(id,room,sender,name,body,created,kind,model,priority,task) VALUES(?,?,'user','Du','Hallo',1,'message','','normal',?)",
    ).run(id, room2, id)
  db.prepare('DELETE FROM project_meta')
  db.prepare('INSERT INTO result_projects VALUES(?,?,?)').run('Chat', l1, a)
  db.prepare('INSERT INTO result_projects VALUES(?,?,?)').run('Chat', l2, b)
  scope.migrateLegacy()
  expect(scope.projectOf('Chat', room2)).toBeNull()
})

it('zeigt Wissen im eigenen Bereich und in anderen Projekten nur nach Freigabe', () => {
  const n = note('Projektwissen')
  scope.assign('Wissen', n, a)
  expect(scope.noteVisible(n, a)).toBe(true)
  expect(scope.noteVisible(n, b)).toBe(false)
  expect(scope.noteVisible(n, null)).toBe(false)
  expect(scope.noteWritable(n, a)).toBe(true)
  expect(scope.noteWritable(n, b)).toBe(false)
  scope.shareKnowledge({ note: n, project: b, approved: true })
  expect(scope.noteVisible(n, b)).toBe(true)
  expect(scope.noteVisible(n, a)).toBe(true)
  expect(scope.noteWritable(n, b)).toBe(false)
  expect(scope.shares(b)[0]).toMatchObject({ note: n, project: b, home: a, title: 'Projektwissen' })
  scope.saveSetting({ project: b, key: 'knowledgeMode', value: 'own-only' })
  expect(scope.noteVisible(n, b)).toBe(false)
  scope.saveSetting({ project: b, key: 'knowledgeMode', value: 'explicit' })
  expect(scope.noteVisible(n, b)).toBe(true)
  scope.shareKnowledge({ note: n, project: b, approved: false })
  expect(scope.noteVisible(n, b)).toBe(false)
  // Unassigned legacy knowledge is visible only in the unassigned area unless shared.
  const legacy = note('Altbestand')
  expect(scope.noteVisible(legacy, null)).toBe(true)
  expect(scope.noteVisible(legacy, a)).toBe(false)
  expect(scope.noteWritable(legacy, null)).toBe(true)
  scope.shareKnowledge({ note: legacy, project: a, approved: true })
  expect(scope.noteVisible(legacy, a)).toBe(true)
  expect(scope.noteWritable(legacy, a)).toBe(false)
  expect(() => scope.shareKnowledge({ note: n, project: a, approved: true })).toThrow(
    /bereits zu diesem Projekt/,
  )
})

it('verwaltet Mitarbeiter je Projekt und lehnt fremde Profile ab', () => {
  expect(scope.agentAllowed(a, ada)).toBe(false)
  expect(scope.agentAllowed(null, ada)).toBe(true)
  expect(scope.agentAllowed(undefined, ada)).toBe(true)
  scope.assignAgent({ project: a, agent: ada, role: 'Leitung', assigned: true })
  expect(scope.agentAllowed(a, ada)).toBe(true)
  expect(scope.agentAllowed(b, ada)).toBe(false)
  expect(() => scope.requireAgent(b, ada)).toThrow(/nicht zugeordnet/)
  expect(scope.members(a)).toEqual([
    { project: a, agent: ada, name: 'Ada', role: 'Leitung' },
  ])
  scope.assignAgent({ project: a, agent: ada, role: 'Leitung', assigned: false })
  expect(scope.members(a)).toEqual([])
  expect(() => scope.assignAgent({ project: a, agent: randomUUID(), assigned: true })).toThrow(
    /Profil fehlt/,
  )
})

it('speichert Projekteinstellungen streng getrennt und validiert sie', () => {
  expect(scope.settings(a)).toEqual({
    defaultProvider: '',
    defaultMode: 'review',
    knowledgeMode: 'explicit',
  })
  scope.saveSetting({ project: a, key: 'defaultProvider', value: 'claude' })
  scope.saveSetting({ project: a, key: 'defaultMode', value: 'direct' })
  scope.saveSetting({ project: a, key: 'knowledgeMode', value: 'own-only' })
  expect(scope.settings(a)).toMatchObject({
    defaultProvider: 'claude',
    defaultMode: 'direct',
    knowledgeMode: 'own-only',
  })
  expect(scope.settings(b)).toMatchObject({
    defaultProvider: '',
    defaultMode: 'review',
    knowledgeMode: 'explicit',
  })
  expect(() =>
    scope.saveSetting({ project: a, key: 'knowledgeMode', value: 'all' as never }),
  ).toThrow()
})

it('entfernt beim Vergessen nur Zuordnungen, Freigaben und Einstellungen', () => {
  const own = note('A-eigen'), other = note('B-eigen')
  scope.assign('Wissen', own, a)
  scope.assign('Wissen', other, b)
  const task = randomUUID()
  db.prepare("INSERT INTO tasks VALUES(?,1,'{}')").run(task)
  scope.assign('Aufgabe', task, a)
  scope.shareKnowledge({ note: own, project: b, approved: true })
  scope.shareKnowledge({ note: other, project: a, approved: true })
  scope.assignAgent({ project: a, agent: ada, assigned: true })
  scope.saveSetting({ project: a, key: 'defaultMode', value: 'direct' })
  scope.forget(a)
  expect(db.prepare('SELECT count(*) n FROM notes').get()?.n).toBe(2)
  expect(db.prepare('SELECT count(*) n FROM tasks').get()?.n).toBe(1)
  expect(scope.projectOf('Wissen', own)).toBeNull()
  expect(scope.projectOf('Aufgabe', task)).toBeNull()
  expect(scope.projectOf('Wissen', other)).toBe(b)
  expect(scope.members(a)).toEqual([])
  expect(scope.settings(a).defaultMode).toBe('review')
  // Both shares involved project A: as target and as home of the shared note.
  expect(db.prepare('SELECT count(*) n FROM knowledge_shares').get()?.n).toBe(0)
  db.prepare('DELETE FROM projects WHERE id=?').run(b)
  expect(scope.projectOf('Wissen', other)).toBeNull()
})
