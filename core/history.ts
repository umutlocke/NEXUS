import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { Request, Run, Message } from '../shared/api'

export class History {
  private db: DatabaseSync
  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS runs(
        id TEXT PRIMARY KEY, created INTEGER, title TEXT, author TEXT,
        mode TEXT, state TEXT, error TEXT DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS messages(
        run_id TEXT REFERENCES runs(id), sender TEXT, body TEXT, created INTEGER,
        UNIQUE(run_id,sender)
      );
      UPDATE runs SET state='stopped', error='Beim letzten Beenden unterbrochen.'
        WHERE state='running';
    `)
  }
  begin(input: Request) {
    const id = randomUUID()
    this.db.exec('BEGIN')
    try {
      this.db
        .prepare("INSERT INTO runs(id,created,title,author,mode,state) VALUES(?,?,?,?,?,'running')")
        .run(id, Date.now(), input.prompt.slice(0, 100), input.author, input.mode)
      this.add(id, 'user', input.prompt)
      this.db.exec('COMMIT')
      return id
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  add(id: string, sender: Message['sender'], body: string) {
    this.db.prepare('INSERT INTO messages VALUES(?,?,?,?)').run(id, sender, body, Date.now())
  }
  finish(id: string, state: Exclude<Run['state'], 'running'>, error = '') {
    this.db.prepare('UPDATE runs SET state=?,error=? WHERE id=?').run(state, error, id)
  }
  runs() {
    return this.db.prepare('SELECT * FROM runs ORDER BY rowid DESC').all() as Run[]
  }
  messages(id: string) {
    return this.db
      .prepare('SELECT sender,body,created FROM messages WHERE run_id=? ORDER BY rowid')
      .all(id) as Message[]
  }
  close() {
    if (this.db.isOpen) this.db.close()
  }
}
