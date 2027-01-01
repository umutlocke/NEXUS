// Measures how much the graph and the overview slow down the app while data keeps changing.
import assert from 'node:assert/strict'
import { cpSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connect, median, mib, scaled, seed, temporary } from './data.mjs'
import { alive, ended, launch, started } from './window.mjs'

const factor = Number(process.env.NEXUS_STRESS_FACTORS ?? 4)
const temp = temporary('live')
const ready = process.env.NEXUS_STRESS_PROFILES
if (ready) cpSync(join(ready, String(factor)), temp.dir, { recursive: true })
else {
  await seed(temp.dir, scaled(factor))
  connect(temp.dir, scaled(factor))
}
const report = []
try {
  const { app, page, errors } = await launch(temp.dir)
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    for (const [name, ready] of [
      ['Neuer Auftrag', '.bench:not([hidden])'],
      ['Leitstand', '.dash .dashTask'],
      ['Graph', '.counts'],
    ]) {
      const row = { ansicht: name }
      const opened = []
      for (let i = 0; i < 3; i++) {
        await page.getByRole('button', { name: 'Neuer Auftrag', exact: true }).click()
        opened.push(
          await page.evaluate(
            async ([name, ready]) => {
              const start = performance.now()
              Array.from(document.querySelectorAll('button'))
                .find((b) => b.textContent.trim() === name)
                .click()
              await window.when(() => {
                const found = document.querySelector(ready)
                return found && (ready !== '.counts' || /[1-9]\d* Verb/.test(found.textContent))
              }, name)
              document.body.offsetHeight
              return performance.now() - start
            },
            [name, ready],
          ),
        )
      }
      row.oeffnen = Math.round(median(opened))
      await page.waitForTimeout(3000)
      // A gap between two short timers is time in which the main process could not react.
      await app.evaluate(() => {
        const state = (globalThis.probe = { gaps: [], last: performance.now() })
        state.cpu = process.cpuUsage()
        state.timer = setInterval(() => {
          const now = performance.now()
          state.gaps.push(now - state.last)
          state.last = now
        }, 5)
      })
      const long = await page.evaluate(async () => {
        const tasks = []
        const watch = new PerformanceObserver((list) =>
          tasks.push(...list.getEntries().map((e) => e.duration)),
        )
        watch.observe({ entryTypes: ['longtask'] })
        const waits = []
        for (let i = 0; i < 50; i++) {
          const start = performance.now()
          await window.nexus.saveTask({ form: { title: 'Änderung ' + i } })
          waits.push(performance.now() - start)
          await new Promise((resolve) => setTimeout(resolve, 200))
        }
        watch.disconnect()
        return { tasks, waits }
      })
      const main = await app.evaluate(() => {
        clearInterval(globalThis.probe.timer)
        const { user, system } = process.cpuUsage(globalThis.probe.cpu)
        return { gaps: globalThis.probe.gaps, cpu: (user + system) / 1000 }
      })
      const blocked = main.gaps.filter((ms) => ms > 50)
      row.hauptCpuMs = Math.round(main.cpu)
      row.hauptBlockiertMs = Math.round(blocked.reduce((a, b) => a + b, 0))
      row.hauptLaengste = Math.round(Math.max(...main.gaps))
      row.fensterBlockiertMs = Math.round(long.tasks.reduce((a, b) => a + b, 0))
      row.fensterLaengste = Math.round(Math.max(0, ...long.tasks))
      row.speichernMedian = +median(long.waits).toFixed(1)
      row.speichernLaengste = Math.round(Math.max(...long.waits))
      await cdp.send('HeapProfiler.collectGarbage')
      const { metrics } = await cdp.send('Performance.getMetrics')
      row.fensterHeapMiB = mib(metrics.find((m) => m.name === 'JSHeapUsedSize').value)
      report.push(row)
    }
    assert.deepEqual(errors, [])
  } finally {
    await app.close()
  }
} finally {
  for (const pid of started) if (alive(pid)) process.kill(pid, 'SIGKILL')
  await ended([...started])
  await temp.remove()
}
console.table(report)
if (process.env.NEXUS_REPORT)
  writeFileSync(process.env.NEXUS_REPORT, JSON.stringify(report, null, 2))
console.log('Stress live OK')
