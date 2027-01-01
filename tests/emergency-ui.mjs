// Echte Leerlaufprozesse statt Modellaufrufen. Prüft Notstopp, Neustart und Absturz.
import { _electron } from 'playwright'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { truly } from './truly.mjs'

const profile = mkdtempSync(join(tmpdir(), 'nexus-emergency-ui-'))
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const until = async (check, text) => {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 100))
  }
  assert.fail(text)
}
// The idle process starts a second one and writes its id here.
const note = join(profile, 'nachkomme.txt')
const descendant = async () => {
  await until(() => existsSync(note) && Number(readFileSync(note)), 'Kein Nachkomme')
  return Number(readFileSync(note))
}
const recorded = () => {
  const db = new DatabaseSync(join(profile, 'nexus.sqlite'), { readOnly: true })
  try {
    return db.prepare('SELECT pid,until,alive FROM processes').all()
  } finally {
    db.close()
  }
}
const open = async () => {
  const app = await _electron.launch({
    args: ['tests/emergency-host.cjs', '--smoke', '--user-data-dir=' + profile],
    env: { ...process.env, NEXUS_TEST_NODE: process.execPath, NEXUS_TEST_PID: note },
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  await page.setViewportSize({ width: 930, height: 660 })
  return { app, page }
}
const answer = (app, value) =>
  app.evaluate(({ dialog }, choice) => {
    dialog.showMessageBoxSync = (_win, options) => {
      globalThis.asked = options
      return choice
    }
  }, value)
const start = (page, prompt) =>
  page.evaluate(
    (text) => window.nexus.start({ author: 'codex', mode: 'direct', prompt: text }),
    prompt,
  )
const state = (page) => page.evaluate(async () => (await window.nexus.snapshot()).emergency)
const ready = (page) =>
  truly(page, async () => (await window.nexus.snapshot()).providers.codex.ready)
const bystander = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' })
let current
let orphan
try {
  current = await open()
  let { app, page } = current
  await ready(page)
  const terminal = randomUUID()
  await page.evaluate(async (id) => {
    const { names } = await window.nexus.shells()
    await window.nexus.terminal({ type: 'open', id, shell: names[0] })
  }, terminal)
  // Without a profile NEXUS asks first. A real dialog would wait for somebody to click.
  await answer(app, 1)
  await start(page, 'Langer Auftrag')
  assert.match(await app.evaluate(() => globalThis.asked.message), /erlauben/)
  await until(() => recorded().length === 1, 'Prozess nicht erfasst')
  const [{ pid }] = recorded()
  const tool = await descendant()

  // The shortcut also has to work while a dialog covers the page.
  await page.getByRole('button', { name: 'Beta-Test' }).click()
  // Playwright keys bypass the main process, so Electron sends this one.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({
      type: 'keyDown',
      keyCode: 'X',
      modifiers: ['control', 'shift'],
    }),
  )
  await until(() => !alive(pid) && !alive(tool), 'Prozess läuft nach dem Notstopp weiter')
  rmSync(note)
  assert.ok(alive(bystander.pid))
  await page.getByRole('button', { name: 'Beta-Test schließen' }).click()
  const bar = page.getByRole('region', { name: 'Notstopp und Prozesse' })
  await bar.getByText(/Unterbrochen · Auftrag „Langer Auftrag“/).waitFor()
  await bar.getByText(/1 eigenes Terminal läuft weiter/).waitFor()
  await page.evaluate(
    (id) => window.nexus.terminal({ type: 'write', id, data: 'echo ok\r' }),
    terminal,
  )
  assert.equal(
    await page.evaluate(async () => (await window.nexus.snapshot()).runs[0].state),
    'stopped',
  )
  await assert.rejects(start(page, 'Zweiter Auftrag'), /Notstopp aktiv/)
  await assert.rejects(
    page.evaluate(() => window.nexus.refresh()),
    /Notstopp aktiv/,
  )
  await assert.rejects(
    page.evaluate((id) => window.nexus.gitFetch(id), randomUUID()),
    /Notstopp aktiv/,
  )
  assert.equal(await page.evaluate(async () => (await window.nexus.snapshot()).runs.length), 1)
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  if (process.env.NEXUS_PREVIEW) await page.screenshot({ path: process.env.NEXUS_PREVIEW })
  await app.close()

  // The lock survives a restart and needs an explicit release.
  current = await open()
  ;({ app, page } = current)
  const release = page.getByRole('button', { name: 'Notstopp aufheben' })
  await release.waitFor()
  await assert.rejects(start(page, 'Nach Neustart'), /Notstopp aktiv/)
  await answer(app, 0)
  await release.click()
  await until(() => app.evaluate(() => !!globalThis.asked), 'Keine Rückfrage')
  assert.ok((await state(page)).since)
  await answer(app, 1)
  await release.click()
  await release.waitFor({ state: 'detached' })
  await ready(page)

  // Windows refuses to end the tree. NEXUS ends the tool itself.
  await app.evaluate(() => (globalThis.refuse = true))
  await start(page, 'Auftrag bei verweigertem taskkill')
  const stubborn = (orphan = await descendant())
  await page.evaluate(() => window.nexus.halt())
  await until(() => !alive(stubborn), 'Unterprozess läuft trotz Notstopp weiter')
  await until(() => !recorded().length, 'Einträge bleiben zurück')
  assert.deepEqual((await state(page)).left, [])
  rmSync(note)
  await app.evaluate(() => (globalThis.refuse = false))
  await release.click()
  await release.waitFor({ state: 'detached' })
  await ready(page)

  // A program ends and leaves something running. NEXUS says so and ends it on request only.
  await start(page, 'Programm endet')
  const stray = (orphan = await descendant())
  await page.getByText('1 Prozess nach dem Auftrag noch aktiv').waitFor()
  await page.getByText('PID ' + stray).waitFor()
  assert.ok(alive(stray))
  if (process.env.NEXUS_PREVIEW) await page.screenshot({ path: process.env.NEXUS_PREVIEW })
  await page.getByRole('button', { name: 'Beenden …' }).click()
  await until(() => !alive(stray), 'Zurückgelassener Prozess läuft weiter')
  await page.getByText(/nach dem Auftrag noch aktiv/).waitFor({ state: 'detached' })
  rmSync(note)

  // A crash leaves the process behind. NEXUS finds it and ends it on request only.
  await start(page, 'Auftrag vor Absturz')
  await until(() => recorded().length >= 1, 'Prozess nicht erfasst')
  orphan = await descendant()
  // The record has to be newer than the descendant.
  await until(() => recorded()[0].alive > recorded()[0].until + 2000, 'Kein Lebenszeichen')
  // app.process() can be a shell around Electron.
  const main = await app.evaluate(() => process.pid)
  process.kill(main, 'SIGKILL')
  await until(() => !alive(main), 'NEXUS läuft noch')
  current = undefined
  assert.ok(alive(orphan), 'Der Test braucht einen übrig gebliebenen Prozess')
  current = await open()
  ;({ app, page } = current)
  await page.getByText('1 Prozess aus einer früheren Sitzung aktiv').waitFor()
  await page.getByText('PID ' + orphan).waitFor()
  await answer(app, 0)
  await page.getByRole('button', { name: 'Beenden …' }).click()
  await until(() => app.evaluate(() => !!globalThis.asked), 'Keine Rückfrage')
  assert.ok(alive(orphan))
  await answer(app, 1)
  await page.getByRole('button', { name: 'Beenden …' }).click()
  await until(() => !alive(orphan), 'Früherer Prozess läuft weiter')
  await page.getByText(/aus einer früheren Sitzung/).waitFor({ state: 'detached' })
  assert.ok(alive(bystander.pid))
  assert.deepEqual(recorded(), [])
  console.log('M05 UI OK')
} finally {
  bystander.kill()
  if (orphan && alive(orphan)) process.kill(orphan)
  await current?.app.close().catch(() => {})
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  } catch {
    console.warn('Testprofil noch in Benutzung: ' + profile)
  }
}
