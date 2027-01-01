// QA03: resource use with 1, 2, 4 and 8 simulated parallel agents.
// No paid model call and no CLI. The offline host only waits and emits text.
// The product queue limits parallel jobs to 4 (shared/queue.ts). The script therefore
// measures both: the real queue with 1/2/4 jobs and 8 submitted jobs, and the provider
// layer with 1/2/4/8 truly concurrent simulated calls.
import { randomUUID } from 'node:crypto'
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  launch,
  waitReady,
  waitProviders,
  waitIdle,
  wait,
  sampleAround,
  pageMetrics,
  snapshotTree,
  temporary,
  writeResult,
  round,
  stats,
  mib,
} from './lib.mjs'
import { mention } from '../../dist/shared/routing.js'
import { seed, scaled } from '../stress/data.mjs'

const CALL_MS = Number(process.env.NEXUS_QA_CALL_MS || 1500)
const temp = temporary('parallel-seed')
const report = {
  environment: {
    platform: process.platform,
    arch: process.arch,
    node: process.version,
    cores: (await import('node:os')).cpus().length,
  },
  callMs: CALL_MS,
  profile: { factor: 1, ...scaled(1), seedMs: 0 },
  queue: [],
  providerLayer: [],
  note:
    'Queue: echte Chat-Aufträge in getrennten Räumen mit Offline-Anbieter. Provider-Ebene: direkte gleichzeitige Offline-Aufrufe ohne Queue, UI und Datenbank.',
}

const seedDir = join(temp.dir, 'seed')
mkdirSync(seedDir)
const seedStart = performance.now()
await seed(seedDir, scaled(1))
report.profile.seedMs = Math.round(performance.now() - seedStart)

async function launchRun(runDir) {
  const window = await launch({
    host: true,
    profile: runDir,
    env: { NEXUS_QA_CALL_MS: String(CALL_MS) },
  })
  const { app, page, pid } = window
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
  })
  await waitReady(page)
  await waitProviders(page)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const rooms = (await page.evaluate(() => window.nexus.snapshot())).rooms.filter(
    (r) => r.title !== 'Langer Chat',
  )
  return { ...window, cdp, rooms }
}

function makeLetter(rooms, i, text = 'Parallel') {
  const room = rooms[i % rooms.length]
  const member = room.members[0]
  return {
    room: room.id,
    id: randomUUID(),
    targets: [member.id],
    priority: 'normal',
    body: mention(member.name) + ' ' + text + ' ' + i,
  }
}

async function measureRun(n, rows = []) {
  const runDir = join(temp.dir, 'run-' + n + '-' + randomUUID().slice(0, 8))
  cpSync(seedDir, runDir, { recursive: true })
  const window = await launchRun(runDir)
  const { app, page, pid, cdp, rooms, errors } = window
  try {
    const baselineTree = snapshotTree(pid)
    const baselineMetrics = await pageMetrics(page, cdp)
    const parallel = Math.min(n, 4)
    const settings = (await page.evaluate(() => window.nexus.snapshot())).queue.settings
    await page.evaluate(
      (input) => window.nexus.queueAction({ type: 'settings', ...input }),
      { ...settings, parallel },
    )
    await app.evaluate(() => {
      globalThis.qa.now = 0
      globalThis.qa.most = 0
      globalThis.qa.calls = 0
    })
    const started = performance.now()
    const letters = Array.from({ length: n }, (_, i) => makeLetter(rooms, i))
    const measured = await sampleAround(
      pid,
      async () => {
        await page.evaluate(async (items) => {
          for (const item of items) await window.nexus.post(item)
          for (;;) {
            const { queue } = await window.nexus.snapshot()
            if (!queue.jobs.some((j) => j.state === 'wartet' || j.state === 'läuft')) break
            await new Promise((r) => setTimeout(r, 25))
          }
        }, letters)
      },
      { interval: 150 },
    )
    const durationMs = Math.round(performance.now() - started)
    const load = await app.evaluate(() => ({ ...globalThis.qa }))
    const afterTree = snapshotTree(pid)
    const afterMetrics = await pageMetrics(page, cdp)
    const row = {
      label: n + ' angefordert (Queue, Plätze ' + parallel + ')',
      requested: n,
      parallelSetting: parallel,
      maxConcurrentCalls: load.most,
      calls: load.calls,
      durationMs,
      baselinePssMiB: round(baselineTree.pssKb / 1024, 1),
      afterPssMiB: round(afterTree.pssKb / 1024, 1),
      deltaPssMiB: round((afterTree.pssKb - baselineTree.pssKb) / 1024, 1),
      baselineHeapMiB: baselineMetrics.jsHeapMiB,
      afterHeapMiB: afterMetrics.jsHeapMiB,
      deltaHeapMiB: round(afterMetrics.jsHeapMiB - baselineMetrics.jsHeapMiB, 1),
      domNodesAfter: afterMetrics.nodes,
      errors: [...errors],
      ...measured.summary,
    }
    console.log(JSON.stringify(row))
    if (errors.length) throw Error('Seitenfehler: ' + errors.join(' | '))
    return row
  } finally {
    await app.close().catch(() => {})
    rmSync(runDir, { recursive: true, force: true })
  }
}

try {
  for (const n of [1, 2, 4, 8]) {
    report.queue.push(await measureRun(n))
    await wait(250)
  }

  // Provider layer: 1, 2, 4 and 8 truly concurrent calls, one app.
  const providerDir = join(temp.dir, 'provider-layer')
  cpSync(seedDir, providerDir, { recursive: true })
  const window = await launchRun(providerDir)
  const { app, page, pid, cdp, errors } = window
  try {
    const baselineTree = snapshotTree(pid)
    const baselineMetrics = await pageMetrics(page, cdp)
    for (const n of [1, 2, 4, 8]) {
      await app.evaluate(() => {
        globalThis.qa.now = 0
        globalThis.qa.most = 0
        globalThis.qa.calls = 0
      })
      const measured = await sampleAround(
        pid,
        () => app.evaluate((_electron, count) => globalThis.qaConcurrent(count), n),
        { interval: 150 },
      )
      const load = measured.result
      const afterTree = snapshotTree(pid)
      const afterMetrics = await pageMetrics(page, cdp)
      const row = {
        label: n + ' gleichzeitige Offline-Aufrufe (Provider-Ebene)',
        requested: n,
        maxConcurrentCalls: load.most,
        calls: load.calls,
        durationMs: load.ms,
        baselinePssMiB: round(baselineTree.pssKb / 1024, 1),
        afterPssMiB: round(afterTree.pssKb / 1024, 1),
        deltaPssMiB: round((afterTree.pssKb - baselineTree.pssKb) / 1024, 1),
        baselineHeapMiB: baselineMetrics.jsHeapMiB,
        afterHeapMiB: afterMetrics.jsHeapMiB,
        deltaHeapMiB: round(afterMetrics.jsHeapMiB - baselineMetrics.jsHeapMiB, 1),
        ...measured.summary,
      }
      console.log(JSON.stringify(row))
      report.providerLayer.push(row)
      await wait(500)
    }
    if (errors.length) throw Error('Seitenfehler: ' + errors.join(' | '))
  } finally {
    await app.close().catch(() => {})
  }
  writeResult('NEXUS_QA_OUT', report)
  console.log('QA03 parallel done')
} finally {
  await temp.remove()
}
