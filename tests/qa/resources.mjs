// QA02: RAM and CPU in idle, minimized and active use.
// Offline host: real main process, real UI and SQLite, no CLI/network/model calls.
// Isolated synthetic profile, Stufe 1 of tests/stress/data.mjs.
import { join } from 'node:path'
import {
  launch,
  waitReady,
  waitProviders,
  wait,
  sampleWindow,
  pageMetrics,
  appMetrics,
  frameRate,
  snapshotTree,
  temporary,
  writeResult,
  round,
  stats,
} from './lib.mjs'
import { seed, scaled } from '../stress/data.mjs'

const WINDOW_MS = Number(process.env.NEXUS_QA_WINDOW_MS || 20000)
const INTERVAL_MS = Number(process.env.NEXUS_QA_INTERVAL_MS || 1000)
const temp = temporary('resources')
const report = {
  environment: {
    platform: process.platform,
    arch: process.arch,
    node: process.version,
    cores: (await import('node:os')).cpus().length,
    totalMemGiB: round((await import('node:os')).totalmem() / 1024 ** 3, 1),
  },
  windowMs: WINDOW_MS,
  intervalMs: INTERVAL_MS,
  profile: { factor: 1, ...scaled(1), seedMs: 0 },
  phases: {},
}

const seedStart = performance.now()
await seed(temp.dir, scaled(1))
report.profile.seedMs = Math.round(performance.now() - seedStart)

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

  const setupHelpers = () =>
    page.evaluate(() => {
      window.qaWhen = (check, label) =>
        new Promise((resolve, reject) => {
          const observer = new MutationObserver(test)
          const limit = setTimeout(
            () => finish(reject, Error('Zeitlimit: ' + label)),
            20000,
          )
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
        await window.qaWhen(
          () => document.querySelectorAll(ready).length >= count,
          button,
        )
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
      window.qaType = async (selector, text) => {
        const area = document.querySelector(selector)
        if (!area) return
        const set = Object.getOwnPropertyDescriptor(
          area instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype,
          'value',
        ).set
        for (let i = 1; i <= text.length; i++) {
          const start = performance.now()
          set.call(area, text.slice(0, i))
          area.dispatchEvent(new Event('input', { bubbles: true }))
          document.body.offsetHeight
          if (performance.now() - start > 50) await new Promise((r) => setTimeout(r, 0))
        }
      }
    })
  await setupHelpers()

  const windowInfo = () =>
    app.evaluate(({ BrowserWindow }) => {
      const [win] = BrowserWindow.getAllWindows()
      return { visible: win.isVisible(), minimized: win.isMinimized(), focused: win.isFocused() }
    })
  const capture = async (name, during) => {
    const visibility = await page.evaluate(() => ({
      hidden: document.hidden,
      state: document.visibilityState,
    }))
    const win = await windowInfo()
    const before = await pageMetrics(page, cdp)
    console.log('phase ' + name + ' start')
    const measurement = await sampleWindow(pid, WINDOW_MS, { interval: INTERVAL_MS, during })
    const after = await pageMetrics(page, cdp)
    const fps = await frameRate(page, 1000)
    const metrics = await appMetrics(app)
    const tree = snapshotTree(pid)
    report.phases[name] = {
      window: win,
      visibility,
      measurement,
      rendererBefore: before,
      rendererAfter: after,
      fps,
      electronMetrics: metrics,
      processCount: Object.values(tree.per).length,
      processRoles: Object.fromEntries(
        Object.entries(tree.roles).map(([role, r]) => [
          role,
          {
            rssMiB: round(r.rssKb / 1024, 1),
            pssMiB: round(r.pssKb / 1024, 1),
            threads: r.threads,
            fds: r.fds,
          },
        ]),
      ),
      errors: [...errors],
    }
    console.log(
      name,
      JSON.stringify({
        window: win,
        visibility,
        cpuPercent: measurement.summary.cpuPercent,
        pssMiB: measurement.summary.pssMiB,
        rssMiB: measurement.summary.rssMiB,
        heap: after.jsHeapMiB,
        nodes: after.nodes,
        fps: fps.fps,
      }),
    )
  }

  // Idle: default start view, nothing is clicked.
  await wait(3000)
  await capture('idle')

  // Minimized: native minimize through the window manager, then restore.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
  await wait(2000)
  await capture('minimized')
  await app.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows()
    win.restore()
    win.focus()
  })
  await wait(2000)

  // Active: repeated real view changes, open the long chat, type in it.
  const activeStart = performance.now()
  const actions = []
  const activeWork = async () => {
    let round = 0
    while (performance.now() - activeStart < WINDOW_MS) {
      round++
      const started = performance.now()
      await page.evaluate(async () => {
        await window.qaPress('Neuer Auftrag', '.bench:not([hidden])')
        await window.qaType('.composer textarea', 'Kurzer QA-Text')
        await window.qaPress('Leitstand', '.dash .dashTask')
        await window.qaPress('Aufgaben', '.board article, .board .card, .board .bar small')
        await window.qaPress('Chats', '.rooms button:nth-of-type(2)')
        await window.qaOpenLong()
        await window.qaType('textarea[placeholder="Nachricht schreiben …"]', 'Aktive Nutzung')
        await new Promise((r) => setTimeout(r, 150))
        await window.qaPress('Ergebnisse', '.resultRows button')
        await window.qaPress('Wissen', '.library button')
        await window.qaPress('Graph', '.mapHost canvas')
        await new Promise((r) => setTimeout(r, 400))
        await window.qaPress('Leitstand', '.dash .dashTask')
        await new Promise((r) => setTimeout(r, 300))
      })
      actions.push(Math.round(performance.now() - started))
    }
    actions.count = round
  }
  await capture('active', activeWork)
  report.active = {
    rounds: actions.count,
    roundMs: stats(actions),
  }

  if (errors.length) throw Error('Seitenfehler: ' + errors.join(' | '))
  writeResult('NEXUS_QA_OUT', report)
  console.log('QA02 resources done')
} finally {
  await app.close().catch(() => {})
  await temp.remove()
}
