import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { Git } from '../core/git'
import { Harness } from '../core/harness'
import { descends, Processes, processes, same } from '../core/processes'
import { command, Providers } from '../core/providers'

let root: string, path: string, history: History, db: DatabaseSync
let own: ChildProcess[] = []
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-processes-'))
  path = join(root, 'nexus.sqlite')
  history = new History(path)
  db = new DatabaseSync(path)
})
afterEach(() => {
  for (const child of own) child.kill('SIGKILL')
  own = []
  processes.release()
  processes.detach()
  db.close()
  history.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})
const idle = 'setInterval(()=>{},1000)'
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const detached = process.platform !== 'win32'
/** A process NEXUS does not know. */
function foreign() {
  const child = spawn(process.execPath, ['-e', idle], { stdio: 'ignore', detached })
  own.push(child)
  return child
}
const rows = () => db.prepare('SELECT pid,name FROM processes').all()

it('beendet beim Notstopp verwaltete Prozesse samt Kindern und sonst keine', async () => {
  history.watch(processes)
  const other = foreign()
  let grandchild = 0
  const code = `const c=require('child_process').spawn(process.execPath,['-e','${idle}'],{stdio:'ignore'});console.log(c.pid);${idle}`
  const run = command(process.execPath, ['-e', code], root, '', undefined, 60000, (text) => {
    grandchild = Number(text)
  })
  const ended = expect(run).resolves.toMatchObject({ out: expect.any(String) })
  await vi.waitFor(() => expect(grandchild).toBeGreaterThan(0), 10000)
  expect(rows()).toMatchObject([{ name: 'node' }])
  processes.halt([{ kind: 'Auftrag', title: 'Test' }])
  await ended
  await vi.waitFor(() => expect(alive(grandchild)).toBe(false), 5000)
  expect(processes.running).toBe(0)
  // The record stays until NEXUS has checked that nothing is left.
  await vi.waitFor(() => expect(rows()).toEqual([]), 10000)
  expect(alive(other.pid!)).toBe(true)
  await expect(command(process.execPath, ['--version'], root)).rejects.toThrow('Notstopp aktiv')
  await expect(
    new Providers(root).invoke('ollama', 'x', new AbortController().signal, () => {}, 'mini'),
  ).rejects.toThrow('Notstopp aktiv')
}, 30000)
it('bleibt nach einem Neustart gesperrt, bis der Notstopp aufgehoben wird', () => {
  history.watch(processes)
  processes.halt([{ kind: 'Chat', title: 'Plan' }])
  const next = new Processes()
  next.attach(db)
  expect(next.items).toEqual([{ kind: 'Chat', title: 'Plan' }])
  expect(() => next.guard()).toThrow('Notstopp aktiv')
  next.release()
  const last = new Processes()
  last.attach(db)
  expect(() => last.guard()).not.toThrow()
})
it('stoppt auch, wenn die Sperre nicht gespeichert werden kann', () => {
  const p = new Processes()
  p.attach(db)
  db.exec("CREATE TRIGGER halt BEFORE INSERT ON emergency BEGIN SELECT RAISE(ABORT,'voll'); END")
  p.halt([])
  expect(p.stored).toBe(false)
  expect(() => p.guard()).toThrow('Notstopp aktiv')
})
it('erkennt übrig gebliebene Prozesse und lässt wiederverwendete Kennungen in Ruhe', async () => {
  const began = Date.now()
  const mine = foreign()
  const reused = foreign()
  const add = db.prepare('INSERT INTO processes(pid,name,began,until,alive) VALUES(?,?,?,?,?)')
  add.run(mine.pid!, 'node', began, Date.now(), Date.now())
  // The same number, but recorded an hour earlier.
  add.run(reused.pid!, 'node', began - 3600000, began - 3600000, began - 3500000)
  const next = new Processes()
  next.attach(db)
  await next.inspect()
  // Without an answer the list is empty for another reason.
  expect(next.checked).toBe(true)
  expect(next.left.map((p) => p.pid)).toEqual([mine.pid])
  expect(rows()).toHaveLength(1)
  await next.endLeft()
  expect(next.left).toEqual([])
  expect(rows()).toEqual([])
  await vi.waitFor(() => expect(mine.exitCode ?? mine.signalCode).not.toBeNull(), 5000)
  expect(alive(reused.pid!)).toBe(true)
}, 30000)
it('beendet nichts, wenn das System keine Auskunft gibt', async () => {
  const child = foreign()
  db.prepare('INSERT INTO processes(pid,name,began,until,alive) VALUES(?,?,?,?,?)').run(
    child.pid!,
    'node',
    Date.now(),
    Date.now(),
    Date.now(),
  )
  const next = new Processes(async () => undefined)
  next.attach(db)
  await expect(next.endLeft()).rejects.toThrow('Nichts beendet')
  expect(next.checked).toBe(false)
  expect(rows()).toHaveLength(1)
  expect(alive(child.pid!)).toBe(true)
})
it('findet Nachkommen, deren Elternprozess nicht mehr läuft', async () => {
  // Start early in a second, so that the child starts in the same one. `ps` shows only seconds.
  await new Promise((r) => setTimeout(r, 1050 - (Date.now() % 1000)))
  const began = Date.now()
  const code = `const c=require('child_process').spawn(process.execPath,['-e','${idle}'],{stdio:'ignore',detached:${!detached}});console.log(c.pid);${idle}`
  const parent = spawn(process.execPath, ['-e', code], { detached })
  own.push(parent)
  const child = await new Promise<number>((r) => parent.stdout.once('data', (d) => r(Number(d))))
  try {
    db.prepare('INSERT INTO processes(pid,name,began,until,alive) VALUES(?,?,?,?,?)').run(
      parent.pid!,
      'node',
      began,
      Date.now(),
      Date.now() + 1000,
    )
    parent.kill('SIGKILL')
    await vi.waitFor(() => expect(alive(parent.pid!)).toBe(false), 5000)
    expect(alive(child)).toBe(true)
    const next = new Processes()
    next.attach(db)
    await next.inspect()
    expect(next.checked).toBe(true)
    expect(next.left).toMatchObject([{ pid: child, name: 'node' }])
    await next.endLeft()
    expect(alive(child)).toBe(false)
  } finally {
    if (alive(child)) process.kill(child, 'SIGKILL')
  }
}, 30000)
it('vergleicht Startzeit, Namen und Herkunft', () => {
  const row = { row: 1, pid: 7, name: 'codex', began: 100000, until: 100500, alive: 160000 }
  const seen = { pid: 7, parent: 1, started: 100200, name: 'Codex' }
  expect(same(row, seen)).toBe(true)
  expect(same(row, { ...seen, name: 'notepad' })).toBe(false)
  expect(same(row, { ...seen, started: 110000 })).toBe(false)
  expect(same(row, { ...seen, pid: 8 })).toBe(false)
  const child = { pid: 9, parent: 7, started: 150000, name: 'rg' }
  expect(descends(row, child)).toBe(true)
  // After the last sign of life, the id may belong to someone else.
  expect(descends(row, { ...child, started: 160001 })).toBe(false)
  expect(descends(row, { ...child, started: 99999 }, 0)).toBe(false)
  expect(descends(row, { ...child, parent: 8 })).toBe(false)
})
it('berücksichtigt, dass ps nur ganze Sekunden nennt', () => {
  const row = { row: 1, pid: 7, name: 'codex', began: 100400, until: 100500, alive: 160000 }
  const child = { pid: 9, parent: 1, group: 7, started: 100000 }
  expect(descends(row, child, 2000)).toBe(true)
  // Windows reports milliseconds and keeps the exact limit.
  expect(descends(row, child, 0)).toBe(false)
  expect(descends(row, { ...child, started: 98000 }, 2000)).toBe(false)
  expect(descends(row, { ...child, started: 161000 }, 2000)).toBe(false)
  expect(descends(row, { ...child, group: 8 }, 2000)).toBe(false)
  // The process itself is not its own descendant.
  expect(descends(row, { ...child, pid: 7 }, 2000)).toBe(false)
})
it('kennzeichnet einen gestoppten Auftrag und startet keine Prüfung', async () => {
  const wait = vi.fn(
    (_p: unknown, _t: unknown, signal: AbortSignal) =>
      new Promise<string>((_, reject) =>
        signal.addEventListener('abort', () => reject(Error('Ende')), { once: true }),
      ),
  )
  const harness = new Harness(
    history,
    wait,
    () => {},
    () => true,
  )
  const id = harness.start({ author: 'codex', mode: 'review', prompt: 'Auftrag' }, () => true)
  harness.stop('halt')
  await vi.waitFor(() => expect(harness.active).toBeNull())
  expect(history.runs().find((r) => r.id === id)).toMatchObject({
    state: 'stopped',
    error: 'Durch Notstopp beendet.',
  })
  expect(wait).toHaveBeenCalledTimes(1)
})
it('übernimmt nach einem Notstopp während des Abrufens keinen neuen Stand', async () => {
  const git = (dir: string, ...args: string[]) =>
    execFileSync(
      'git',
      ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim()
  const remote = join(root, 'quelle')
  const local = join(root, 'kopie')
  git(root, 'init', '-b', 'main', remote)
  git(remote, 'commit', '--allow-empty', '-m', 'Eins')
  git(root, 'clone', remote, local)
  writeFileSync(join(remote, 'neu.txt'), 'neu')
  git(remote, 'add', '.')
  git(remote, 'commit', '-m', 'Zwei')
  const project = history.projects.add(local)[0]
  const head = git(local, 'rev-parse', 'HEAD')
  const start = processes.spawn.bind(processes)
  const spy = vi.spyOn(processes, 'spawn').mockImplementation((...args) => {
    const child = start(...args)
    processes.halt([])
    return child
  })
  try {
    await expect(new Git(history.projects).pull(project.id)).rejects.toThrow('Notstopp')
  } finally {
    spy.mockRestore()
  }
  expect(git(local, 'rev-parse', 'HEAD')).toBe(head)
}, 30000)
