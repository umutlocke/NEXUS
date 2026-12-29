import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import {
  initialQueue,
  queueSettings,
  type Job,
  type JobKind,
  type QueueSettings,
  type QueueView,
} from '../shared/queue'

export const maxWaiting = 50
/** `pause` and `halt` keep the work resumable, `zeit` is the time limit. No reason means stopped. */
export type StopReason = 'pause' | 'halt' | 'zeit'
export type Outcome = {
  state: 'fertig' | 'pausiert' | 'Fehler' | 'abgebrochen'
  /** Shown to the user and stored. Never put content or provider texts here. */
  reason?: string
}
export type Entry = {
  kind: JobKind
  item: string
  project?: string
  /** Jobs in the same lane never run at the same time. */
  lane?: string
  seconds?: number
  /** Holds content that is deliberately not stored and is therefore lost with the session. */
  secret?: boolean
  /** Job that causes this one without user input. Used to find loops across chat and board. */
  parent?: string
}
export type Work = {
  /** Reason to keep waiting, or nothing. Throws if the job can never start. */
  ready?: () => string
  /** Checks release and rights again, then works. Must not throw synchronously. */
  run: (signal: AbortSignal) => Promise<Outcome>
  /** The job leaves the queue without having started. */
  drop?: (state: 'pausiert' | 'abgebrochen', reason: string) => void
  /** Called after the final state is stored. */
  settled?: () => void
}
type Open = Entry & {
  id: string
  work: Work
  controller: AbortController
  calls: number
  reason: string
  finish: () => void
}
const text = (error: unknown) =>
  error instanceof Error ? error.message.slice(0, 300) : 'Start nicht möglich.'

/**
 * One main process owns the queue. The database holds identity and state only. Prompts and
 * released profiles live in memory, so nothing can start again without a new release.
 */
export class Queue {
  held = false
  /** Work outside the queue or an emergency stop that keeps everything waiting. */
  blocked = () => false
  /** Called when a job was added. */
  changed = () => {}
  /** True if both would draw on the same limited budget. */
  shares: (a: string, b: string) => boolean = () => false
  private waiting = new Map<string, Open>()
  private running = new Map<string, Open>()
  constructor(private db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS jobs(
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, item TEXT NOT NULL, project TEXT NOT NULL,
        state TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL,
        started INTEGER, ended INTEGER, attempts INTEGER NOT NULL DEFAULT 0,
        calls INTEGER NOT NULL DEFAULT 0, secret INTEGER NOT NULL DEFAULT 0, parent TEXT);
      CREATE UNIQUE INDEX IF NOT EXISTS jobs_once ON jobs(kind,item) WHERE state IN ('wartet','läuft');
      CREATE INDEX IF NOT EXISTS jobs_item ON jobs(item);
      CREATE INDEX IF NOT EXISTS jobs_state ON jobs(state);
      CREATE TABLE IF NOT EXISTS queue_settings(id INTEGER PRIMARY KEY CHECK(id=1),
        parallel INTEGER NOT NULL,rounds INTEGER NOT NULL,seconds INTEGER NOT NULL,retries INTEGER NOT NULL);
      UPDATE jobs SET ended=unixepoch()*1000,
        reason=CASE WHEN secret THEN 'NEXUS wurde beendet. Die Obsidian-Notiz ist nicht gespeichert. Auftrag neu stellen.'
          WHEN state='läuft' THEN 'NEXUS wurde während der Ausführung beendet.'
          ELSE 'NEXUS wurde vor dem Start beendet.' END,
        state=CASE WHEN secret THEN 'abgebrochen' ELSE 'pausiert' END
      WHERE state IN ('wartet','läuft');`)
  }
  settings(): QueueSettings {
    const row = this.db
      .prepare('SELECT parallel,rounds,seconds,retries FROM queue_settings WHERE id=1')
      .get()
    return row ? queueSettings.parse({ ...row }) : initialQueue
  }
  configure(input: QueueSettings) {
    const s = queueSettings.parse(input)
    this.db
      .prepare('INSERT OR REPLACE INTO queue_settings VALUES(1,?,?,?,?)')
      .run(s.parallel, s.rounds, s.seconds, s.retries)
    this.pump()
  }
  get size() {
    return this.waiting.size
  }
  private find(kind: JobKind, item: string) {
    return [...this.running.values(), ...this.waiting.values()].find(
      (j) => j.kind === kind && j.item === item,
    )
  }
  /** Id of the waiting or running job for this item. */
  open(kind: JobKind, item: string) {
    return this.find(kind, item)?.id
  }
  /** Call before storing anything for a new job. */
  admit(kind?: JobKind, item?: string) {
    const known = kind && item && this.find(kind, item)
    if (known)
      throw Error(
        this.running.has(known.id)
          ? 'Dieser Auftrag läuft bereits.'
          : 'Dieser Auftrag steht bereits in der Warteschlange.',
      )
    if (this.waiting.size >= maxWaiting)
      throw Error('Die Warteschlange ist mit ' + maxWaiting + ' Aufträgen voll.')
  }
  /** Calls made by the jobs that led to this one. Refuses an item that caused itself. */
  private ancestry(entry: Entry) {
    const chain = this.db
      .prepare(
        `WITH RECURSIVE up(id,kind,item,calls,parent) AS (
           SELECT id,kind,item,calls,parent FROM jobs WHERE id=?
           UNION SELECT j.id,j.kind,j.item,j.calls,j.parent FROM jobs j JOIN up ON j.id=up.parent)
         SELECT id,kind,item,calls FROM up`,
      )
      .all(entry.parent ?? '')
    if (entry.parent && !chain.length) throw Error('Auslösender Auftrag fehlt.')
    if (chain.some((j) => j.kind === entry.kind && j.item === entry.item))
      throw Error('Endlosschleife verhindert. Der Auftrag würde sich selbst erneut auslösen.')
    // Each job continues the count of its parent.
    return Math.max(
      0,
      ...chain.map((j) => this.running.get(String(j.id))?.calls ?? Number(j.calls)),
    )
  }
  /** Adds a job and starts it if possible. `done` resolves once it is finished or dropped. */
  add(entry: Entry, work: Work): { id: string; done: Promise<void> } {
    this.admit(entry.kind, entry.item)
    const calls = this.ancestry(entry)
    let finish = () => {}
    const done = new Promise<void>((resolve) => (finish = resolve))
    // A paused job keeps its id, so repeated attempts stay one job.
    const old = this.db
      .prepare(
        "SELECT id FROM jobs WHERE kind=? AND item=? AND state IN ('pausiert','Fehler') ORDER BY created DESC LIMIT 1",
      )
      .get(entry.kind, entry.item)
    const id = String(old?.id ?? randomUUID())
    this.db
      .prepare(
        `INSERT INTO jobs(id,kind,item,project,state,created,secret,parent) VALUES(?,?,?,?,'wartet',?,?,?)
         ON CONFLICT(id) DO UPDATE SET state='wartet',reason='',ended=NULL,calls=0,
           project=excluded.project,created=excluded.created,secret=excluded.secret,parent=excluded.parent`,
      )
      .run(
        id,
        entry.kind,
        entry.item,
        entry.project ?? '',
        Date.now(),
        Number(!!entry.secret),
        entry.parent ?? null,
      )
    this.waiting.set(id, {
      ...entry,
      id,
      work,
      calls,
      finish,
      reason: '',
      controller: new AbortController(),
    })
    this.pump()
    this.changed()
    return { id, done }
  }
  /** Why a job cannot start now. */
  private obstacle(job: Open, parallel: number) {
    for (const other of this.running.values()) {
      if (job.lane && job.lane === other.lane)
        return job.kind === 'Chat'
          ? 'Wartet auf den laufenden Auftrag in diesem Chat'
          : 'Wartet auf den laufenden Direktauftrag'
      // The running job reserves the rest of the budget. Its use is only known at the end.
      if (this.shares(job.project ?? '', other.project ?? ''))
        return 'Wartet auf die Abrechnung des laufenden Auftrags · gemeinsames Limit'
    }
    if (this.running.size >= parallel) return 'Wartet auf einen freien Platz'
    return job.work.ready?.() ?? ''
  }
  /** Starts what may start, oldest first. */
  pump() {
    // Jobs may still end while the app is closing.
    if (!this.db.isOpen) return
    const idle = this.held || this.blocked()
    const { parallel, seconds } = this.settings()
    for (const job of [...this.waiting.values()]) {
      if (!this.waiting.has(job.id)) continue
      if (idle) {
        job.reason = this.held ? 'Warteschlange angehalten' : 'Wartet auf eine andere Aktion'
        continue
      }
      try {
        job.reason = this.obstacle(job, parallel)
      } catch (error) {
        this.drop(job, 'pausiert', text(error))
        continue
      }
      if (!job.reason) this.start(job, Math.min(seconds, job.seconds ?? seconds))
    }
    if (!this.waiting.size) this.held = false
  }
  private start(job: Open, seconds: number) {
    this.waiting.delete(job.id)
    this.running.set(job.id, job)
    this.db
      .prepare("UPDATE jobs SET state='läuft',reason='',started=?,attempts=attempts+1 WHERE id=?")
      .run(Date.now(), job.id)
    const timer = setTimeout(() => job.controller.abort('zeit'), Math.max(1, seconds * 1000))
    void job.work
      .run(job.controller.signal)
      .catch((): Outcome => ({ state: 'Fehler', reason: 'Unerwartet beendet.' }))
      .then((outcome) => {
        clearTimeout(timer)
        this.running.delete(job.id)
        this.settle(job, outcome.state, outcome.reason ?? '')
        this.pump()
      })
  }
  private settle(job: Open, state: Outcome['state'], reason: string) {
    // Content that is not stored cannot be sent a second time.
    if (job.secret && state !== 'fertig') state = 'abgebrochen'
    // The next start marks the job as interrupted if the profile is already closed.
    if (this.db.isOpen)
      this.db
        .prepare('UPDATE jobs SET state=?,reason=?,ended=?,calls=? WHERE id=?')
        .run(state, reason, Date.now(), job.calls, job.id)
    job.work.settled?.()
    job.finish()
  }
  private drop(job: Open, state: 'pausiert' | 'abgebrochen', reason: string) {
    this.waiting.delete(job.id)
    job.work.drop?.(state, reason)
    this.settle(job, state, reason)
  }
  /** Asked before every model call. Returns the reason if the job may not continue. */
  permit(item: string) {
    for (const job of this.running.values())
      if (job.item === item) {
        const { rounds } = this.settings()
        if (job.calls >= rounds)
          return 'Rundenlimit erreicht · ' + rounds + ' Aufrufe ohne neue Eingabe'
        job.calls++
        return ''
      }
    return ''
  }
  hold() {
    if (this.waiting.size) this.held = true
    this.pump()
  }
  release() {
    this.held = false
    this.pump()
  }
  /** Ends running jobs. Everything else stays where it is. */
  abort(kind?: JobKind, reason?: StopReason, item?: string) {
    for (const job of this.running.values())
      if ((!kind || job.kind === kind) && (!item || job.item === item)) job.controller.abort(reason)
  }
  /** Stopping must not start the next job. */
  stop() {
    this.hold()
    this.abort()
  }
  /** Leaves nothing behind that could start again on its own. */
  halt() {
    for (const job of [...this.waiting.values()])
      this.drop(job, 'pausiert', 'Notstopp vor dem Start.')
    this.held = false
    this.abort(undefined, 'halt')
  }
  cancel(id: string) {
    const waiting = this.waiting.get(id)
    if (waiting) this.drop(waiting, 'abgebrochen', 'Vom Benutzer entfernt.')
    else if (this.running.has(id)) this.running.get(id)!.controller.abort()
    else
      this.db
        .prepare(
          "UPDATE jobs SET state='abgebrochen',reason='Vom Benutzer entfernt.' WHERE id=? AND state IN ('pausiert','Fehler')",
        )
        .run(id)
    this.pump()
  }
  /** A paused or failed job the user may take up again. */
  resumable(id: string) {
    const row = this.db
      .prepare("SELECT kind,item,secret FROM jobs WHERE id=? AND state IN ('pausiert','Fehler')")
      .get(id)
    if (!row) throw Error('Dieser Auftrag lässt sich nicht fortsetzen.')
    if (row.secret)
      throw Error('Die Obsidian-Notiz ist nicht gespeichert. Notiz auswählen und neu senden.')
    return { kind: row.kind as JobKind, item: String(row.item) }
  }
  view(): QueueView {
    const rows = this.db
      .prepare(
        `SELECT j.id,j.kind,j.item,j.state,j.reason,j.created,j.attempts,
           coalesce(r.title,o.title,json_extract(t.data,'$.title'),'') title
         FROM jobs j
           LEFT JOIN runs r ON j.kind='Auftrag' AND r.id=j.item
           LEFT JOIN letters l ON j.kind='Chat' AND l.id=j.item LEFT JOIN rooms o ON o.id=l.room
           LEFT JOIN tasks t ON j.kind='Aufgabe' AND t.id=j.item
         WHERE j.state IN ('wartet','läuft') OR (j.state IN ('pausiert','Fehler')
           AND coalesce(json_extract(t.data,'$.state'),'') NOT IN ('Abgeschlossen','Abgebrochen'))
         ORDER BY j.state='läuft' DESC,j.state='wartet' DESC,j.created,j.rowid LIMIT 100`,
      )
      .all() as unknown as Job[]
    return {
      held: this.held,
      settings: this.settings(),
      jobs: rows.map((j) => ({ ...j, reason: this.waiting.get(j.id)?.reason || j.reason })),
    }
  }
}
