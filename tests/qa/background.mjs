// QA05: background work, recurring timers, polling, leaks and unreleased resources.
// Runtime checks in the real main process and window with an offline host and synthetic profile.
import {
  launch,
  waitReady,
  waitProviders,
  wait,
  pageMetrics,
  sampleWindow,
  snapshotTree,
  temporary,
  writeResult,
  round,
  stats,
} from './lib.mjs'
import { seed, scaled } from '../stress/data.mjs'

const ROUNDS = Number(process.env.NEXUS_QA_CYCLES || 15)
const IDLE_MS = Number(process.env.NEXUS_QA_IDLE_MS || 10000)
const temp = temporary('background')
const report = {
  environment: {
    platform: process.platform,
    arch: process.arch,
    node: process.version,
    cores: (await import('node:os')).cpus().length,
  },
  cycles: ROUNDS,
  idleMs: IDLE_MS,
  rounds: [],
  search: {},
}

const seedStart = performance.now()
await seed(temp.dir, scaled(1))
report.profile = { factor: 1, ...scaled(1), seedMs: Math.round(performance.now() - seedStart) }

const { app, page, errors, pid } = await launch({
  host: true,
  profile: temp.dir,
  env: { NEXUS_QA_CALL_MS: '200' },
})
try {
  await waitReady(page)
  await waitProviders(page)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')

  const activeResources = () =>
    app.evaluate((_electron) => {
      const list = process.getActiveResourcesInfo?.() ?? []
      return Object.fromEntries(
        [...new Set(list)].sort().map((name) => [name, list.filter((x) => x === name).length]),
      )
    })
  const mainHeap = () =>
    app.evaluate((_electron) => {
      process.getBuiltinModule('v8').setFlagsFromString('--expose-gc')
      process.getBuiltinModule('vm').runInNewContext('gc')()
      return process.memoryUsage().heapUsed
    })
  const snapshot = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    await cdp.send('HeapProfiler.collectGarbage')
    const { metrics } = await cdp.send('Performance.getMetrics')
    const value = (name) => metrics.find((m) => m.name === name)?.value ?? 0
    const tree = snapshotTree(pid)
    const main = tree.roles.main
    const renderer = tree.roles.renderer
    return {
      jsHeapMiB: round(value('JSHeapUsedSize') / 1048576, 1),
      nodes: value('Nodes'),
      listeners: value('JSEventListeners'),
      documents: value('Documents'),
      mainHeapMiB: round((await mainHeap()) / 1048576, 1),
      pssMiB: round(tree.pssKb / 1024, 1),
      rssMiB: round(tree.rssKb / 1024, 1),
      processes: Object.values(tree.per).length,
      mainThreads: main?.threads ?? 0,
      mainFds: main?.fds ?? 0,
      rendererThreads: renderer?.threads ?? 0,
      rendererFds: renderer?.fds ?? 0,
      activeResources: await activeResources(),
    }
  }

  await page.evaluate(() => {
    window.qaWhen = (check, label) =>
      new Promise((resolve, reject) => {
        const observer = new MutationObserver(test)
        const limit = setTimeout(() => finish(reject, Error('Zeitlimit: ' + label)), 20000)
        function finish(done, value) {
          observer.disconnect()
          clearTimeout(limit)
          done(value)
        }
        function test() {
          if (check()) finish(resolve)
        }
        observer.observe(document.body, { childList: true, subtree: true, attributes: true })
        test()
      })
    window.qaPress = async (button, ready, count = 1) => {
      const target = Array.from(document.querySelectorAll('button')).find(
        (b) => b.textContent.trim() === button || b.textContent.trim().startsWith(button + ' •'),
      )
      if (!target) throw Error('Schaltfläche fehlt: ' + button)
      target.click()
      await window.qaWhen(() => document.querySelectorAll(ready).length >= count, button)
      document.body.offsetHeight
    }
    window.qaOpenLong = async () => {
      const snapshot = await window.nexus.snapshot()
      const newest = snapshot.rooms.find((r) => r.title === 'Langer Chat')?.latest
      const target = Array.from(document.querySelectorAll('.rooms button')).find((b) =>
        b.textContent.includes('Langer Chat'),
      )
      if (!target) throw Error('Langer Chat fehlt')
      target.click()
      await window.qaWhen(() => document.getElementById('letter-' + newest), 'Langer Chat')
      document.body.offsetHeight
    }
    window.qaCycle = async () => {
      const start = performance.now()
      await window.qaPress('Neuer Auftrag', '.bench:not([hidden])')
      await window.qaPress('Leitstand', '.dash .dashTask')
      await window.qaPress('Aufgaben', '.board article, .board .card, .board .bar small')
      await window.qaPress('Chats', '.rooms button:nth-of-type(2)')
      await window.qaOpenLong()
      await window.qaPress('Ergebnisse', '.resultRows button')
      await window.qaPress('Wissen', '.library button')
      await window.qaPress('Graph', '.mapHost canvas')
      await new Promise((r) => setTimeout(r, 250))
      await window.qaPress('Neuer Auftrag', '.bench:not([hidden])')
      return performance.now() - start
    }
  })

  await wait(2000)
  report.baseline = await snapshot()
  console.log('baseline', JSON.stringify(report.baseline))

  // Result search uses a worker thread for each request. Check that it is released.
  report.search = await page.evaluate(async () => {
    const before = performance.now()
    const first = await window.nexus.searchResults({
      query: 'Karte',
      agent: '',
      kind: '',
      project: '',
      from: 0,
      until: Date.now() + 86400000,
    })
    const durations = []
    for (let i = 0; i < 5; i++) {
      const at = performance.now()
      await window.nexus.searchResults({
        query: 'Karte',
        agent: '',
        kind: '',
        project: '',
        from: 0,
        until: Date.now() + 86400000,
      })
      durations.push(performance.now() - at)
    }
    return {
      rows: first.rows.length,
      more: first.more,
      firstMs: Math.round(performance.now() - before),
      fiveSearchesMs: durations.map((x) => Math.round(x)),
    }
  })
  await wait(500)
  report.afterSearch = await snapshot()
  console.log('afterSearch', JSON.stringify(report.afterSearch))

  const cycleTimes = []
  const checkpoints = new Set([1, 3, 6, 9, 12, ROUNDS])
  for (let round = 1; round <= ROUNDS; round++) {
    cycleTimes.push(Math.round(await page.evaluate(() => window.qaCycle())))
    if (checkpoints.has(round)) {
      // A view that was just closed is still referenced for a moment.
      await wait(1500)
      const row = { round, ...(await snapshot()) }
      report.rounds.push(row)
      console.log('round ' + round, JSON.stringify(row))
    }
  }
  report.cycleTimes = stats(cycleTimes, 0)
  report.errors = [...errors]

  // After the cycles, stay idle on the start view: timers and animations must stop.
  await wait(2000)
  const idle = await sampleWindow(pid, IDLE_MS, { interval: 1000 })
  report.afterCyclesIdle = {
    cpuPercent: idle.summary.cpuPercent,
    pssMiB: idle.summary.pssMiB,
    rssMiB: idle.summary.rssMiB,
    final: await snapshot(),
  }
  console.log('afterCyclesIdle', JSON.stringify(report.afterCyclesIdle.cpuPercent))

  await app.close().catch(() => {})
  await wait(500)
  report.closed = { processesLeft: snapshotTree(pid).pids.length }
  if (errors.length) throw Error('Seitenfehler: ' + errors.join(' | '))
  writeResult('NEXUS_QA_OUT', report)
  console.log('QA05 background done')
} finally {
  await app.close().catch(() => {})
  await temp.remove()
}
