import { _electron } from 'playwright'
import { enterComposer } from './enter-composer.mjs'
import { randomUUID } from 'node:crypto'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'

const profile = await mkdtemp(join(tmpdir(), 'nexus-dashboard-'))
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Planung',
  unit: null,
  policy: { online: 'deny', contact: 'deny', review: 'deny', context: 'deny' },
})
const agents = ['Atlas', 'Nova', 'Orion'].map((name) =>
  db.team.save({ type: 'agent', name, position, model: '', instructions: '', provider: 'codex' }),
)
db.team.save({ type: 'state', id: agents[2], state: 'inactive' })
for (const [title, state, progress] of [
  ['Abnahmekriterien festlegen', 'Abgeschlossen', 100],
  ['Testplan erstellen', 'In Bearbeitung', 55],
  ['Installation testen', 'Geplant', 0],
  ['Zugriff klären', 'Blockiert', 20],
]) {
  db.tasks.save({
    form: { title, state, progress, result: 'Test', criteria: 'Test', accepted: true },
  })
}
const t = db.tasks.save({
  form: {
    title: 'Dokumentation prüfen',
    state: 'Wartet auf Benutzer',
    criteria: 'Korrekt',
    result: 'Bericht',
    priority: 'Hoch',
  },
})
db.tasks.record(
  { ...t, readyForApproval: true, meter: { calls: 2, ms: 2860, tokens: 3840 } },
  'Fertig',
)
const [atlas, nova] = db.team.list().agents
const room = db.bus.create('Projektplanung', [atlas, nova])
db.bus.create('Weiterer Chat', [atlas])
const task = randomUUID()
db.bus.post({
  room,
  id: task,
  targets: [atlas.id],
  body: 'Interner Beispieltext',
  priority: 'normal',
})
db.bus.complete(db.bus.claim(task), atlas, 'Weitergeben', [nova.id])
db.bus.complete(db.bus.claim(task), nova, 'Test abgeschlossen')
db.close()
const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
const app = await _electron.launch({
  executablePath,
  args: [
    ...(executablePath ? [] : ['.']),
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
  timeout: 35000,
})
try {
  const page = await app.firstWindow()
  if (executablePath) assert.ok(await app.evaluate(({ app }) => app.isPackaged))
  page.setDefaultTimeout(20000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const dash = page.getByRole('region', { name: 'Leitstand' })
  const draft = page.locator('.composer textarea')
  await enterComposer(page)
  await draft.fill('Angefangener Entwurf')
  await click('Leitstand')
  await dash.getByText('Dokumentation prüfen').waitFor()
  const totals = () => dash.locator('.dashStats strong').allTextContents()
  assert.deepEqual(await totals(), ['5', '1', '1', '1', '1'])
  assert.equal(await dash.locator('.dashTeam').innerText(), '2 aktive Profile · 2 mit Position')
  assert.deepEqual(await dash.locator('dd').allTextContents(), [
    '2',
    '2,86 s',
    '3.840',
    'Unbekannt',
  ])
  await dash.getByText('3 Nachrichten · 0 Zustellprobleme').waitFor()
  assert.equal(await dash.locator('.dashMap line').count(), 3)
  assert.equal(await dash.getByText('Interner Beispieltext').count(), 0)
  if (process.env.DASH_PREVIEW)
    await page.screenshot({ path: process.env.DASH_PREVIEW, scale: 'css' })
  await dash.getByText('Projektplanung').click()
  await page.locator('.roomTitle h3').filter({ hasText: 'Projektplanung' }).waitFor()
  await page.getByText('Interner Beispieltext', { exact: true }).waitFor()
  await click('Leitstand')
  await dash.getByRole('button', { name: /Entscheidungen/ }).click()
  assert.equal(
    await dash.getByRole('group', { name: 'Aufgabenliste' }).locator('.dashTask').count(),
    1,
  )
  await dash.getByText('Dokumentation prüfen').click()
  const title = page.getByLabel('Titel', { exact: true })
  await page.getByRole('heading', { name: 'Aufgabe bearbeiten' }).waitFor()
  await title.waitFor()
  assert.equal(await title.inputValue(), 'Dokumentation prüfen')
  await page.getByTitle('Aufgabe schließen').click()
  await click('Leitstand')
  await page.evaluate(() =>
    window.nexus.saveTask({ form: { title: 'Live aktualisiert', state: 'Blockiert' } }),
  )
  await dash.getByText('Live aktualisiert').waitFor()
  assert.deepEqual(await totals(), ['6', '1', '1', '2', '1'])
  await page.getByTitle('Darstellung wechseln').click()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(930, 660))
  await page.waitForFunction(() => window.innerWidth <= 930)
  assert.ok(await dash.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  if (process.env.DASH_SMALL) await page.screenshot({ path: process.env.DASH_SMALL })
  await click('Zum Graph')
  await page.locator('.network').waitFor()
  await click('Neuer Auftrag')
  assert.equal(await draft.inputValue(), 'Angefangener Entwurf')
  assert.deepEqual(await page.evaluate(async () => (await window.nexus.snapshot()).runs), [])
  assert.deepEqual(errors, [])
  console.log('Dashboard, Filter, Aufgabenwechsel und Live-Aktualisierung OK')
} finally {
  await app.close()
}
