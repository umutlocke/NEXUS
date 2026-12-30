import { afterEach, beforeEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'

const day = 24 * 60 * 60 * 1000
let root: string, path: string, history: History, db: DatabaseSync
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-retention-'))
  path = join(root, 'nexus.sqlite')
  history = new History(path)
  db = new DatabaseSync(path)
})
afterEach(() => {
  db.close()
  history.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})
const old = (days: number) => Date.now() - days * day
function run(days: number, source?: string) {
  const id = randomUUID()
  db.prepare("INSERT INTO runs VALUES(?,?,'Titel','codex','direct','done','')").run(id, old(days))
  db.prepare("INSERT INTO messages VALUES(?,'user',?,1)").run(id, 'Auftragstext ' + id)
  db.prepare("INSERT INTO run_agents VALUES(?,'{}')").run(id)
  if (source) db.prepare("INSERT INTO continuations VALUES(?,?,'[]')").run(id, source)
  return id
}
function room(...ages: number[]) {
  const id = randomUUID()
  db.prepare("INSERT INTO rooms VALUES(?,'Raum','[]',?)").run(id, old(Math.max(...ages)))
  let reply: string | null = null
  const letters = ages.map((days) => {
    const letter = randomUUID()
    db.prepare(
      "INSERT INTO letters(id,room,sender,name,body,created,kind,model,priority,reply,task) VALUES(?,?,'user','Du',?,?,'message','','normal',?,?)",
    ).run(letter, id, 'Chattext ' + letter, old(days), reply, letter)
    db.prepare("INSERT INTO deliveries(message,target,state) VALUES(?,'a','done')").run(letter)
    db.prepare("INSERT INTO chat_plans VALUES(?,'{}')").run(letter)
    reply = letter
    return letter
  })
  return { id, letters }
}
function task(days: number, state = 'Abgeschlossen', extra = {}) {
  const id = randomUUID()
  const data = {
    id,
    version: 1,
    title: 'Karte',
    state,
    depends: [],
    room: '',
    events: [],
    updated: old(days),
  }
  db.prepare('INSERT INTO tasks VALUES(?,1,?)').run(id, JSON.stringify({ ...data, ...extra }))
  return id
}
const ids = (table: string) =>
  db
    .prepare('SELECT id FROM ' + table + ' ORDER BY id')
    .all()
    .map((r) => r.id)
const sorted = (...list: string[]) => list.sort()

it('löscht nur Älteres und behält alles, worauf Verbleibendes verweist', () => {
  // One transaction, see below. Bookmarks use the other connection and need the committed rows.
  db.exec('BEGIN')
  const root = run(200)
  const middle = run(150, root)
  const recent = run(5, middle)
  const lone = run(200)
  run(150, lone)
  const marked = run(300)

  const mixed = room(200, 5)
  room(200, 100)
  const kept = room(200)
  const linked = room(200)

  const base = task(300)
  const open = task(300, 'Backlog', { depends: [base], room: linked.id })
  task(300, 'Abgebrochen')
  const now = task(5)
  db.exec('COMMIT')
  history.bookmark({ kind: 'Auftrag', id: marked, saved: true })
  history.bookmark({ kind: 'Chat', id: kept.letters[0], saved: true })

  const order = () => history.bus.rooms().map((r) => r.id)
  const before = order()
  const preview = history.previewRemoval(90)
  expect(preview).toEqual({ runs: 2, rooms: 1, tasks: 1 })
  expect(history.removeHistory(90)).toEqual(preview)
  expect(ids('runs')).toEqual(sorted(root, middle, recent, marked))
  expect(ids('rooms')).toEqual(sorted(mixed.id, kept.id, linked.id))
  expect(ids('tasks')).toEqual(sorted(base, open, now))
  // Lists follow the row order, which has to survive the rebuild.
  expect(order()).toEqual(before.filter((id) => ids('rooms').includes(id)))
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  expect(history.previewRemoval(90)).toEqual({ runs: 0, rooms: 0, tasks: 0 })
  expect(() => history.graph()).not.toThrow()
})
it('löscht mit „Alle“ auch Neues, aber weder Offenes noch Wissen und Verbrauch', () => {
  run(0)
  room(0)
  const open = task(0, 'Geplant')
  task(0)
  history.memory.edit({ type: 'save', form: { title: 'Notiz', body: 'Bleibt' } })
  db.prepare(
    "INSERT INTO model_calls(source,item,project,provider,model,started,state) VALUES('Direkt','x','','codex','',1,'beendet')",
  ).run()
  expect(history.removeHistory(0)).toEqual({ runs: 1, rooms: 1, tasks: 1 })
  expect(ids('tasks')).toEqual([open])
  for (const table of ['messages', 'letters', 'deliveries', 'chat_plans', 'run_agents'])
    expect(db.prepare('SELECT count(*) n FROM ' + table).get()?.n).toBe(0)
  expect(history.memory.list()).toHaveLength(1)
  expect(history.usage.totals().calls).toBe(1)
})
it('überschreibt gelöschte Inhalte in der Datenbankdatei', () => {
  const words = ['Auftragstext', 'Chattext', 'Geheimnotiz', 'geheimnotiz']
  // One transaction. 300 separate disk writes took longer than the time limit on slow machines.
  db.exec('BEGIN')
  for (let i = 0; i < 30; i++) {
    run(200)
    room(200, 199)
  }
  db.exec('COMMIT')
  const note = history.memory.edit({
    type: 'save',
    form: { title: 'Notiz', body: 'Geheimnotiz '.repeat(200) },
  })!
  const found = () => words.filter((w) => readFileSync(path).includes(w))
  expect(found()).toEqual(words)
  history.removeHistory(90)
  history.memory.edit({ type: 'delete', base: { id: note.id, version: 1 } })
  expect(found()).toEqual([])
})
it('nimmt bei einem Fehler alles zurück', () => {
  run(200)
  task(200)
  db.exec("CREATE TRIGGER halt BEFORE DELETE ON tasks BEGIN SELECT RAISE(ABORT,'Halt'); END")
  expect(() => history.removeHistory(90)).toThrow('Halt')
  expect(history.previewRemoval(90)).toEqual({ runs: 1, rooms: 0, tasks: 1 })
})
it('ändert nichts, solange ein anderes Programm die Datenbank sperrt', () => {
  run(200)
  db.exec('BEGIN IMMEDIATE')
  expect(() => history.removeHistory(90)).toThrow('locked')
  db.exec('ROLLBACK')
  expect(history.previewRemoval(90).runs).toBe(1)
  expect(history.removeHistory(90).runs).toBe(1)
  expect(readFileSync(path).includes('Auftragstext')).toBe(false)
})
