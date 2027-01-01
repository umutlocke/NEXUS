// Measures the real Electron window with a generated profile and an offline host.
import assert from 'node:assert/strict'
import { cpSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { _electron } from 'playwright'
import { History } from '../../dist/core/history.js'
import { counts, median, mib, scaled, seed, temporary } from './data.mjs'

const factors = (process.env.NEXUS_STRESS_FACTORS ?? '1,2,4').split(',').map(Number)
const rounds = Number(process.env.NEXUS_STRESS_ROUNDS ?? 30)
const views = {
  Leitstand: '.dash .dashTask',
  Aufgaben: '.board article, .board .card, .board .bar small',
  Chats: '.rooms button:nth-of-type(2)',
  Ergebnisse: '.resultRows button',
  Wissen: '.library button',
  Graph: '.mapHost canvas.sigma-nodes',
}
const started = new Set()
const alive = (pid) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}
async function ended(pids) {
  const limit = performance.now() + 10000
  while (pids.some(alive)) {
    if (performance.now() > limit) throw Error('Prozesse laufen weiter: ' + pids.filter(alive))
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
async function launch(dir) {
  const app = await _electron.launch({
    args: [
      'tests/stress/host.cjs',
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
/** Clicks inside the page and waits until the result is laid out. Excludes the test driver. */
const press = (page, button, ready, count = 1) =>
  page.evaluate(
    async ([button, ready, count]) => {
      const target = Array.from(document.querySelectorAll('button')).find(
        (b) => b.textContent.trim() === button || b.textContent.trim().startsWith(button + ' •'),
      )
      if (!target) throw Error('Schaltfläche fehlt: ' + button)
      const start = performance.now()
      target.click()
      await window.when(() => document.querySelectorAll(ready).length >= count, button)
      document.body.offsetHeight
      return performance.now() - start
    },
    [button, ready, count],
  )
/** Counts until the newest letter is laid out, so full and partial lists compare fairly. */
const openRoom = (page, newest) =>
  page.evaluate(async (newest) => {
    const target = Array.from(document.querySelectorAll('.rooms button')).find((b) =>
      b.textContent.includes('Langer Chat'),
    )
    const start = performance.now()
    target.click()
    await window.when(() => document.getElementById('letter-' + newest), 'Langer Chat')
    document.body.offsetHeight
    return performance.now() - start
  }, newest)
/** From the click until the message and all four answers or errors are laid out. */
const send = (page, body, fails) =>
  page.evaluate(
    async ([body, fails]) => {
      const button = Array.from(document.querySelectorAll('.conversation button')).find(
        (b) => b.textContent.trim() === 'Senden',
      )
      const start = performance.now()
      button.click()
      await window.when(() => {
        const rows = Array.from(document.querySelectorAll('.letter')).slice(-8)
        const at = rows.findIndex((r) => r.querySelector('p').textContent === body)
        return (
          at >= 0 &&
          (fails ? rows[at].querySelectorAll('small.failed').length : rows.length - 1 - at) >= 4
        )
      }, 'Senden')
      document.body.offsetHeight
      return performance.now() - start
    },
    [body, fails],
  )
/** The room changes with every message, so the newest letter is read again. */
const newestOf = (page) =>
  page.evaluate(() =>
    window.nexus.snapshot().then((s) => s.rooms.find((r) => r.title === 'Langer Chat').latest),
  )
/** Time the window is blocked by one typed character. */
const typing = (page) =>
  page.evaluate(async () => {
    const area = document.querySelector('textarea[placeholder="Nachricht schreiben …"]')
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    const list = []
    for (let i = 1; i <= 10; i++) {
      const start = performance.now()
      set.call(area, 'x'.repeat(i))
      area.dispatchEvent(new Event('input', { bubbles: true }))
      document.body.offsetHeight
      list.push(performance.now() - start)
    }
    set.call(area, '')
    area.dispatchEvent(new Event('input', { bubbles: true }))
    return list
  })
async function memory(app, cdp) {
  // A view that was just closed is still referenced for a moment.
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await cdp.send('HeapProfiler.collectGarbage')
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const value = (name) => metrics.find((m) => m.name === name).value
  const main = await app.evaluate(({ app }) => ({
    heap: process.memoryUsage().heapUsed,
    processes: app.getAppMetrics().map((p) => [p.type, p.memory.workingSetSize]),
  }))
  const size = (type) =>
    mib(main.processes.filter(([t]) => t === type).reduce((n, [, kib]) => n + kib * 1024, 0))
  return {
    rendererHeapMiB: mib(value('JSHeapUsedSize')),
    domNodes: value('Nodes'),
    listeners: value('JSEventListeners'),
    mainHeapMiB: mib(main.heap),
    rendererMiB: size('Tab'),
    mainMiB: size('Browser'),
    gpuMiB: size('GPU'),
  }
}
const begin = performance.now()
const step = (...text) =>
  console.log(((performance.now() - begin) / 1000).toFixed(1) + ' s', ...text)
const middle = (list) => Math.round(median(list))

const report = { views: [], cycles: [], restarts: [] }
for (const factor of factors) {
  const temp = temporary('ui')
  try {
    const size = scaled(factor)
    // Prepared profiles allow the same data for two versions of the app.
    const ready = process.env.NEXUS_STRESS_PROFILES
    if (ready) cpSync(join(ready, String(factor)), temp.dir, { recursive: true })
    else await seed(temp.dir, size)
    const start = performance.now()
    const { app, page, errors } = await launch(temp.dir)
    const row = {
      factor,
      langerChat: size.letters / 2,
      start: Math.round(performance.now() - start),
    }
    step('Stufe ' + factor + ' geöffnet')
    try {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Performance.enable')
      for (const [name, ready] of Object.entries(views)) {
        const times = []
        for (let i = 0; i < 5; i++) {
          await press(page, 'Neuer Auftrag', '.bench:not([hidden])')
          times.push(await press(page, name, ready))
        }
        row[name] = middle(times)
        step(name, row[name] + ' ms')
      }
      await press(page, 'Chats', views.Chats)
      const opened = []
      for (let i = 0; i < 3; i++) {
        if (i) await press(page, 'Neuer Chat', '.createChat')
        opened.push(await openRoom(page, await newestOf(page)))
      }
      row['Langen Chat öffnen'] = middle(opened)
      step('Langer Chat', row['Langen Chat öffnen'] + ' ms')
      row['Ein Zeichen tippen'] = middle(await typing(page))
      const open = await memory(app, cdp)
      row.domNodes = open.domNodes
      row.heapMiB = open.rendererHeapMiB
      row.rendererMiB = open.rendererMiB

      // Every second answer fails like a dropped connection.
      const sent = []
      const box = page.getByPlaceholder('Nachricht schreiben …')
      for (let i = 0; i < 6; i++) {
        const body = i % 2 ? 'Abbruch ' + i : 'Bitte antworten ' + i
        await box.fill(body)
        await page.waitForFunction(() =>
          Array.from(document.querySelectorAll('.conversation button')).some(
            (b) => b.textContent.trim() === 'Senden' && !b.disabled,
          ),
        )
        step('Senden ' + (i + 1))
        sent.push(await send(page, body, i % 2 === 1))
        step('Angezeigt nach ' + Math.round(sent.at(-1)) + ' ms')
        await page.waitForFunction(() => window.nexus.snapshot().then((s) => !s.active))
      }
      row['Senden bis Anzeige'] = middle(sent)
      await press(page, 'Neuer Auftrag', '.bench:not([hidden])')
      const left = await memory(app, cdp)
      row.heapDanachMiB = left.rendererHeapMiB
      row.knotenDanach = left.domNodes

      if (factor === factors[0]) {
        for (let i = 0; i <= rounds; i++) {
          if (i % 5 === 0) {
            await press(page, 'Neuer Auftrag', '.bench:not([hidden])')
            report.cycles.push({ rounds: i, ...(await memory(app, cdp)) })
          }
          if (i === rounds) break
          step('Durchlauf ' + (i + 1))
          for (const [name, ready] of Object.entries(views)) await press(page, name, ready)
          await press(page, 'Chats', views.Chats)
          await openRoom(page, await newestOf(page))
        }
      }
      assert.deepEqual(errors, [])
      report.views.push(row)
    } catch (e) {
      step(String(e))
      throw e
    } finally {
      const closing = performance.now()
      await app.close()
      step('Geschlossen nach ' + Math.round(performance.now() - closing) + ' ms')
    }
    if (factor === factors[0]) {
      // End the whole app in the middle of a request and start it with the same profile.
      for (let i = 0; i < 3; i++) {
        const { app, page, pid } = await launch(temp.dir)
        await press(page, 'Chats', views.Chats)
        await openRoom(page, await newestOf(page))
        await page.getByPlaceholder('Nachricht schreiben …').fill('Hängt ' + i)
        await page.getByRole('button', { name: 'Senden', exact: true }).click()
        await page.waitForFunction(() => window.nexus.snapshot().then((s) => !!s.active))
        const pids = await app.evaluate(({ app }) => app.getAppMetrics().map((p) => p.pid))
        step('Absturz ' + (i + 1))
        process.kill(pid, 'SIGKILL')
        await ended([pid, ...pids])
        const start = performance.now()
        const again = await launch(temp.dir)
        const ms = Math.round(performance.now() - start)
        const snapshot = await again.page.evaluate(() => window.nexus.snapshot())
        assert.equal(snapshot.active, null)
        await again.app.close()
        const h = new History(join(temp.dir, 'nexus.sqlite'))
        try {
          const saved = h.db
            .prepare(
              'SELECT d.state FROM deliveries d JOIN letters l ON l.id=d.message WHERE l.body=?',
            )
            .all('Hängt ' + i)
          assert.deepEqual(
            saved.map((r) => r.state),
            // One message without a mention goes to all four members.
            ['paused', 'paused', 'paused', 'paused'],
          )
          assert.equal(counts(h).tasks, size.tasks)
          report.restarts.push({ absturz: i + 1, neustartMs: ms, letters: counts(h).letters })
        } finally {
          h.close()
        }
      }
    }
  } finally {
    for (const pid of started) if (alive(pid)) process.kill(pid, 'SIGKILL')
    await ended([...started])
    started.clear()
    await temp.remove()
  }
}
console.table(report.views)
console.table(report.cycles)
console.table(report.restarts)
if (process.env.NEXUS_REPORT)
  writeFileSync(process.env.NEXUS_REPORT, JSON.stringify(report, null, 2))
// Views are removed from the page, so nodes and heap have to level off after warm-up.
const [, warm] = report.cycles
const last = report.cycles.at(-1)
assert.ok(last.domNodes < warm.domNodes * 1.5 + 500, 'DOM-Knoten wachsen')
assert.ok(last.rendererHeapMiB < warm.rendererHeapMiB * 1.5 + 5, 'Renderer-Heap wächst')
assert.ok(last.mainHeapMiB < warm.mainHeapMiB * 1.5 + 5, 'Heap im Hauptprozess wächst')
console.log('Stress UI OK')
