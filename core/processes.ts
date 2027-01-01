import { execFile, spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import type { DatabaseSync } from 'node:sqlite'
import { basename, join } from 'node:path'
import { halted, type Interrupted, type Leftover } from '../shared/emergency'

const win = process.platform === 'win32'
/** Clock resolution of the system query, and the time a start may take to show up. */
const tolerance = 2000
const beat = 3000
type Row = Leftover & { row: number; until: number; alive: number }
/** `group` is the parent on Windows and the process group elsewhere. */
type Seen = { pid: number; group: number; started: number; name?: string }

export function setupProcesses(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS processes(
    id INTEGER PRIMARY KEY, pid INTEGER NOT NULL, name TEXT NOT NULL,
    began INTEGER NOT NULL, until INTEGER NOT NULL, alive INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS emergency(
    id INTEGER PRIMARY KEY CHECK(id=1), since INTEGER NOT NULL, items TEXT NOT NULL);`)
}
/** Windows can refuse `taskkill` for minutes. `fallback` then ends at least the process itself. */
export function endTree(pid: number, fallback: () => void) {
  if (win)
    execFile(
      join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'taskkill.exe'),
      ['/PID', String(pid), '/T', '/F'],
      { windowsHide: true, timeout: 4000 },
      (e) => {
        if (e) fallback()
      },
    )
  else
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      fallback()
    }
}
export function terminate(child: ChildProcess) {
  if (child.pid && child.exitCode === null && child.signalCode === null)
    endTree(child.pid, () => child.kill())
}

/** Asks the system about these ids and what they started. Undefined if it gives no answer. */
export function lookup(pids: number[]): Promise<Seen[] | undefined> {
  if (!pids.length) return Promise.resolve([])
  const ids = pids.map(Number)
  const filter = ids.map((id) => `ProcessId=${id} OR ParentProcessId=${id}`).join(' OR ')
  const [file, args] = win
    ? [
        join(
          process.env.SystemRoot ?? 'C:/Windows',
          'System32/WindowsPowerShell/v1.0/powershell.exe',
        ),
        [
          '-NoLogo',
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `$ErrorActionPreference='Stop'; Get-CimInstance Win32_Process -Filter '${filter}' | Where-Object CreationDate | ForEach-Object { '{0}|{1}|{2}|{3}' -f $_.ProcessId, $_.ParentProcessId, ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds(), $_.Name }; 'Ende'`,
        ],
      ]
    : ['/bin/ps', ['-A', '-o', 'pid=,pgid=,lstart=']]
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      {
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 4000000,
        encoding: 'utf8',
        env: { ...process.env, LC_ALL: 'C' },
      },
      (error, out) => {
        const lines = out.split(/\r?\n/).map((s) => s.trim())
        if (error || (win && !lines.includes('Ende'))) return resolve(undefined)
        resolve(
          lines.flatMap((line) => {
            const m = line.match(win ? /^(\d+)\|(\d+)\|(\d+)\|(.+)$/ : /^(\d+)\s+(\d+)\s+(.+)$/)
            if (!m) return []
            return win
              ? [{ pid: +m[1], group: +m[2], started: +m[3], name: m[4].replace(/\.exe$/i, '') }]
              : [{ pid: +m[1], group: +m[2], started: Date.parse(m[3]) }]
          }),
        )
      },
    )
  })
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
    seen.group === row.pid &&
    seen.pid !== row.pid &&
    seen.started >= row.began - slack &&
    seen.started <= row.alive
  )
}

/** Every program NEXUS starts on its own goes through here. User terminals do not. */
export class Processes {
  private db?: DatabaseSync
  private children = new Map<ChildProcess, () => void>()
  private rows = new Map<ChildProcess, number>()
  private timer?: NodeJS.Timeout
  private old: Row[] = []
  since: number | null = null
  stored = true
  items: Interrupted[] = []
  left: Leftover[] = []
  checked = true
  changed = () => {}
  constructor(private query = lookup) {}

  attach(db: DatabaseSync) {
    this.db = db
    this.old = db
      .prepare('SELECT id AS row,pid,name,began,until,alive FROM processes')
      .all() as unknown as Row[]
    const lock = db.prepare('SELECT since,items FROM emergency').get()
    if (lock) {
      this.since = Number(lock.since)
      this.items = JSON.parse(String(lock.items))
    }
  }
  /** Ends what is left and stops writing before the database closes. */
  detach() {
    this.db = undefined
    this.changed = () => {}
    clearInterval(this.timer)
    this.end()
  }
  end() {
    for (const end of this.children.values()) end()
  }
  private pulse() {
    const now = Date.now()
    try {
      for (const [child, row] of this.rows)
        if (child.exitCode === null && child.signalCode === null)
          this.db?.prepare('UPDATE processes SET alive=? WHERE id=?').run(now, row)
    } catch {
      /* An older time only makes the later check more cautious. */
    }
  }
  get running() {
    return this.children.size
  }
  guard() {
    if (this.since !== null) throw Error(halted)
  }
  spawn(file: string, args: string[], options: SpawnOptions, end?: () => void) {
    this.guard()
    const began = Date.now()
    const child = spawn(file, args, options)
    this.children.set(child, end ?? (() => terminate(child)))
    const gone = () => {
      if (!this.children.delete(child)) return
      const row = this.rows.get(child)
      this.rows.delete(child)
      if (row !== undefined) this.forget(row)
      if (!this.rows.size) clearInterval(this.timer)
      this.changed()
    }
    child.once('close', gone)
    child.once('error', () => {
      if (child.pid === undefined) gone()
    })
    if (child.pid !== undefined && this.db)
      try {
        const now = Date.now()
        const { lastInsertRowid } = this.db
          .prepare('INSERT INTO processes(pid,name,began,until,alive) VALUES(?,?,?,?,?)')
          .run(child.pid, basename(file).replace(/\.exe$/i, ''), began, now, now)
        if (!this.rows.size) this.timer = setInterval(() => this.pulse(), beat).unref()
        this.rows.set(child, Number(lastInsertRowid))
      } catch {
        // Without a record, a crash would leave the process unnoticed.
        terminate(child)
      }
    return child
  }
  private forget(row: number) {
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
    this.changed()
  }
  release() {
    if (this.children.size) throw Error('Es werden noch Prozesse beendet. Kurz warten.')
    this.db?.exec('DELETE FROM emergency')
    this.since = null
    this.items = []
    this.stored = true
    this.changed()
  }
  /** Finds processes of an earlier session, for example after a crash. */
  async inspect() {
    const rows = this.old
    const seen = await this.query(rows.map((r) => r.pid))
    this.checked = seen !== undefined
    if (seen) {
      const found = new Map<number, Leftover>()
      this.old = rows.filter((r) => {
        const root = seen.find((s) => same(r, s))
        const list = root ? [root] : seen.filter((s) => descends(r, s))
        for (const { pid, name, started } of list)
          found.set(pid, { pid, name: name ?? r.name, began: started })
        if (!list.length) this.forget(r.row)
        return list.length > 0
      })
      this.left = [...found.values()]
    }
    this.changed()
  }
  /** Checks the identity again right before ending anything. */
  async endLeft() {
    await this.inspect()
    if (!this.checked) throw Error('Frühere Prozesse ließen sich nicht prüfen. Nichts beendet.')
    // Elsewhere the whole group carries the id of the recorded process.
    for (const { pid } of win ? this.left : this.old)
      endTree(pid, () => {
        /* The following check reports what is still running. */
      })
    for (let i = 0; i < 5 && this.old.length; i++) {
      await new Promise((r) => setTimeout(r, 300))
      await this.inspect()
    }
    if (this.old.length)
      throw Error('Nicht alle früheren Prozesse wurden beendet. Im Task-Manager prüfen.')
  }
}
export const processes = new Processes()
