// QA01: startup time and bottlenecks. Real main entry, real providers (no model calls).
// Every profile is temporary and synthetic.
import { join } from 'node:path'
import { cpSync } from 'node:fs'
import {
  stats,
  launch,
  waitReady,
  waitProviders,
  wait,
  pageMetrics,
  appMetrics,
  snapshotTree,
  temporary,
  writeResult,
  round,
  repoRoot,
} from './lib.mjs'
import { seed, scaled } from '../stress/data.mjs'

const startupHost = join(repoRoot, 'tests/qa/startup-host.cjs')

async function run(label, profile, { seeded = false } = {}) {
  const t0 = performance.now()
  const window = await launch({ host: startupHost, profile })
  const tStarted = performance.now() - t0
  const { app, page, pid, timings, errors } = window
  try {
    await waitReady(page)
    const tReady = performance.now() - t0
    await waitProviders(page, 30000)
    const tProviders = performance.now() - t0
    await wait(1000)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const pageInfo = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      return {
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadEventMs: nav ? Math.round(nav.loadEventEnd) : null,
        responseEndMs: nav ? Math.round(nav.responseEnd) : null,
        paints: Object.fromEntries(
          performance
            .getEntriesByType('paint')
            .map((p) => [p.name, Math.round(p.startTime)]),
        ),
        snapshotKeys: Object.keys(window.nexus).length,
      }
    })
    const pm = await pageMetrics(page, cdp)
    const em = await appMetrics(app)
    const startupMarks = await app.evaluate((_electron) => ({ ...globalThis.qaStartup }))
    const tree = snapshotTree(pid)
    const snapshot = await page.evaluate(() => window.nexus.snapshot())
    const result = {
      label,
      seeded,
      timings: {
        startedMs: Math.round(tStarted),
        interactiveMs: Math.round(tReady),
        providersReadyMs: Math.round(tProviders),
        launchToWindowMs: Math.round(timings.launchMs + timings.firstWindowMs),
        launchMs: Math.round(timings.launchMs),
        firstWindowMs: Math.round(timings.firstWindowMs),
      },
      page: pageInfo,
      renderer: pm,
      electronMetrics: em,
      startupMarks,
      tree: {
        rssMiB: round(tree.rssKb / 1024, 1),
        pssMiB: round(tree.pssKb / 1024, 1),
        threads: tree.threads,
        fds: tree.fds,
        processes: Object.values(tree.per).map((p) => ({
          role: p.role,
          comm: p.comm,
          rssMiB: round(p.rssKb / 1024, 1),
          pssMiB: round(p.pssKb / 1024, 1),
        })),
        roles: Object.fromEntries(
          Object.entries(tree.roles).map(([role, r]) => [
            role,
            { rssMiB: round(r.rssKb / 1024, 1), pssMiB: round(r.pssKb / 1024, 1), pids: r.pids },
          ]),
        ),
      },
      profile: {
        rooms: snapshot.rooms.length,
        agents: snapshot.team.agents.length,
        runs: snapshot.runs.length,
        queueJobs: snapshot.queue.jobs.length,
        providerLabels: Object.fromEntries(
          Object.entries(snapshot.providers).map(([k, v]) => [k, v.label]),
        ),
      },
      errors,
    }
    console.log(
      JSON.stringify({
        label: result.label,
        timings: result.timings,
        phases: startupMarks.phases,
        pssMiB: result.tree.pssMiB,
        roles: result.tree.roles,
      }),
    )
    return result
  } finally {
    await app.close().catch(() => {})
  }
}

const temp = temporary('startup')
const report = { environment: { platform: process.platform, arch: process.arch, node: process.version }, runs: [] }
try {
  // Cold profile: first start with an empty user-data-dir.
  report.runs.push(await run('cold-empty', temp.dir))

  // Warm profile: same profile after a clean exit.
  for (let i = 1; i <= 5; i++) report.runs.push(await run('warm-empty-' + i, temp.dir))

  // Seeded profile: Stufe 1 of the M08 test data (11.6 MiB synthetic profile).
  const seeded = temporary('startup-seeded')
  try {
    const tSeed = performance.now()
    await seed(seeded.dir, scaled(1))
    report.seedMs = Math.round(performance.now() - tSeed)
    report.runs.push(await run('seeded-1', seeded.dir, { seeded: true }))
    report.runs.push(await run('seeded-2', seeded.dir, { seeded: true }))
  } finally {
    await seeded.remove()
  }

  const group = (prefix) =>
    report.runs.filter((r) => r.label.startsWith(prefix))
  report.summary = {}
  for (const [name, prefix] of [
    ['coldEmpty', 'cold-empty'],
    ['warmEmpty', 'warm-empty'],
    ['seeded', 'seeded'],
  ]) {
    const rows = group(prefix)
    if (!rows.length) continue
    report.summary[name] = Object.fromEntries(
      ['startedMs', 'interactiveMs', 'providersReadyMs', 'launchToWindowMs'].map((key) => [
        key,
        stats(rows.map((r) => r.timings[key]), 1),
      ]),
    )
    report.summary[name].rssMiB = stats(rows.map((r) => r.tree.rssMiB), 1)
    report.summary[name].pssMiB = stats(rows.map((r) => r.tree.pssMiB), 1)
    report.summary[name].jsHeapMiB = stats(rows.map((r) => r.renderer.jsHeapMiB), 1)
  }
  writeResult('NEXUS_QA_OUT', report)
  console.log('QA01 startup done')
} finally {
  await temp.remove()
}
