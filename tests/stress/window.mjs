// Starts the real Electron window beside the screen. Shared by the measurements in this folder.
import assert from 'node:assert/strict'
import { _electron } from 'playwright'

export const started = new Set()
export const alive = (pid) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}
export async function ended(pids) {
  const limit = performance.now() + 10000
  while (pids.some(alive)) {
    if (performance.now() > limit) throw Error('Prozesse laufen weiter: ' + pids.filter(alive))
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
/** Asks the page until the answer is true. `page.waitForFunction` does not wait for promises. */
export async function until(page, check, label, ms = 60000) {
  const limit = performance.now() + ms
  while (!(await page.evaluate(check))) {
    if (performance.now() > limit) throw Error('Zeitlimit: ' + label)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
export const active = (page) =>
  until(page, () => window.nexus.snapshot().then((s) => !!s.active), 'Auftrag startet')
/** Nothing runs and nothing waits. */
export const idle = (page) =>
  until(
    page,
    () =>
      window.nexus
        .snapshot()
        .then(
          (s) =>
            !s.active && !s.queue.jobs.some((j) => j.state === 'wartet' || j.state === 'läuft'),
        ),
    'Aufträge enden',
    120000,
  )
export async function launch(dir, host = 'tests/stress/host.cjs') {
  const app = await _electron.launch({
    args: [
      host,
      '--smoke',
      '--user-data-dir=' + dir,
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  })
  // On Windows app.process() is only the shell around Electron.
  const pid = await app.evaluate(() => process.pid)
  started.add(pid)
  const page = await app.firstWindow()
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.getByRole('button', { name: 'Leitstand', exact: true }).waitFor()
  // A hidden window draws about once per second. Beside the screen it draws at the usual rate.
  await app.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows()
    win.setSkipTaskbar(true)
    win.setPosition(-20000, 0)
    win.showInactive()
  })
  const frames = await page.evaluate(async () => {
    const start = performance.now()
    for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame)
    return 20000 / (performance.now() - start)
  })
  assert.ok(frames > 20, 'Fenster zeichnet zu selten: ' + frames.toFixed(1) + ' Bilder je Sekunde')
  // Polling would compete with the work it measures, and timers of a hidden window are slowed.
  await page.evaluate(() => {
    window.when = (check, label) =>
      new Promise((resolve, reject) => {
        const observer = new MutationObserver(test)
        const limit = setTimeout(() => finish(reject, Error('Zeitlimit: ' + label)), 60000)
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
  })
  return { app, page, errors, pid }
}
