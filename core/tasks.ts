import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { saveTask, fields, type Task } from '../shared/tasks'

export class Tasks {
  constructor(private db: DatabaseSync) {
    db.exec(
      'CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)',
    )
  }
  list(): Task[] {
    return this.db
      .prepare('SELECT data FROM tasks ORDER BY rowid DESC')
      .all()
      .map((row) => JSON.parse(String(row.data)))
  }
  get(id: string): Task {
    const row = this.db.prepare('SELECT data FROM tasks WHERE id=?').get(id)
    if (!row) throw Error('Aufgabe nicht gefunden.')
    return JSON.parse(String(row.data))
  }
  save(data: unknown) {
    const { id, version, form } = saveTask.parse(data)
    const old = id ? this.get(id) : undefined
    if (old?.version !== version) throw Error('Aufgabe wurde geändert. Bitte neu öffnen.')
    if (
      form.owner &&
      !this.db
        .prepare("SELECT 1 FROM agents WHERE id=? AND position IS NOT NULL AND state='active'")
        .get(form.owner)
    )
      throw Error('Profil nicht verfügbar.')
    if (form.room && !this.db.prepare('SELECT 1 FROM rooms WHERE id=?').get(form.room))
      throw Error('Chat nicht gefunden.')
    if (form.state === 'Abgeschlossen') {
      if (!form.criteria.trim() || !form.accepted || !form.result.trim())
        throw Error('Ergebnis eintragen und Akzeptanzkriterien bestätigen.')
      form.progress = 100
    } else {
      form.accepted = false
      form.progress = Math.min(99, form.progress)
    }
    const task: Task = {
      ...old,
      ...form,
      id: id ?? randomUUID(),
      version: version ?? 0,
      updated: Date.now(),
      events: old?.events ?? [],
    }
    return this.record(task, old ? 'Gespeichert · ' + task.state : 'Erstellt · ' + task.state)
  }
  record(task: Task, text: string) {
    const next = {
      ...task,
      updated: Date.now(),
      version: task.version + 1,
      events: [...task.events, { time: Date.now(), text }],
    }
    const result = this.db
      .prepare(
        `INSERT INTO tasks(id,version,data) VALUES(?,?,?)
    ON CONFLICT(id) DO UPDATE SET version=excluded.version,data=excluded.data WHERE tasks.version=?`,
      )
      .run(next.id, next.version, JSON.stringify(next), task.version)
    if (!result.changes) throw Error('Aufgabe wurde geändert. Bitte neu öffnen.')
    return next
  }
}
