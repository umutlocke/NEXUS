// Shared helpers for the QA performance measurements.
// Every value comes from the running app or the operating system. Nothing is estimated.
import { _electron } from 'playwright'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
export const mib = (bytes) => +(bytes / 1048576).toFixed(1)
export const round = (value, digits = 2) => {
  const p = 10 ** digits
  return Math.round(value * p) / p
}
export const median = (list) => {
  if (!list.length) return 0
  const s = list.toSorted((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}
export const stats = (list, digits = 2) => {
  if (!list.length) return { min: 0, median: 0, mean: 0, max: 0 }
  return {
    min: round(Math.min(...list), digits),
    median: round(median(list), digits),
    mean: round(list.reduce((a, b) => a + b, 0) / list.length, digits),
    max: round(Math.max(...list), digits),
  }
}

export function temporary(name) {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-qa-' + name + '-'))
  return {
    dir,
    remove: () =>
      rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }),
  }
}

/** Asks the page until the answer is true. `waitForFunction` does not wait for promises. */
export async function until(page, check, label, ms = 60000, interval = 25) {
  const limit = performance.now() + ms
  for (;;) {
    if (await page.evaluate(check)) return
    if (performance.now() > limit) throw Error('Zeitlimit: ' + label)
    await wait(interval)
  }
}

/**
 * Starts Electron with an isolated profile. With host=true the offline entry
 * `tests/qa/host.cjs` replaces all model providers. No CLI or model is called.
 */
export async function launch({
  appDir = repoRoot,
  host = false,
  profile,
  extraArgs = [],
  env = {},
  timeout = 60000,
}) {
  const entry =
    typeof host === 'string' ? host : host ? join(repoRoot, 'tests/qa/host.cjs') : appDir
  const args = [
    entry,
    '--user-data-dir=' + profile,
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    ...extraArgs,
  ]
  const tLaunch = performance.now()
  const app = await _electron.launch({
    args,
    cwd: repoRoot,
    timeout,
    env: { ...process.env, ...env },
  })
  const launchMs = performance.now() - tLaunch
  const tWindow = performance.now()
  const pid = await app.evaluate(() => process.pid)
  const page = await app.firstWindow({ timeout: 30000 })
  const firstWindowMs = performance.now() - tWindow
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  return {
    app,
    page,
    errors,
    pid,
    timings: { launchMs: round(launchMs), firstWindowMs: round(firstWindowMs) },
  }
}

export async function waitReady(page) {
  await page.locator('.composer textarea').waitFor({ state: 'attached', timeout: 30000 })
  await page.getByRole('button', { name: 'Leitstand', exact: true }).first().waitFor({
    timeout: 30000,
  })
}

export async function waitProviders(page, ms = 25000) {
  await until(
    page,
    () =>
      window.nexus
        .snapshot()
        .then((s) => !Object.values(s.providers).some((p) => p.label.startsWith('Wird'))),
    'Anbieterprüfung',
    ms,
  )
}

/** Waits until no job is running or waiting. */
export async function waitIdle(page, ms = 60000) {
  await until(
    page,
    () =>
      window.nexus
        .snapshot()
        .then(
          (s) =>
            !s.active && !s.queue.jobs.some((j) => j.state === 'wartet' || j.state === 'läuft'),
        ),
    'Aufträge enden',
    ms,
  )
}

// ---------------------------------------------------------------------------
// Process tree sampling through /proc (Linux). Other platforms fall back to
// Electron's app.getAppMetrics() in sampleWindow below.
// ---------------------------------------------------------------------------

const ROLE = (cmd) => {
  if (cmd.includes('--type=renderer')) return 'renderer'
  if (cmd.includes('--type=gpu-process')) return 'gpu'
  if (cmd.includes('--type=utility')) return 'utility'
  if (cmd.includes('--type=zygote')) return 'zygote'
  return 'main'
}

function readProcTable() {
  const table = new Map()
  for (const name of readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue
    const pid = Number(name)
    try {
      const raw = readFileSync('/proc/' + pid + '/stat', 'utf8')
      const close = raw.lastIndexOf(')')
      const open = raw.indexOf('(')
      const comm = raw.slice(open + 1, close)
      const rest = raw.slice(close + 2).trim().split(/\s+/)
      const cmd = readFileSync('/proc/' + pid + '/cmdline', 'utf8')
        .replace(/\0/g, ' ')
        .trim()
      table.set(pid, {
        pid,
        ppid: Number(rest[1]),
        comm,
        cmd,
        ticks: Number(rest[11]) + Number(rest[12]),
      })
    } catch {
      /* Process ended while reading. */
    }
  }
  return table
}

function readMem(pid) {
  try {
    const status = readFileSync('/proc/' + pid + '/status', 'utf8')
    const value = (name) => {
      const m = status.match(new RegExp('^' + name + ':\\s+(\\d+)', 'm'))
      return m ? Number(m[1]) : 0
    }
    let pss = 0
    try {
      const rollup = readFileSync('/proc/' + pid + '/smaps_rollup', 'utf8')
      const m = rollup.match(/^Pss:\s+(\d+)/m)
      if (m) pss = Number(m[1])
    } catch {
      /* PSS needs the same owner. Our own processes always provide it. */
    }
    let fds = 0
    try {
      fds = readdirSync('/proc/' + pid + '/fd').length
    } catch {
      /* ignore */
    }
    return {
      rssKb: value('VmRSS'),
      hwmKb: value('VmHWM'),
      pssKb: pss,
      threads: value('Threads'),
      fds,
    }
  } catch {
    return null
  }
}

export function snapshotTree(rootPid) {
  const table = readProcTable()
  const children = new Map()
  for (const row of table.values()) {
    if (!children.has(row.ppid)) children.set(row.ppid, [])
    children.get(row.ppid).push(row.pid)
  }
  const pids = []
  const queue = [rootPid]
  while (queue.length) {
    const pid = queue.shift()
    if (!table.has(pid) || pids.includes(pid)) continue
    pids.push(pid)
    queue.push(...(children.get(pid) ?? []))
  }
  const roles = {}
  const per = {}
  let rssKb = 0,
    pssKb = 0,
    hwmKb = 0,
    threads = 0,
    fds = 0,
    ticks = 0
  for (const pid of pids) {
    const proc = table.get(pid)
    const mem = readMem(pid)
    if (!mem) continue
    const role = pid === rootPid ? 'main' : ROLE(proc.cmd || proc.comm)
    const row = {
      pid,
      role,
      comm: proc.comm,
      ticks: proc.ticks,
      ...mem,
    }
    per[pid] = row
    const r = (roles[role] ??= { rssKb: 0, pssKb: 0, threads: 0, fds: 0, pids: 0 })
    r.rssKb += row.rssKb
    r.pssKb += row.pssKb
    r.threads += row.threads
    r.fds += row.fds
    r.pids++
    rssKb += row.rssKb
    pssKb += row.pssKb
    hwmKb += row.hwmKb
    threads += row.threads
    fds += row.fds
    ticks += row.ticks
  }
  return { pids, per, roles, rssKb, pssKb, hwmKb, threads, fds, ticks }
}

export class TreeSampler {
  constructor(rootPid) {
    this.rootPid = rootPid
    this.prev = new Map()
    this.previousTicks = 0
    this.previousTime = 0n
    this.previousRoles = {}
    this.baseline = null
  }
  prime() {
    const snap = snapshotTree(this.rootPid)
    this.previousTime = process.hrtime.bigint()
    this.previousTicks = snap.ticks
    this.previousRoles = Object.fromEntries(
      Object.entries(snap.roles).map(([k, v]) => [k, 0]),
    )
    this.prev = new Map(Object.values(snap.per).map((p) => [p.pid, p.ticks]))
    this.baseline = {
      rssMiB: mib(snap.rssKb * 1024),
      pssMiB: mib(snap.pssKb * 1024),
      threads: snap.threads,
      fds: snap.fds,
      pids: snap.pids.length,
      processes: Object.values(snap.per).map((p) => ({
        pid: p.pid,
        role: p.role,
        comm: p.comm,
        rssMiB: mib(p.rssKb * 1024),
        pssMiB: mib(p.pssKb * 1024),
      })),
    }
    return this.baseline
  }
  sample() {
    const snap = snapshotTree(this.rootPid)
    const now = process.hrtime.bigint()
    const elapsed = Number(now - this.previousTime) / 1e9
    let deltaTicks = 0
    const roleTicks = {}
    for (const row of Object.values(snap.per)) {
      const before = this.prev.get(row.pid)
      // A newly started process counts from its first seen value, not from boot.
      const delta = before === undefined ? 0 : row.ticks - before
      deltaTicks += delta
      const role = row.role
      roleTicks[role] = (roleTicks[role] ?? 0) + delta
    }
    this.prev = new Map(Object.values(snap.per).map((p) => [p.pid, p.ticks]))
    this.previousTime = now
    const elapsedMs = elapsed * 1000
    const cpuPercent = elapsed > 0 ? (deltaTicks / 100 / elapsed) * 100 : 0
    const byRole = {}
    for (const [role, r] of Object.entries(snap.roles)) {
      byRole[role] = {
        rssMiB: mib(r.rssKb * 1024),
        pssMiB: mib(r.pssKb * 1024),
        cpuPercent: elapsed > 0 ? round(((roleTicks[role] ?? 0) / 100 / elapsed) * 100, 2) : 0,
        pids: r.pids,
        threads: r.threads,
        fds: r.fds,
      }
    }
    return {
      atMs: Number(process.hrtime.bigint() / 1000000n),
      elapsedMs: round(elapsedMs, 1),
      cpuPercent: round(cpuPercent, 2),
      rssMiB: mib(snap.rssKb * 1024),
      pssMiB: mib(snap.pssKb * 1024),
      threads: snap.threads,
      fds: snap.fds,
      pids: snap.pids.length,
      byRole,
    }
  }
}

/** Samples the process tree at a fixed interval for `ms`, optionally beside work. */
export async function sampleWindow(rootPid, ms, { interval = 1000, during } = {}) {
  const sampler = new TreeSampler(rootPid)
  const baseline = sampler.prime()
  let rows = []
  const loop = (async () => {
    const end = performance.now() + ms
    while (performance.now() < end) {
      await wait(Math.max(1, Math.min(interval, end - performance.now())))
      rows.push(sampler.sample())
    }
    return rows
  })()
  if (during) await Promise.all([loop, Promise.resolve().then(during)])
  else rows = await loop
  return { baseline, rows, summary: summarize(rows) }
}

/** Samples the tree from the first tick until `during` settles. */
export async function sampleAround(rootPid, during, { interval = 150 } = {}) {
  const sampler = new TreeSampler(rootPid)
  const baseline = sampler.prime()
  const rows = []
  const timer = setInterval(() => rows.push(sampler.sample()), interval)
  try {
    const result = await during()
    await wait(interval)
    rows.push(sampler.sample())
    return { baseline, rows, summary: summarize(rows), result }
  } finally {
    clearInterval(timer)
  }
}

export function summarize(rows) {
  const pick = (key) => stats(rows.map((r) => r[key]))
  const roles = {}
  for (const role of ['main', 'renderer', 'gpu', 'utility', 'other']) {
    const list = rows.map((r) => r.byRole[role]).filter(Boolean)
    if (list.length)
      roles[role] = {
        cpuPercent: stats(list.map((x) => x.cpuPercent)),
        rssMiB: stats(list.map((x) => x.rssMiB)),
        pssMiB: stats(list.map((x) => x.pssMiB)),
      }
  }
  return {
    samples: rows.length,
    durationMs: rows.reduce((a, r) => a + r.elapsedMs, 0),
    cpuPercent: pick('cpuPercent'),
    rssMiB: pick('rssMiB'),
    pssMiB: pick('pssMiB'),
    threads: pick('threads'),
    fds: pick('fds'),
    pids: pick('pids'),
    roles,
  }
}

/** Electron's own per-process view, cross-platform fallback. */
export async function appMetrics(app) {
  const rows = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({
      pid: m.pid,
      type: m.type,
      cpuPercent: m.cpu?.percentCPUUsage ?? 0,
      workingSetMiB: (m.memory?.workingSetSize ?? 0) / 1024,
      peakWorkingSetMiB: (m.memory?.peakWorkingSetSize ?? 0) / 1024,
    })),
  )
  return rows.map((r) => ({
    pid: r.pid,
    type: r.type,
    cpuPercent: round(r.cpuPercent, 2),
    workingSetMiB: round(r.workingSetMiB, 1),
    peakWorkingSetMiB: round(r.peakWorkingSetMiB, 1),
  }))
}

export async function pageMetrics(page, cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const value = (name) => metrics.find((m) => m.name === name)?.value ?? 0
  return {
    jsHeapMiB: mib(value('JSHeapUsedSize')),
    jsHeapTotalMiB: mib(value('JSHeapTotalSize')),
    nodes: value('Nodes'),
    listeners: value('JSEventListeners'),
    documents: value('Documents'),
    frames: value('Frames'),
  }
}

export async function frameRate(page, ms = 1500) {
  return page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        let frames = 0
        let done = false
        const start = performance.now()
        const finish = () => {
          if (done) return
          done = true
          clearTimeout(timeout)
          resolve({
            frames,
            fps: Math.round(((frames * 1000) / Math.max(1, performance.now() - start)) * 10) / 10,
            stopped: frames === 0,
          })
        }
        // A minimized window does not deliver requestAnimationFrame at all.
        const timeout = setTimeout(finish, ms + 800)
        const tick = () => {
          frames++
          if (performance.now() - start >= ms) finish()
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }),
    ms,
  )
}

// Raw sample rows stay out of the committed result. The summary keeps min, median, mean and max.
// Scalar fields named `rows` (for example a search hit count) stay intact.
function compact(value) {
  if (Array.isArray(value)) return value.map(compact)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key, item]) => {
          if (key === 'snapshotKeys') return false
          if (key === 'rows' && Array.isArray(item)) return false
          return true
        })
        .map(([key, item]) => [key, compact(item)]),
    )
  return value
}

export function writeResult(envName, value) {
  const path = process.env[envName]
  if (!path) return
  const { writeFileSync, mkdirSync } = process.getBuiltinModule('node:fs')
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(compact(value)) + '\n')
  console.log('Geschrieben: ' + path)
}
