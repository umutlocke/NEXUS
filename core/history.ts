import { setupResults, assign, mark } from './results'
import type { Assignment } from '../shared/results'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { Cast, Request, Run, Message } from '../shared/api'
import { contextLimit } from '../shared/api'
import { Projects } from './projects'
import { registerTerminalProjects } from './terminal-projects'
import { Rights } from './rights'
import { Roster } from './roster'
import { MessageBus } from './bus'
import { Tasks } from './tasks'

import { collect } from './graph'
import { dashboard } from './dashboard'
import { Memory } from './memory'
import { UsageLog } from './usage'
import { Queue } from './queue'
import { previewRemoval, removeHistory } from './retention'
import type { Age } from '../shared/retention'
import { setupProcesses, type Processes } from './processes'
import { Secrets, setupSecrets, type Vault } from './secrets'
import { checkSchema, schema } from './schema'
import { Onboarding } from './onboarding'
import { setupWorktrees } from './worktrees'
export class History {
  readonly usage: UsageLog
  readonly queue: Queue
  private db: DatabaseSync
  readonly projects: Projects
  readonly rights: Rights
  readonly team: Roster
  readonly bus: MessageBus
  readonly tasks: Tasks
  readonly memory: Memory
  readonly onboarding: Onboarding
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
      registerTerminalProjects((id) => this.projects.root(id))
      this.team = new Roster(this.db)
      this.rights = new Rights(this.db)
      this.memory = new Memory(this.db, this.team)
      this.bus = new MessageBus(this.db)
      this.tasks = new Tasks(this.db)
      setupResults(this.db)
      this.usage = new UsageLog(this.db)
      this.queue = new Queue(this.db)
      this.queue.shares = (a, b) => this.usage.shares(a, b)
      this.usage.permit = (item) => this.queue.permit(item)
      this.usage.retries = () => this.queue.settings().retries
      setupSecrets(this.db)
      setupProcesses(this.db)
      setupWorktrees(this.db)
      this.onboarding = new Onboarding(this.db, this.team, this.projects)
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
    if (this.queue.size) throw Error('Warteschlange zuerst leeren.')
    return removeHistory(this.db, days)
  }
  bookmark(input: import('../shared/results').Bookmark) {
    mark(this.db, input)
  }
  assignProject(input: Assignment) {
    assign(this.db, input)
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
  begin(input: Request, approve?: (details: string[]) => boolean) {
    return this.beginWithContext(input, approve).id
  }
  beginWithContext(
    input: Request,
    approve?: (details: string[]) => boolean,
    validate?: (cast: Cast) => void,
  ) {
    const id = randomUUID()
    this.db.exec('BEGIN')
    try {
      const selected = this.resolve(input)
      this.db
        .prepare("INSERT INTO runs(id,created,title,author,mode,state) VALUES(?,?,?,?,?,'running')")
        .run(id, Date.now(), input.prompt.slice(0, 100), input.author, input.mode)
      this.add(id, 'user', input.prompt)
      if (input.knowledge && input.context)
        throw Error('Wissen nur für einen neuen Auftrag auswählen.')
      const cast = this.team.capture(id, input, approve)
      validate?.(cast)
      const inherited = input.context
        ? this.db.prepare('SELECT refs FROM run_notes WHERE run=?').get(input.context.source)
        : undefined
      const refs: Request['knowledge'] = inherited
        ? JSON.parse(String(inherited.refs))
        : input.knowledge
      const knowledge = refs ? this.memory.context(refs, cast, input.mode) : []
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
  /** True if the same new question to the same provider is already open. */
  asked({ author, mode, prompt }: Request) {
    return !!this.db
      .prepare(
        `SELECT 1 FROM runs r JOIN jobs j ON j.kind='Auftrag' AND j.item=r.id
           JOIN messages m ON m.run_id=r.id AND m.sender='user'
         WHERE j.state IN ('wartet','läuft') AND r.author=? AND r.mode=? AND m.body=?`,
      )
      .get(author, mode, prompt)
  }
  /** Rebuilds an interrupted run from its stored parts. A saved draft is not requested again. */
  reopen(id: string) {
    const run = this.db.prepare('SELECT author,mode,state FROM runs WHERE id=?').get(id)
    if (!run || (run.state !== 'stopped' && run.state !== 'failed'))
      throw Error('Dieser Auftrag lässt sich nicht fortsetzen.')
    const messages = this.messages(id)
    const link = this.db.prepare('SELECT source,senders FROM continuations WHERE child=?').get(id)
    const cast = this.db.prepare('SELECT profiles FROM run_agents WHERE run=?').get(id)
    const notes = this.db.prepare('SELECT refs FROM run_notes WHERE run=?').get(id)
    const input = {
      prompt: messages.find((m) => m.sender === 'user')!.body,
      author: run.author,
      mode: run.mode,
      ...(link
        ? { context: { source: link.source, senders: JSON.parse(String(link.senders)) } }
        : notes
          ? { knowledge: JSON.parse(String(notes.refs)) }
          : {}),
    } as Request
    const profiles: Cast = cast ? JSON.parse(String(cast.profiles)) : {}
    return {
      input,
      cast: profiles,
      selected: this.resolve(input),
      knowledge: input.knowledge ? this.memory.context(input.knowledge, profiles, input.mode) : [],
      draft: messages.find((m) => m.sender === input.author)?.body,
    }
  }
  restart(id: string) {
    this.db.prepare("UPDATE runs SET state='running',error='' WHERE id=?").run(id)
  }
  finish(id: string, state: Exclude<Run['state'], 'running'>, error = '') {
    this.db.prepare('UPDATE runs SET state=?,error=? WHERE id=?').run(state, error, id)
  }
  runs() {
    const rows = this.db
      .prepare(
        `SELECT r.*, c.source, c.senders, a.profiles FROM runs r
      LEFT JOIN run_agents a ON a.run=r.id
      LEFT JOIN continuations c ON c.child=r.id ORDER BY r.rowid DESC`,
      )
      .all()
    return rows.map(({ source, senders, profiles, ...row }) => ({
      ...row,
      ...(profiles ? { cast: JSON.parse(String(profiles)) } : {}),
      ...(source ? { context: { source, senders: JSON.parse(String(senders)) } } : {}),
    })) as Run[]
  }
  messages(id: string) {
    return this.db
      .prepare('SELECT sender,body,created FROM messages WHERE run_id=? ORDER BY rowid')
      .all(id) as Message[]
  }
  beginReview(id: string) {
    this.db.prepare('INSERT OR REPLACE INTO review_starts VALUES(?,?)').run(id, Date.now())
  }
  dashboard() {
    return dashboard(this.db)
  }
  graph() {
    return collect(this.db, this)
  }
  close() {
    if (this.db.isOpen) this.db.close()
  }
}
