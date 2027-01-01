// Measures the queue in the real app with one, two and four simultaneous jobs.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { cpSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { plan } from '../../dist/shared/plan.js'
import { mention } from '../../dist/shared/routing.js'
import { History } from '../../dist/core/history.js'
import { median, mib, scaled, seed, temporary } from './data.mjs'
import { alive, ended, idle, launch, started, until } from './window.mjs'

const factor = Number(process.env.NEXUS_STRESS_FACTORS ?? 1)
const rounds = Number(process.env.NEXUS_STRESS_ROUNDS ?? 10)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const temp = temporary('queue')
const file = join(temp.dir, 'nexus.sqlite')
const ready = process.env.NEXUS_STRESS_PROFILES
if (ready) cpSync(join(ready, String(factor)), temp.dir, { recursive: true })
else await seed(temp.dir, scaled(factor))
function read(work) {
  const h = new History(file)
  try {
    return work(h)
  } finally {
    h.close()
  }
}
const rooms = read((h) => h.bus.rooms().filter((r) => r.title !== 'Langer Chat'))
/** New cards with one step each, together with the plan the board would send. */
const cards = (count) =>
  read((h) => {
    const team = h.team.list()
    return Array.from({ length: count }, (_, i) => {
      const task = h.tasks.save({
        form: { title: 'Langsam ' + i, criteria: 'Prüfbar', owner: team.agents[i].id },
      })
      const steps = JSON.stringify(plan(task, team, () => true))
      return { type: 'start', id: task.id, version: task.version, plan: steps }
    })
  })
const letter = (i, body) => {
  const room = rooms[i % rooms.length]
  return {
    room: room.id,
    id: randomUUID(),
    targets: [room.members[0].id],
    priority: 'normal',
    body: mention(room.members[0].name) + ' ' + body + ' ' + i,
  }
}
async function open() {
  const window = await launch(temp.dir)
  const { app, page } = window
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
  })
  await until(
    page,
    () => window.nexus.snapshot().then((s) => s.providers.codex.ready),
    'Verbindung',
  )
  const call = (name, input) =>
    page.evaluate(([name, input]) => window.nexus[name](input), [name, input])
  const states = async () => {
    const list = (await call('snapshot')).queue.jobs.map((j) => j.state)
    return Object.fromEntries(
      [...new Set(list)].map((s) => [s, list.filter((x) => x === s).length]),
    )
  }
  const parallel = async (parallel) => {
    const { settings } = (await call('snapshot')).queue
    await call('queueAction', { type: 'settings', ...settings, parallel })
  }
  return { ...window, call, states, parallel }
}
/** Simultaneous calls in the main process, counted by the offline host. */
const load = (app, reset) =>
  app.evaluate((_e, reset) => {
    const seen = { ...globalThis.load }
    if (reset) Object.assign(globalThis.load, { most: 0, calls: 0 })
    return seen
  }, reset)
async function heaps(app, cdp) {
  await wait(1500)
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const value = (name) => metrics.find((m) => m.name === name).value
  const main = await app.evaluate(() => {
    process.getBuiltinModule('v8').setFlagsFromString('--expose-gc')
    process.getBuiltinModule('vm').runInNewContext('gc')()
    return process.memoryUsage().heapUsed
  })
  return {
    hauptHeapMiB: mib(main),
    fensterHeapMiB: mib(value('JSHeapUsedSize')),
    domKnoten: value('Nodes'),
  }
}
/** 24 chats in 20 rooms, 16 cards and 8 direct jobs. One call takes about 300 ms. */
async function batch(window, tasks) {
  const { app, page } = window
  await load(app, true)
  await app.evaluate(() => {
    const state = (globalThis.probe = { gaps: [], last: performance.now() })
    state.timer = setInterval(() => {
      const now = performance.now()
      state.gaps.push(now - state.last)
      state.last = now
    }, 5)
  })
  const letters = Array.from({ length: 24 }, (_, i) => letter(i, 'Langsam'))
  const seen = await page.evaluate(
    async ([letters, tasks]) => {
      const blocked = []
      const watch = new PerformanceObserver((list) =>
        blocked.push(...list.getEntries().map((e) => e.duration)),
      )
      watch.observe({ entryTypes: ['longtask'] })
      const failed = []
      const note = (e) => failed.push(String(e))
      const start = performance.now()
      const added = []
      for (let i = 0; i < 24; i++) {
        const at = performance.now()
        await window.nexus.post(letters[i]).catch(note)
        // The answer to a card only arrives when it is finished.
        if (tasks[i]) window.nexus.runTask(tasks[i]).catch(note)
        if (i < 8)
          await window.nexus
            .start({ prompt: 'Langsam ' + i, author: 'codex', mode: 'direct' })
            .catch(note)
        added.push(performance.now() - at)
      }
      const reads = []
      for (;;) {
        const at = performance.now()
        const { queue } = await window.nexus.snapshot()
        reads.push(performance.now() - at)
        if (!queue.jobs.some((j) => j.state === 'wartet' || j.state === 'läuft')) break
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      watch.disconnect()
      return { ms: performance.now() - start, added, reads, blocked, failed }
    },
    [letters, tasks],
  )
  const gaps = await app.evaluate(() => {
    clearInterval(globalThis.probe.timer)
    return globalThis.probe.gaps
  })
  assert.deepEqual(seen.failed, [])
  const { most, calls } = await load(app, false)
  assert.equal(calls, 48, 'Jeder Auftrag ruft genau einmal auf')
  return {
    dauerMs: Math.round(seen.ms),
    gleichzeitig: most,
    einreihenMedian: +median(seen.added).toFixed(1),
    snapshotMedian: +median(seen.reads).toFixed(1),
    snapshotLaengste: Math.round(Math.max(...seen.reads)),
    hauptLaengste: Math.round(Math.max(...gaps)),
    fensterBlockiertMs: Math.round(seen.blocked.reduce((a, b) => a + b, 0)),
    fensterLaengste: Math.round(Math.max(0, ...seen.blocked)),
  }
}
/** Everything finished once, and no room or direct job overlapped itself. */
function check(expected) {
  read((h) => {
    const rows = h.db
      .prepare(
        `SELECT j.*,l.room FROM jobs j LEFT JOIN letters l ON j.kind='Chat' AND l.id=j.item ORDER BY started`,
      )
      .all()
    assert.equal(rows.length, expected)
    const last = new Map()
    for (const row of rows) {
      assert.deepEqual([row.state, row.attempts, row.calls], ['fertig', 1, 1])
      const lane = row.kind === 'Aufgabe' ? row.item : (row.room ?? row.kind)
      assert.ok((last.get(lane) ?? 0) <= row.started, 'Überschneidung in ' + lane)
      last.set(lane, row.ended)
    }
    const answers = h.db
      .prepare(
        `SELECT count(*) n FROM jobs j JOIN deliveries d ON d.message=j.item AND d.state='done'
         JOIN letters a ON a.reply=j.item WHERE j.kind='Chat'`,
      )
      .get()
    assert.equal(answers.n, rows.filter((r) => r.kind === 'Chat').length, 'Antworten fehlen')
  })
}

const report = { parallel: [], cycles: [] }
let total = 0
try {
  const prepared = Array.from({ length: 3 + rounds }, () => cards(16))
  let window = await open()
  try {
    const { app, page, parallel } = window
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    await page.getByRole('button', { name: 'Leitstand', exact: true }).click()
    await page.locator('.queuePanel summary').click()
    for (const count of [1, 2, 4]) {
      await parallel(count)
      const row = await batch(window, prepared.shift())
      total += 48
      assert.equal(row.gleichzeitig, count)
      report.parallel.push({ plaetze: count, ...row })
      console.log(JSON.stringify(report.parallel.at(-1)))
    }
    for (let i = 0; i <= rounds; i++) {
      if (i % 5 === 0) report.cycles.push({ runde: i, ...(await heaps(app, cdp)) })
      if (i === rounds) break
      await batch(window, prepared.shift())
      total += 48
    }
    assert.deepEqual(window.errors, [])
    await app.close()
    check(total)

    // A full queue refuses the next job without storing its message.
    window = await open()
    const again = window
    for (let i = 0; i < 4; i++) await again.call('post', letter(i, 'Hängt'))
    for (let i = 0; i < 50; i++) await again.call('post', letter(i + 4, 'Langsam'))
    assert.deepEqual(await again.states(), { läuft: 4, wartet: 50 })
    const refused = letter(5, 'Zu viel')
    await assert.rejects(again.call('post', refused), /voll/)
    const letters = await again.call('readRoom', refused.room)
    assert.ok(!letters.some((l) => l.id === refused.id))
    const reads = await again.page.evaluate(async () => {
      const list = []
      for (let i = 0; i < 20; i++) {
        const at = performance.now()
        await window.nexus.snapshot()
        list.push(performance.now() - at)
      }
      return list
    })
    // Stopping ends the four running jobs and starts none of the waiting ones.
    await load(again.app, true)
    const at = performance.now()
    await again.call('stop')
    await until(again.page, () => window.nexus.snapshot().then((s) => !s.active), 'Stopp')
    const stopMs = Math.round(performance.now() - at)
    await wait(500)
    assert.equal((await load(again.app, false)).calls, 0)
    assert.equal((await again.states()).wartet, 50)
    await again.call('queueAction', { type: 'release' })
    await idle(again.page)
    assert.deepEqual(await load(again.app, false), { now: 0, most: 4, calls: 50 })
    report.full = { snapshotMedian: +median(reads).toFixed(1), stopMs }

    // A crash with four running and twenty waiting jobs. Nothing is lost, nothing starts by itself.
    const before = await again.states()
    for (let i = 0; i < 4; i++) await again.call('post', letter(i, 'Hängt'))
    for (let i = 0; i < 20; i++) await again.call('post', letter(i + 4, 'Langsam'))
    const pids = await again.app.evaluate(({ app }) => app.getAppMetrics().map((p) => p.pid))
    process.kill(again.pid, 'SIGKILL')
    await ended([again.pid, ...pids])
    window = await open()
    const after = window
    await wait(500)
    assert.equal((await load(after.app, false)).calls, 0)
    assert.deepEqual(await after.states(), { pausiert: (before.pausiert ?? 0) + 24 })
    const { jobs } = (await after.call('snapshot')).queue
    const waiting = jobs.filter((j) => j.reason.includes('vor dem Start'))
    assert.equal(waiting.length, 20)
    for (const job of waiting) await after.call('resumeJob', job.id)
    await idle(after.page)
    assert.deepEqual(await load(after.app, false), { now: 0, most: 4, calls: 20 })
    report.crash = { pausiert: 24, fortgesetzt: 20 }
    assert.deepEqual(after.errors, [])
  } finally {
    await window.app.close().catch(() => {})
  }
} finally {
  for (const pid of started) if (alive(pid)) process.kill(pid, 'SIGKILL')
  await ended([...started])
  await temp.remove()
}
console.table(report.parallel)
console.table(report.cycles)
console.log(JSON.stringify({ voll: report.full, absturz: report.crash }))
if (process.env.NEXUS_REPORT)
  writeFileSync(process.env.NEXUS_REPORT, JSON.stringify(report, null, 2))
console.log('Stress queue OK')
