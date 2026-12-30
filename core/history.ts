import { setupResults, mark } from './results'
import { assignment, type Assignment } from '../shared/results'
import type { Scope } from '../shared/project-scope'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { Request, Run, Message } from '../shared/api'
import { contextLimit } from '../shared/api'
import { Projects } from './projects'
import { Rights } from './rights'
import { Roster } from './roster'
import { MessageBus } from './bus'
import { Tasks } from './tasks'
import { ProjectScope } from './project-scope'

import { collect } from './graph'
import { dashboard } from './dashboard'
import { Memory } from './memory'
import { UsageLog } from './usage'
import { previewRemoval, removeHistory } from './retention'
import type { Age } from '../shared/retention'
import { setupProcesses, type Processes } from './processes'
import { Secrets, setupSecrets, type Vault } from './secrets'
import { checkSchema, schema } from './schema'
export class History {
  readonly usage: UsageLog
  private db: DatabaseSync
  readonly projects: Projects
  readonly rights: Rights
  readonly team: Roster
  readonly bus: MessageBus
  readonly tasks: Tasks
  readonly memory: Memory
  readonly scope: ProjectScope
  constructor(path: string) {
    this.db = new DatabaseSync(path)
    try {
      // Deleted text is overwritten in the file and does not remain in free pages.
      this.db.exec(
        'PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000; PRAGMA secure_delete=ON; BEGIN IMMEDIATE',
      )
      // Setup, upgrade and restart repair succeed together or leave the profile as it was.
      checkSchema(this.db)
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS runs(
          id TEXT PRIMARY KEY, created INTEGER, title TEXT, author TEXT,
          mode TEXT, state TEXT, error TEXT DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS review_starts(run TEXT PRIMARY KEY REFERENCES runs(id),at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS run_notes(run TEXT PRIMARY KEY REFERENCES runs(id),refs TEXT NOT NULL);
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
        CREATE INDEX IF NOT EXISTS continuation_source ON continuations(source);
        UPDATE runs SET state='stopped', error='Beim letzten Beenden unterbrochen.'
          WHERE state='running';
      `)
      this.projects = new Projects(this.db)
      this.team = new Roster(this.db)
      this.rights = new Rights(this.db)
      this.memory = new Memory(this.db, this.team)
      this.scope = new ProjectScope(this.db)
      this.memory.attach(this.scope)
      this.bus = new MessageBus(this.db, this.scope)
      this.tasks = new Tasks(this.db, this.scope)
      setupResults(this.db)
      this.scope.migrateLegacy()
      this.usage = new UsageLog(this.db, this.scope)
      setupSecrets(this.db)
      setupProcesses(this.db)
      this.db.exec('PRAGMA user_version=' + schema + '; COMMIT')
    } catch (error) {
      // Closing rolls back whatever is still open.
      this.db.close()
      throw error
    }
  }
  inspect<T>(read: (db: DatabaseSync) => T) {
    return read(this.db)
  }
  watch(processes: Processes) {
    processes.attach(this.db)
  }
  secrets(dir: string, vault: Vault) {
    return new Secrets(this.db, dir, vault)
  }
  previewRemoval(days: Age) {
    return previewRemoval(this.db, days)
  }
  removeHistory(days: Age) {
    return removeHistory(this.db, days)
  }
  bookmark(input: import('../shared/results').Bookmark) {
    mark(this.db, input)
  }
  assignProject(input: Assignment) {
    const parsed = assignment.parse(input)
    if (parsed.project && !this.scope.hasProject(parsed.project))
      throw Error('Projekt nicht gefunden.')
    if (parsed.kind === 'Chat') {
      const row = this.db.prepare('SELECT room FROM letters WHERE id=?').get(parsed.id)
      if (!row) throw Error('Quelle fehlt.')
      this.scope.assign('Chat', String(row.room), parsed.project || null)
    } else this.scope.assign(parsed.kind, parsed.id, parsed.project || null)
  }
  forgetProject(id: string) {
    this.scope.forget(id)
    return this.projects.forget(id)
  }
  private resolve(input: Request, project?: Scope) {
    if (!input.context) return []
    const { source, senders } = input.context
    const parent = this.db.prepare('SELECT state, author, mode FROM runs WHERE id=?').get(source)
    if (parent?.state !== 'done')
      throw Error('Nur abgeschlossene Aufträge können fortgesetzt werden.')
    if (project !== undefined) {
      const owner = this.scope.projectOf('Auftrag', source)
      if (project === null ? owner !== null : owner !== project)
        throw Error('Auftrag nicht mehr verfügbar.')
    }
    if (parent.author !== input.author || parent.mode !== input.mode)
      throw Error('Anbieter und Modus dürfen bei der Fortsetzung nicht wechseln.')
    const selected = this.messages(source).filter((message) => senders.includes(message.sender))
    if (selected.length !== senders.length) throw Error('Unbekannte Nachricht im Kontext.')
    if (selected.reduce((sum, m) => sum + m.body.length, 0) > contextLimit)
      throw Error('Kontext ist länger als 48.000 Zeichen.')
    return selected
  }
  begin(input: Request, approve?: (details: string[]) => boolean, project?: Scope) {
    return this.beginWithContext(input, approve, project).id
  }
  beginWithContext(input: Request, approve?: (details: string[]) => boolean, project?: Scope) {
    if (typeof project === 'string') this.scope.requireProject(project)
    const id = randomUUID()
    this.db.exec('BEGIN')
    try {
      const selected = this.resolve(input, project)
      this.db
        .prepare("INSERT INTO runs(id,created,title,author,mode,state) VALUES(?,?,?,?,?,'running')")
        .run(id, Date.now(), input.prompt.slice(0, 100), input.author, input.mode)
      if (typeof project === 'string') this.scope.assign('Auftrag', id, project)
      this.add(id, 'user', input.prompt)
      if (input.knowledge && input.context)
        throw Error('Wissen nur für einen neuen Auftrag auswählen.')
      const cast = this.team.capture(id, input, approve, project)
      const inherited = input.context
        ? this.db.prepare('SELECT refs FROM run_notes WHERE run=?').get(input.context.source)
        : undefined
      const refs: Request['knowledge'] = inherited
        ? JSON.parse(String(inherited.refs))
        : input.knowledge
      const knowledge = refs ? this.memory.context(refs, cast, input.mode, project) : []
      if (refs) this.db.prepare('INSERT INTO run_notes VALUES(?,?)').run(id, JSON.stringify(refs))
      if (input.context)
        this.db
          .prepare('INSERT INTO continuations VALUES(?,?,?)')
          .run(id, input.context.source, JSON.stringify(selected.map((m) => m.sender)))
      this.db.exec('COMMIT')
      return { id, selected, cast, knowledge: inherited ? [] : knowledge }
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
  runs(project?: Scope) {
    const filter = this.scope.match('Auftrag', 'r.id', project)
    const rows = this.db
      .prepare(
        `SELECT r.*, c.source, c.senders, a.profiles FROM runs r
      LEFT JOIN run_agents a ON a.run=r.id
      LEFT JOIN continuations c ON c.child=r.id
      WHERE ${filter.sql} ORDER BY r.rowid DESC`,
      )
      .all(...filter.args)
    return rows.map(({ source, senders, profiles, ...row }) => ({
      ...row,
      ...(profiles ? { cast: JSON.parse(String(profiles)) } : {}),
      ...(source ? { context: { source, senders: JSON.parse(String(senders)) } } : {}),
    })) as Run[]
  }
  messages(id: string, project?: Scope) {
    if (project !== undefined) {
      const owner = this.scope.projectOf('Auftrag', id)
      if (project === null ? owner !== null : owner !== project)
        throw Error('Auftrag nicht gefunden.')
    }
    return this.db
      .prepare('SELECT sender,body,created FROM messages WHERE run_id=? ORDER BY rowid')
      .all(id) as Message[]
  }
  beginReview(id: string) {
    this.db.prepare('INSERT INTO review_starts VALUES(?,?)').run(id, Date.now())
  }
  dashboard(project?: Scope) {
    return dashboard(this.db, project, this.scope)
  }
  graph(project?: Scope) {
    return collect(this.db, this, project)
  }
  close() {
    if (this.db.isOpen) this.db.close()
  }
}
