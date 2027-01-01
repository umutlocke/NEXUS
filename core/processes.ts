import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import type { DatabaseSync } from 'node:sqlite'
import { basename } from 'node:path'
import { halted, type Interrupted, type Leftover } from '../shared/emergency'
import { endTree, exists, finish as endAll, list, win, type Seen } from './process-system'

/** Clock resolution of the system query. `ps` cuts start times to whole seconds. */
const tolerance = win ? 100 : 2000
const beat = 3000
const times = {
  /** First and later looks at what a running program has started. */
  first: 2000,
  again: 10000,
  /** Helpers such as the clean-up after a fetch may take a moment longer than their program. */
  settle: 3000,
  recheck: 30000,
}
const rounds = 6
type Row = { row?: number; pid: number; name: string; began: number; until: number; alive: number }
/** A program NEXUS has started, together with everything known to come from it. */
type Clan = {
  root: Row
  kin: Row[]
  found: Seen[]
  /** Only while the program itself is running. */
  child?: ChildProcess
  earlier: boolean
  /** Set as soon as NEXUS wants it to end, including everything it started. */
  stopped: boolean
  /** Time the program gets to clean up after itself. */
  grace: number
  tries: number
  stuck: boolean
  /** Shown to the user, until it is certain that nothing is left. */
  shown: boolean
  /** The system gave no answer, so nobody knows whether anything is left. */
  blind: boolean
}

export function setupProcesses(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS processes(
    id INTEGER PRIMARY KEY, pid INTEGER NOT NULL, name TEXT NOT NULL,
    began INTEGER NOT NULL, until INTEGER NOT NULL, alive INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS emergency(
    id INTEGER PRIMARY KEY CHECK(id=1), since INTEGER NOT NULL, items TEXT NOT NULL);`)
}
/** Ids are reused. Only the start time and the name tell whether it is still the same process. */
export function same(row: Row, seen: Seen) {
  return (
    seen.pid === row.pid &&
    seen.started >= row.began - tolerance &&
    seen.started <= row.until + tolerance &&
    (seen.name === undefined || seen.name.toLowerCase() === row.name.toLowerCase())
  )
}
/**
 * Windows ends direct children together with NEXUS, but not what those started.
 * While the parent was known to be alive, nobody else could have had its id.
 * Elsewhere, `ps` cuts start times to whole seconds, so a child can look older than its parent.
 * That is safe to allow: no id is given out while a process group still carries it, and each
 * recorded process starts its own session, which no outsider can join.
 */
export function descends(row: Row, seen: Seen, slack = win ? 0 : tolerance) {
  return (
    (seen.parent === row.pid || seen.group === row.pid) &&
    seen.pid !== row.pid &&
    seen.started >= row.began - slack &&
    seen.started <= row.alive
  )
}
/** Everything that is still running and provably comes from these processes. */
export function family(rows: Row[], all: Seen[]) {
  const seen = all.filter((s) => !s.ended)
  const found = new Map<number, Seen>()
  const open = [...rows]
  for (const s of seen)
    if (rows.some((r) => same(r, s))) {
      found.set(s.pid, s)
      open.push(member(s))
    }
  for (let row = open.pop(); row; row = open.pop())
    for (const s of seen)
      if (!found.has(s.pid) && descends(row, s)) {
        found.set(s.pid, s)
        open.push(member(s))
      }
  return [...found.values()]
}
/** It was running when the list was made, so its id cannot belong to anyone else in there. */
const member = (s: Seen): Row => ({
  pid: s.pid,
  name: s.label ?? '',
  began: s.started,
  until: s.started,
  alive: Infinity,
})

/** Every program NEXUS starts on its own goes through here. User terminals do not. */
export class Processes {
  private db?: DatabaseSync
  private children = new Map<ChildProcess, { clan?: Clan; end: () => void }>()
  private clans = new Set<Clan>()
  private timer?: NodeJS.Timeout
  private next?: { at: number; timer: NodeJS.Timeout }
  private looking: Promise<void> = Promise.resolve()
  private sweeping?: Promise<void>
  since: number | null = null
  stored = true
  items: Interrupted[] = []
  left: Leftover[] = []
  checked = true
  changed = () => {}
  constructor(
    private query: () => Promise<Seen[] | undefined> = list,
    private finish: (targets: Seen[]) => Promise<void> = endAll,
    private waits = times,
  ) {}

  attach(db: DatabaseSync) {
    this.db = db
    for (const root of db
      .prepare('SELECT id AS row,pid,name,began,until,alive FROM processes')
      .all() as unknown as Row[])
      this.clans.add(clan(root, { earlier: true }))
    const lock = db.prepare('SELECT since,items FROM emergency').get()
    if (lock) {
      this.since = Number(lock.since)
      this.items = JSON.parse(String(lock.items))
    }
  }
  /** Ends what is left and stops writing before the database closes. The next start checks it. */
  detach() {
    this.db = undefined
    this.changed = () => {}
    clearInterval(this.timer)
    clearTimeout(this.next?.timer)
    this.timer = this.next = undefined
    this.end()
    for (const child of this.children.keys()) this.kill(child, 'SIGKILL')
    this.clans.clear()
  }
  end() {
    for (const { end } of this.children.values()) end()
  }
  private pulse() {
    const now = Date.now()
    for (const c of this.clans) if (c.child) this.mark(c.root, now)
  }
  private mark(row: Row, at: number) {
    row.alive = at
    if (row.row !== undefined)
      try {
        this.db?.prepare('UPDATE processes SET alive=? WHERE id=?').run(at, row.row)
      } catch {
        /* An older time only makes the later check more cautious. */
      }
  }
  get running() {
    return this.children.size
  }
  /** True while programs are running or NEXUS still ends something they have left behind. */
  get busy() {
    return !!this.children.size || this.sweeping !== undefined
  }
  get pending() {
    const stuck = this.left.filter((p) => p.kind === 'stuck')
    return stuck.length
      ? 'Nicht beendet: ' + names(stuck) + '. ' + manual
      : 'Es werden noch Prozesse beendet. Kurz warten.'
  }
  guard() {
    if (this.since !== null) throw Error(halted)
  }
  private record(row: Row) {
    if (!this.db) return
    const { lastInsertRowid } = this.db
      .prepare('INSERT INTO processes(pid,name,began,until,alive) VALUES(?,?,?,?,?)')
      .run(row.pid, row.name, row.began, row.until, row.alive)
    row.row = Number(lastInsertRowid)
  }
  spawn(file: string, args: string[], options: SpawnOptions, end?: () => void) {
    this.guard()
    const began = Date.now()
    const child = spawn(file, args, options)
    const entry: { clan?: Clan; end: () => void } = { end: end ?? (() => this.terminate(child)) }
    this.children.set(child, entry)
    child.once('close', () => this.gone(child))
    child.once('error', () => {
      if (child.pid === undefined) this.gone(child)
    })
    if (child.pid === undefined) return child
    const now = Date.now()
    const root = { pid: child.pid, name: label(file), began, until: now, alive: now }
    const c = (entry.clan = clan(root, { child }))
    this.clans.add(c)
    // Until this event, the system cannot give the id to anyone else.
    child.once('exit', () => {
      this.mark(c.root, Date.now())
      c.child = undefined
      if (!c.stopped) this.soon(this.waits.settle)
    })
    this.timer ??= setInterval(() => this.pulse(), beat).unref()
    this.soon(this.waits.first)
    try {
      this.record(root)
    } catch {
      // Without a record, a crash would leave the process unnoticed.
      this.terminate(child)
    }
    return child
  }
  private gone(child: ChildProcess) {
    if (!this.children.delete(child)) return
    if (!this.children.size) {
      clearInterval(this.timer)
      this.timer = undefined
    }
    this.changed()
  }
  /** Ends a program and everything it has started, and checks that it worked. */
  terminate(child: ChildProcess, signal: NodeJS.Signals = 'SIGKILL') {
    const c = this.children.get(child)?.clan
    if (c?.stopped) return
    if (c) {
      c.stopped = true
      if (signal !== 'SIGKILL' && !win) c.grace = Date.now() + this.waits.settle
    }
    const end = () => {
      this.kill(child, signal)
      void this.sweep()
    }
    if (win) end()
    // Elsewhere a tool in its own group loses every trace of its origin with its parent.
    else void Promise.race([this.inspect(), pause(1000)]).then(end)
  }
  private kill(child: ChildProcess, signal: NodeJS.Signals) {
    if (child.pid && child.exitCode === null && child.signalCode === null)
      endTree(child.pid, signal, () => child.kill('SIGKILL'))
  }
  /** Several programs often end together, so one look serves all of them. */
  private soon(ms: number) {
    const at = Date.now() + ms
    if (this.next && this.next.at <= at) return
    clearTimeout(this.next?.timer)
    const timer = setTimeout(() => {
      this.next = undefined
      void this.inspect()
    }, ms).unref()
    this.next = { at, timer }
  }
  private forget(rows: Row[]) {
    for (const { row } of rows)
      if (row !== undefined)
        try {
          this.db?.prepare('DELETE FROM processes WHERE id=?').run(row)
        } catch {
          /* The next start checks the entry again. */
        }
  }
  /** Locks first, then ends. A failed write must not keep anything running. */
  halt(items: Interrupted[]) {
    this.since ??= Date.now()
    this.items = [...this.items, ...items]
    this.end()
    try {
      this.db
        ?.prepare('INSERT OR REPLACE INTO emergency VALUES(1,?,?)')
        .run(this.since, JSON.stringify(this.items))
      this.stored = true
    } catch {
      this.stored = false
    }
    // What a finished order has left behind stops as well.
    for (const c of this.clans) if (!c.earlier) c.stopped = true
    void this.sweep()
    this.changed()
  }
  release() {
    if (this.children.size) throw Error(this.pending)
    this.db?.exec('DELETE FROM emergency')
    this.since = null
    this.items = []
    this.stored = true
    this.changed()
  }
  /** Compares the records with the running processes, one look after the other. */
  inspect() {
    const look = this.looking.then(() => this.look())
    this.looking = look.catch(() => {})
    return look
  }
  private async look() {
    const clans = [...this.clans]
    const asked = Date.now()
    const answer = clans.length ? await this.query().catch(() => undefined) : []
    // A list that leaves out a living process or its start time would make NEXUS forget it without a word.
    const pids = new Set(answer?.filter((s) => s.started).map((s) => s.pid))
    const known = clans.flatMap((c) => [c.root, ...c.kin])
    const seen = known.some((r) => !pids.has(r.pid) && exists(r.pid)) ? undefined : answer
    // Only what is no longer under control needs the answer.
    this.checked = seen !== undefined || clans.every((c) => c.child && !c.stopped)
    if (seen)
      for (const c of clans) {
        c.found = family([c.root, ...c.kin], seen)
        this.learn(c, asked)
        if (c.blind) {
          Object.assign(c, { blind: false, stuck: false, tries: 1 })
          void this.sweep()
        }
        if (c.found.length || c.child) continue
        this.forget([c.root, ...c.kin])
        this.clans.delete(c)
      }
    const left = new Map<number, Leftover>()
    // A program that has only just ended may still have a helper tidying up.
    const fresh = (c: Clan) => !c.earlier && asked < c.root.alive + this.waits.settle / 2
    const ended = [...this.clans].filter((c) => !c.child && (!c.stopped || c.shown))
    for (const c of this.clans)
      if (c.stuck || (ended.includes(c) && !fresh(c))) {
        c.shown = true
        for (const { pid, label, started } of c.found)
          left.set(pid, {
            pid,
            name: label ?? c.root.name,
            began: started,
            kind: c.stuck ? 'stuck' : c.earlier ? 'earlier' : 'stray',
          })
      }
    this.left = [...left.values()]
    if (this.children.size) this.soon(this.waits.again)
    if (ended.some(fresh)) this.soon(this.waits.settle)
    if (this.left.some((p) => p.kind !== 'earlier') || !this.checked) this.soon(this.waits.recheck)
    this.changed()
  }
  /** Keeps descendants on record. They stay traceable when a process between them ends. */
  private learn(c: Clan, at: number) {
    const gone = c.kin.filter((k) => !c.found.some((s) => same(k, s)))
    this.forget(gone)
    c.kin = c.kin.filter((k) => !gone.includes(k))
    for (const s of c.found) {
      // After a restart, every record stands for itself.
      if ([...this.clans].some((o) => same(o.root, s))) continue
      const known = c.kin.find((k) => same(k, s))
      if (known) {
        this.mark(known, at)
        continue
      }
      const row = { ...member(s), alive: Math.max(at, s.started) }
      c.kin.push(row)
      try {
        this.record(row)
      } catch {
        /* Known until NEXUS ends. */
      }
    }
  }
  /** Ends what stopped programs have left, until nothing is there or the system refuses. */
  private sweep() {
    return (this.sweeping ??= this.round().finally(() => {
      this.sweeping = undefined
      if (this.open().length) void this.sweep()
      this.changed()
    }))
  }
  private open() {
    return [...this.clans].filter((c) => c.stopped && !c.stuck)
  }
  private async round() {
    while (this.open().length) {
      await this.inspect()
      const now = Date.now()
      const due = this.open().filter((c) => c.grace <= now)
      // A program that `taskkill` is still busy with gets one round.
      const targets = due.filter((c) => c.tries || !c.child).flatMap((c) => c.found)
      for (const c of due)
        if (++c.tries > rounds) {
          c.stuck = true
          c.blind = !this.checked
          // Otherwise an order would wait forever for output that nobody writes any more.
          for (const [child, { clan }] of this.children)
            if (clan === c && !c.child) for (const s of child.stdio) s?.destroy()
        }
      if (targets.length) await this.finish(targets)
      if (this.open().length) await pause(300)
      else if (due.length) await this.inspect()
    }
  }
  /** Checks the identity again right before ending anything. */
  async endLeft() {
    await this.inspect()
    if (!this.checked) throw Error('Frühere Prozesse ließen sich nicht prüfen. Nichts beendet.')
    for (const c of this.clans)
      if (!c.child || c.stuck) Object.assign(c, { stopped: true, stuck: false, tries: 1 })
    await this.sweep()
    if (!this.checked) throw Error('Das Ende der Prozesse ließ sich nicht prüfen. ' + manual)
    if (this.left.some((p) => p.kind === 'stuck')) throw Error(this.pending)
  }
}
const manual = 'Im Task-Manager oder in der Aktivitätsanzeige prüfen.'
const names = (list: Leftover[]) => list.map((p) => p.name + ' (PID ' + p.pid + ')').join(', ')
const label = (file: string) => basename(file).replace(/\.exe$/i, '')
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const clan = (root: Row, more: Partial<Clan>): Clan => ({
  root,
  kin: [],
  found: [],
  earlier: false,
  stopped: false,
  grace: 0,
  tries: 0,
  stuck: false,
  shown: false,
  blind: false,
  ...more,
})
export const processes = new Processes()
export const terminate = (child: ChildProcess) => processes.terminate(child)
