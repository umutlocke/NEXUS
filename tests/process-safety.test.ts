// Real process trees, made only of idle processes that these tests start themselves.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { spawn, type ChildProcess } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { family, Processes, setupProcesses } from '../core/processes'
import { finish, list, type Seen } from '../core/process-system'

const win = process.platform === 'win32'
const system = process.env.SystemRoot
const quick = { first: 300, again: 1000, settle: 300, recheck: 1000 }
let root: string, db: DatabaseSync, bystander: ChildProcess
let all: Processes[] = []
let made: number[] = []
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-prozesse-'))
  db = new DatabaseSync(join(root, 'test.sqlite'))
  setupProcesses(db)
  bystander = spawn(process.execPath, ['-e', idle], { stdio: 'ignore', windowsHide: true })
})
afterEach(async () => {
  process.env.SystemRoot = system
  // No stranger may ever be hit, whatever a test does.
  const untouched = alive(bystander.pid!)
  for (const p of all) p.detach()
  for (const pid of made) if (alive(pid)) process.kill(pid, 'SIGKILL')
  bystander.kill('SIGKILL')
  all = []
  made = []
  db.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  expect(untouched).toBe(true)
})
const idle = 'setInterval(()=>{},1000)'
function setup(...args: ConstructorParameters<typeof Processes>) {
  const p = new Processes(args[0], args[1], args[2] ?? quick)
  p.attach(db)
  all.push(p)
  return p
}
const rows = () => db.prepare('SELECT pid FROM processes').all()
/**
 * Program, tool and a process of that tool. The tools run in groups of their own, so ending the
 * group of the program does not reach them on macOS either.
 */
async function tree(p: Processes, use: { output?: string; tool?: string; program?: string } = {}) {
  const note = join(root, 'pid-' + made.length)
  const options = `{stdio:'${use.output ?? 'ignore'}',detached:true,windowsHide:true}`
  const start = (code: string) =>
    `const c=require('child_process').spawn(process.execPath,['-e',${JSON.stringify(code)}],${options});`
  const leaf = start(idle)
  const write = `require('fs').writeFileSync(process.env.NOTE,process.pid+' '+c.pid);`
  const program = start(leaf + write + (use.tool ?? idle)) + (use.program ?? idle)
  const child = p.spawn(process.execPath, ['-e', program], {
    env: { ...process.env, NOTE: note },
    windowsHide: true,
    detached: !win,
  })
  child.stdout!.resume()
  const closed = new Promise<void>((r) => child.once('close', () => r()))
  const read = () => (existsSync(note) ? readFileSync(note, 'utf8').split(' ').map(Number) : [])
  await vi.waitFor(() => expect(read()).toHaveLength(2), 10000)
  const [tool, last] = read()
  made.push(child.pid!, tool, last)
  return { child, closed, tool, leaf: last }
}
/** No taskkill.exe there, so the call fails like a refused one. */
function refused(call: () => void) {
  process.env.SystemRoot = root
  try {
    call()
  } finally {
    process.env.SystemRoot = system
  }
}
const ended = (...pids: number[]) => vi.waitFor(() => expect(pids.filter(alive)).toEqual([]), 15000)

it.each([
  ['', 'ignore'],
  [' und die Unterprozesse die Ausgabe offen halten', 'inherit'],
])(
  'beendet den ganzen Baum, auch wenn taskkill scheitert%s',
  async (_name, output) => {
    const p = setup()
    const { child, closed, tool, leaf } = await tree(p, { output })
    refused(() => p.halt([]))
    await closed
    await ended(child.pid!, tool, leaf)
    await vi.waitFor(() => expect(rows()).toEqual([]), 10000)
    expect(p.left).toEqual([])
    expect(() => p.release()).not.toThrow()
  },
  30000,
)
it('findet Unterprozesse, deren Zwischenprozess inzwischen beendet ist', async () => {
  const p = setup()
  const { child, tool, leaf } = await tree(p, { tool: 'setTimeout(()=>process.exit(),2500)' })
  await vi.waitFor(() => expect(rows()).toHaveLength(3), 10000)
  await ended(tool)
  p.terminate(child)
  await ended(child.pid!, leaf)
  await vi.waitFor(() => expect(rows()).toEqual([]), 10000)
}, 30000)
it('meldet, was ein beendetes Programm zurücklässt, und beendet es nur auf Wunsch', async () => {
  const p = setup()
  const { closed, tool, leaf } = await tree(p, { program: 'setTimeout(()=>process.exit(),1500)' })
  await closed
  await vi.waitFor(
    () =>
      expect(p.left.map((l) => [l.pid, l.kind])).toEqual(
        expect.arrayContaining([
          [tool, 'stray'],
          [leaf, 'stray'],
        ]),
      ),
    10000,
  )
  expect([tool, leaf].every(alive)).toBe(true)
  await p.endLeft()
  await ended(tool, leaf)
  expect(p.left).toEqual([])
  expect(rows()).toEqual([])
}, 30000)
it('nennt Prozesse, die sich nicht beenden lassen, und behält sie im Blick', async () => {
  let works = false
  const p = setup(undefined, async (targets) => (works ? finish(targets) : undefined))
  const { child, closed, tool, leaf } = await tree(p, { output: 'inherit' })
  refused(() => (win ? p.terminate(child) : p.halt([])))
  // The order must not wait forever for output of a process nobody can end.
  await closed
  await vi.waitFor(() => expect(p.left.map((l) => l.kind)).toContain('stuck'), 20000)
  expect(p.left.map((l) => l.pid)).toEqual(expect.arrayContaining([tool, leaf]))
  expect(rows().length).toBeGreaterThan(0)
  await expect(p.endLeft()).rejects.toThrow('PID ' + leaf)
  works = true
  await p.endLeft()
  await ended(tool, leaf)
  expect(p.left).toEqual([])
}, 60000)
it('holt das Beenden nach, sobald das System wieder Auskunft gibt', async () => {
  let answers = false
  const p = setup(async () => (answers ? list() : undefined))
  const { child, closed, tool, leaf } = await tree(p)
  refused(() => p.terminate(child))
  await closed
  await vi.waitFor(() => expect(p.checked).toBe(false), 20000)
  await vi.waitFor(() => expect(p.busy).toBe(false), 20000)
  // Without an answer nothing is ended on suspicion.
  if (win) expect([tool, leaf].every(alive)).toBe(true)
  answers = true
  await p.inspect()
  if (win) await ended(tool, leaf)
  await vi.waitFor(() => expect(rows()).toEqual([]), 10000)
  expect(p.checked).toBe(true)
}, 60000)
it.each(['der Prozess', 'seine Startzeit'])(
  'glaubt keiner Liste, in der %s fehlt',
  async (gap) => {
    let complete = true
    let hidden = 0
    const p = setup(async () => {
      const all = await list()
      if (complete) return all
      return gap === 'der Prozess'
        ? all?.filter((s) => s.pid !== hidden)
        : all?.map((s) => (s.pid === hidden ? { ...s, started: 0 } : s))
    })
    const { closed, tool, leaf } = await tree(p, { program: 'setTimeout(()=>process.exit(),2500)' })
    hidden = leaf
    await closed
    await vi.waitFor(() => expect(p.left.map((l) => l.pid)).toContain(leaf), 10000)
    complete = false
    await p.inspect()
    // Neither forgotten nor reported as ended.
    expect(p.checked).toBe(false)
    expect(p.left.map((l) => l.pid)).toContain(leaf)
    expect(rows()).toContainEqual({ pid: leaf })
    await expect(p.endLeft()).rejects.toThrow('Nichts beendet')
    expect(alive(leaf)).toBe(true)
    complete = true
    await p.endLeft()
    await ended(tool, leaf)
    expect(rows()).toEqual([])
  },
  30000,
)
it('findet nach einem Absturz auch Unterprozesse mit beendetem Zwischenprozess', async () => {
  const before = setup()
  const { child, tool, leaf } = await tree(before, { tool: 'setTimeout(()=>process.exit(),2500)' })
  await vi.waitFor(() => expect(rows()).toHaveLength(3), 10000)
  await ended(tool)
  // Like a crash: the program is gone, and nobody was left to clean up the records.
  const crashed = db.prepare('SELECT pid,name,began,until,alive FROM processes').all()
  before.detach()
  await ended(child.pid!)
  db.exec('DELETE FROM processes')
  for (const r of crashed)
    db.prepare('INSERT INTO processes(pid,name,began,until,alive) VALUES(?,?,?,?,?)').run(
      ...(Object.values(r) as number[]),
    )
  const p = setup()
  await p.inspect()
  expect(p.left).toMatchObject([{ pid: leaf, kind: 'earlier' }])
  expect(alive(leaf)).toBe(true)
  await p.endLeft()
  await ended(leaf)
  expect(rows()).toEqual([])
}, 30000)
it('beendet beim Notstopp unter paralleler Last alle Bäume und sonst nichts', async () => {
  const p = setup()
  const trees = []
  for (let i = 0; i < 8; i++) trees.push(await tree(p, { output: i % 2 ? 'inherit' : 'ignore' }))
  // Half of the calls are refused, as if the system were overloaded.
  trees.slice(0, 4).forEach((t) => refused(() => p.terminate(t.child)))
  p.halt([])
  await Promise.all(trees.map((t) => t.closed))
  await ended(...trees.flatMap((t) => [t.child.pid!, t.tool, t.leaf]))
  await vi.waitFor(() => expect(rows()).toEqual([]), 15000)
  expect(p.left).toEqual([])
  expect(() => p.release()).not.toThrow()
}, 60000)
it('beendet niemanden, der die Prozess-ID inzwischen übernommen hat', async () => {
  const own = spawn(process.execPath, ['-e', idle], { stdio: 'ignore', windowsHide: true })
  made.push(own.pid!)
  const now = (await list())!.find((s) => s.pid === own.pid)!
  if (win) {
    await finish([{ ...now, started: now.started - 5000 }])
    expect(alive(own.pid!)).toBe(true)
  }
  await finish([now])
  await vi.waitFor(() => expect(own.exitCode ?? own.signalCode).not.toBeNull(), 5000)
}, 30000)
it.runIf(win)(
  'kennt dieselben Prozesse auch ohne den Windows-Dienst für Abfragen',
  async () => {
    const p = setup()
    const { child, tool, leaf } = await tree(p)
    const pids = [child.pid!, tool, leaf]
    const pick = (seen?: Seen[]) => pids.map((pid) => seen?.find((s) => s.pid === pid))
    const [service, direct] = [pick(await list()), pick(await list(true))]
    expect(service).toMatchObject([{ name: 'node' }, { parent: child.pid }, { parent: tool }])
    expect(direct).toEqual(service)
  },
  30000,
)
it('ordnet nur nachweislich eigene Prozesse zu', () => {
  const row = { pid: 7, name: 'codex', began: 100000, until: 100100, alive: 160000 }
  const at = (pid: number, parent: number, started: number, name = 'tool'): Seen => ({
    pid,
    parent,
    started,
    name,
  })
  const pids = (seen: Seen[], rows = [row]) => family(rows, seen).map((s) => s.pid)
  const own = at(7, 1, 100050, 'codex')
  expect(pids([at(9, 8, 130000), at(8, 7, 120000), own])).toEqual([7, 8, 9])
  // The program has ended. Its children stay known, up to the last sign of life.
  expect(pids([at(8, 7, 120000), at(10, 7, 170000)])).toEqual([8])
  // A stranger whose own parent once had the id is older than its supposed parent.
  expect(pids([own, at(8, 7, 120000), at(9, 8, 90000)])).toEqual([7, 8])
  // The id went to another program, and that one has children of its own.
  expect(pids([at(7, 1, 300000, 'codex'), at(8, 7, 300100)])).toEqual([])
  // Without any trace of the process in between, nothing is assumed.
  expect(pids([own, at(9, 8, 130000)])).toEqual([7])
  const kin = { pid: 8, name: 'sh', began: 120000, until: 120000, alive: 140000 }
  expect(pids([own, at(9, 8, 130000)], [row, kin])).toEqual([7, 9])
})
