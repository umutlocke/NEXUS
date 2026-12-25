import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { Request, Run, Message } from '../shared/api'
import { contextLimit } from '../shared/api'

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
      CREATE TABLE IF NOT EXISTS continuations(
        child TEXT PRIMARY KEY REFERENCES runs(id),
        source TEXT NOT NULL REFERENCES runs(id),
        senders TEXT NOT NULL,
        CHECK(child <> source)
      );
      UPDATE runs SET state='stopped', error='Beim letzten Beenden unterbrochen.'
        WHERE state='running';
    `)
  }
  private resolve(input: Request) {
    if (!input.context) return []
    const { source, senders } = input.context
    const parent = this.db.prepare('SELECT state, author, mode FROM runs WHERE id=?').get(source)
    if (parent?.state !== 'done')
      throw Error('Nur abgeschlossene Aufträge können fortgesetzt werden.')
    if (parent.author !== input.author || parent.mode !== input.mode)
      throw Error('Anbieter und Modus dürfen bei der Fortsetzung nicht wechseln.')
    const selected = this.messages(source).filter((message) => senders.includes(message.sender))
    if (selected.length !== senders.length) throw Error('Unbekannte Nachricht im Kontext.')
    if (selected.reduce((sum, m) => sum + m.body.length, 0) > contextLimit)
      throw Error('Kontext ist länger als 48.000 Zeichen.')
    return selected
  }
  begin(input: Request) {
    return this.beginWithContext(input).id
  }
  beginWithContext(input: Request) {
    const id = randomUUID()
    this.db.exec('BEGIN')
    try {
      const selected = this.resolve(input)
      this.db
        .prepare("INSERT INTO runs(id,created,title,author,mode,state) VALUES(?,?,?,?,?,'running')")
        .run(id, Date.now(), input.prompt.slice(0, 100), input.author, input.mode)
      this.add(id, 'user', input.prompt)
      if (input.context)
        this.db
          .prepare('INSERT INTO continuations VALUES(?,?,?)')
          .run(id, input.context.source, JSON.stringify(selected.map((m) => m.sender)))
      this.db.exec('COMMIT')
      return { id, selected }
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
    const rows = this.db
      .prepare(
        `SELECT r.*, c.source, c.senders FROM runs r
      LEFT JOIN continuations c ON c.child=r.id ORDER BY r.rowid DESC`,
      )
      .all()
    return rows.map(({ source, senders, ...row }) =>
      source ? { ...row, context: { source, senders: JSON.parse(String(senders)) } } : row,
    ) as Run[]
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
