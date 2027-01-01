// Prüft Warteschlange, Absturz mitten im Auftrag, Wiederaufnahme und Notstopp in der App.
import { _electron } from 'playwright'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
import { truly } from './truly.mjs'

const profile = mkdtempSync(join(tmpdir(), 'nexus-queue-ui-'))
const policy = { online: 'ask', review: 'allow', context: 'allow', contact: 'allow' }
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({ type: 'position', name: 'Technik', unit: null, policy })
const agent = db.team.save({
  type: 'agent',
  name: 'Atlas',
  position,
  provider: 'codex',
  model: '',
  instructions: '',
})
db.tasks.save({ form: { title: 'Karte Alpha', criteria: 'Prüfbar', subtasks: 'Eins\nZwei' } })
db.close()

const until = async (check, text) => {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 100))
  }
  assert.fail(text)
}
let app, page
async function open() {
  app = await _electron.launch({
    args: ['tests/queue-host.cjs', '--smoke', '--user-data-dir=' + profile],
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  await page.setViewportSize({ width: 930, height: 660 })
  await truly(page, async () => (await window.nexus.snapshot()).providers.codex.ready)
}
const calls = () => app.evaluate(() => calls.map((c) => c.prompt))
const answer = (index, text) => app.evaluate((_e, [i, t]) => calls[i].answer(t), [index, text])
const reply = (value) => app.evaluate((_e, v) => void (choice = v), value)
const start = (prompt) =>
  page.evaluate(
    (text) => window.nexus.start({ author: 'codex', mode: 'direct', prompt: text }),
    prompt,
  )
const queue = () => page.evaluate(async () => (await window.nexus.snapshot()).queue)
const states = async () => (await queue()).jobs.map((j) => j.kind + ' ' + j.state)
const panel = () => page.locator('.queuePanel')
async function showPanel() {
  await page.getByRole('button', { name: 'Leitstand', exact: true }).click()
  await panel().locator('summary').click()
}
try {
  await open()
  await start('Erster Auftrag')
  const room = await page.evaluate(
    (id) => window.nexus.createRoom({ title: 'Raum Beta', members: [id] }),
    agent,
  )
  const letter = { room, id: randomUUID(), targets: [agent], priority: 'normal', body: 'Hallo' }
  const post = () => page.evaluate((l) => window.nexus.post(l), letter)
  // While something runs, the question must not block the running call and offers the stop.
  await reply(0)
  await assert.rejects(post(), /nicht freigegeben/)
  const asked = await app.evaluate(() => asked.at(-1))
  assert.ok(!asked.sync)
  assert.deepEqual(asked.buttons, ['Abbrechen', 'Einmal erlauben', 'Notstopp'])
  await reply(1)
  await post()
  // Delivered twice, stored and queued once.
  await post()

  await page.getByRole('button', { name: 'Aufgaben', exact: true }).click()
  await page.getByRole('button', { name: /Karte Alpha/ }).click()
  await page.getByText('Startet nach den laufenden Aufträgen.').waitFor()
  await page.getByRole('button', { name: 'Plan starten' }).click()
  await page.getByText(/In der Warteschlange · Wartet auf einen freien Platz/).waitFor()
  await page.getByTitle('Aufgabe schließen').click()
  assert.deepEqual(await states(), ['Auftrag läuft', 'Chat wartet', 'Aufgabe wartet'])
  assert.equal((await calls()).length, 1)

  await showPanel()
  await panel().getByText('1 laufend · 2 wartend').waitFor()
  await panel().getByText('Chat · Raum Beta').waitFor()
  assert.ok(await panel().evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  if (process.env.NEXUS_PREVIEW) await page.screenshot({ path: process.env.NEXUS_PREVIEW })
  await panel().getByRole('button', { name: 'Warteschlange anhalten' }).click()
  await panel()
    .getByText(/angehalten/)
    .first()
    .waitFor()
  await answer(0, 'Antwort eins')
  await until(async () => (await states()).length === 2, 'Erster Auftrag endet nicht')
  assert.equal((await calls()).length, 1)
  await panel().getByRole('button', { name: 'Warteschlange fortsetzen' }).click()
  await until(async () => (await calls()).length === 2, 'Chat startet nicht')
  await answer(1, 'Chatantwort')
  await until(async () => (await calls()).length === 3, 'Aufgabe startet nicht')
  await answer(2, 'SCHRITT-EINS')
  await until(async () => (await calls()).length === 4, 'Zweiter Schritt startet nicht')
  await start('Wartet beim Absturz')

  // A crash in the middle of a call with another job waiting.
  const main = await app.evaluate(() => process.pid)
  process.kill(main, 'SIGKILL')
  await until(() => {
    try {
      process.kill(main, 0)
      return false
    } catch {
      return true
    }
  }, 'NEXUS läuft noch')
  await open()
  await new Promise((r) => setTimeout(r, 500))
  assert.deepEqual(await calls(), [])
  assert.deepEqual((await states()).sort(), ['Aufgabe pausiert', 'Auftrag pausiert'])
  await showPanel()
  await panel()
    .getByText(/während der Ausführung beendet/)
    .waitFor()
  await reply(0)
  await panel()
    .getByRole('button', { name: /Karte Alpha.*fortsetzen/ })
    .click()
  await panel().getByRole('alert').filter({ hasText: 'abgelehnt' }).waitFor()
  assert.match(await app.evaluate(() => asked.at(-1).detail), /kann bereits Kontingent verbraucht/)
  assert.deepEqual(await calls(), [])
  await reply(1)
  await panel()
    .getByRole('button', { name: /Karte Alpha.*fortsetzen/ })
    .click()
  await until(async () => (await calls()).length === 1, 'Fortsetzung startet nicht')
  assert.equal(JSON.parse((await calls())[0]).schritt, 'Zwei')
  await panel()
    .getByRole('button', { name: /Wartet beim Absturz.*fortsetzen/ })
    .click()
  await until(async () => (await states()).includes('Auftrag wartet'), 'Nicht eingereiht')

  // The emergency stop from inside the question ends everything and starts nothing.
  await reply(2)
  await assert.rejects(start('Dritter'), /nicht freigegeben/)
  await until(async () => (await states()).every((s) => s.endsWith('pausiert')), 'Läuft weiter')
  assert.equal((await calls()).length, 1)
  await panel()
    .getByRole('button', { name: /Karte Alpha.*fortsetzen/ })
    .click()
  await panel().getByRole('alert').filter({ hasText: 'Notstopp aktiv' }).waitFor()
  await reply(1)
  await page.getByRole('button', { name: 'Notstopp aufheben' }).click()
  await page.getByRole('button', { name: 'Notstopp aufheben' }).waitFor({ state: 'detached' })
  await new Promise((r) => setTimeout(r, 300))
  assert.equal((await calls()).length, 1)

  await panel().getByRole('spinbutton', { name: 'Gleichzeitige Aufträge' }).fill('2')
  await panel().getByRole('button', { name: 'Übernehmen' }).click()
  await panel().getByRole('status').waitFor()
  assert.equal((await queue()).settings.parallel, 2)
  for (const bad of [
    { type: 'settings', parallel: 99 },
    { type: 'run' },
    { type: 'cancel', id: 'x' },
  ])
    await assert.rejects(page.evaluate((a) => window.nexus.queueAction(a), bad))
  await panel()
    .getByRole('button', { name: /Wartet beim Absturz.*entfernen/ })
    .click()
  await until(async () => (await states()).length === 1, 'Eintrag bleibt')
  await truly(page, async () => (await window.nexus.snapshot()).providers.codex.ready)
  await panel()
    .getByRole('button', { name: /Karte Alpha.*fortsetzen/ })
    .click()
  await start('Zugleich')
  await until(async () => (await calls()).length === 3, 'Nicht parallel')
  await start('Wartet beim Beenden')

  // The user can queue from the interface while others work. A waiting run shows no foreign progress.
  await page.getByRole('button', { name: 'Neuer Auftrag', exact: true }).first().click()
  const bench = page.locator('.bench')
  await bench.getByRole('button', { name: 'Direkt', exact: true }).click()
  await bench.locator('#brief').fill('Aus der Oberfläche')
  await bench.getByRole('button', { name: 'Senden', exact: true }).click()
  await page.getByText(/In der Warteschlange · /).waitFor()
  assert.equal(await page.getByText('arbeitet …').count(), 0)
  await page.getByRole('button', { name: 'Chats', exact: true }).click()
  await page.getByRole('button', { name: /Raum Beta/ }).click()
  await page.getByPlaceholder('Nachricht schreiben …').fill('@Atlas Bitte warten')
  await page.getByRole('button', { name: 'Senden', exact: true }).click()
  await until(async () => (await states()).includes('Chat wartet'), 'Chat nicht eingereiht')
  assert.equal((await calls()).length, 3)

  // Closing pauses the work and does not start the waiting job.
  await app.close()
  await open()
  assert.deepEqual((await states()).sort(), [
    'Aufgabe pausiert',
    'Auftrag pausiert',
    'Auftrag pausiert',
    'Auftrag pausiert',
    'Chat pausiert',
  ])
  assert.deepEqual(await calls(), [])
  console.log('M07 UI OK')
} finally {
  await app?.close().catch(() => {})
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  } catch {
    console.warn('Testprofil noch in Benutzung: ' + profile)
  }
}
