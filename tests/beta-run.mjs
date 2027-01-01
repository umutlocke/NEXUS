import { enterComposer } from './enter-composer.mjs'
// Standardweg ohne Modellaufrufe. Der Live-Modus kostet Kontingent.
import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
if (args.length && (args.length !== 1 || args[0] !== '--use-quota'))
  throw Error('Erwartet keine Argumente oder --use-quota')
const live = args.length === 1
const profile = await mkdtemp(join(tmpdir(), 'nexus-beta-'))
const launch = () =>
  _electron.launch({
    args: [
      ...(live ? ['.'] : ['tests/beta-host.cjs', '--beta-node=' + process.execPath]),
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
const read = (page) =>
  page.evaluate(async () => {
    const api = window.nexus
    const { runs, active, preview } = await api.snapshot()
    const messages = await Promise.all(runs.map((run) => api.messages(run.id)))
    return { runs, active, preview, messages }
  })
let before
const app = await launch()
try {
  const page = await app.firstWindow()
  await enterComposer(page)
  page.setDefaultTimeout(25000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.locator('.composer textarea').waitFor()
  await page.getByText('Wird geprüft …').first().waitFor({ state: 'hidden', timeout: 35000 })
  const providers = await page.evaluate(async () => (await window.nexus.snapshot()).providers)
  for (const p of ['codex', 'claude']) {
    assert.ok(providers[p].ready, p + ' nicht bereit')
    assert.equal(providers[p].label === 'Offline-Test', !live)
  }
  const input = page.locator('.composer textarea')
  // Aufträge ohne Profil fragen vor dem Start. Ohne Zustimmung darf nichts laufen.
  const answer = (choice) =>
    app.evaluate(({ dialog }, value) => {
      dialog.showMessageBoxSync = (_window, options) => {
        globalThis.freigabe = options.detail
        return value
      }
    }, choice)
  await answer(0)
  await click('Direkt')
  await page.getByText(/Rückfrage vor dem Start · Internetzugriff/).waitFor()
  await input.fill('Nicht senden')
  await click('Senden')
  await page.getByText(/Auftrag nicht freigegeben/).waitFor()
  assert.equal((await read(page)).runs.length, 0)
  assert.match(await app.evaluate(() => globalThis.freigabe), /Ohne Profil · codex · CLI-Standard/)
  console.log('Ablehnung ohne Profil OK')
  await answer(1)
  const ask = async (review) => {
    await click(review ? 'Review' : 'Direkt')
    await input.fill('Berechne 13 mal 17. Antworte nur mit der Zahl. Keine Werkzeuge.')
    await click(review ? 'Review starten' : 'Senden')
    await page
      .locator('h3')
      .filter({ hasText: /Abgeschlossen|Fehler|Gestoppt/ })
      .waitFor({ timeout: 420000 })
    const { runs, messages } = await read(page)
    assert.equal(runs[0].state, 'done', runs[0].error)
    assert.deepEqual(
      messages[0].map((m) => m.sender),
      review ? ['user', 'codex', 'claude'] : ['user', 'codex'],
    )
    assert.ok(/\b221\b/.test(messages[0][1].body))
    if (review) assert.ok(messages[0][2].body.trim())
    await page.locator('aside').getByRole('button', { name: 'Neuer Auftrag' }).click()
    console.log(review ? 'Review OK' : 'Direkt OK')
  }
  await ask(false)
  await ask(true)
  await click('Direkt')
  await click('Anbieter wechseln')
  await input.fill(
    'Abbruchprobe. Schreibe 80 nummerierte Zeilen mit je einem kurzen Satz über Farben. Keine Werkzeuge.',
  )
  await click('Senden')
  await page
    .locator('.partial p, h3:has-text("Fehler"), h3:has-text("Abgeschlossen")')
    .first()
    .waitFor({ timeout: 210000 })
  assert.ok(
    await page.locator('.partial p').isVisible(),
    'Kein laufender Stream für die Abbruchprobe',
  )
  await click('Auftrag stoppen')
  await page.getByText('Direkt · Gestoppt', { exact: true }).waitFor({ timeout: 10000 })
  before = await read(page)
  assert.equal(before.active, null)
  assert.equal(before.preview, '')
  assert.deepEqual(
    before.runs.map((r) => r.state),
    ['stopped', 'done', 'done'],
  )
  assert.deepEqual(
    before.messages[0].map((m) => m.sender),
    ['user'],
  )
  console.log('Stopp im laufenden Stream OK')
  if (!live) {
    await page.locator('aside .new').click()
    await click('Anbieter wechseln')
    await input.fill('Ausfallprobe')
    await click('Senden')
    await page.getByText('Direkt · Fehler', { exact: true }).waitFor()
    await page.getByText('Testanbieter nicht erreichbar', { exact: true }).waitFor()
    await page.locator('aside .new').click()
    await ask(false)
    before = await read(page)
    assert.deepEqual(
      before.runs.map((r) => r.state),
      ['done', 'failed', 'stopped', 'done', 'done'],
    )
    console.log('Wiederanlauf nach Fehler OK')
  }
} finally {
  await app.close()
}
const restart = await launch()
try {
  const page = await restart.firstWindow()
  await page.locator('.composer textarea').waitFor()
  const after = await read(page)
  assert.ok(JSON.stringify(after) === JSON.stringify(before), 'Historie nach Neustart verändert')
  console.log(live ? 'Live-Neustart OK' : 'Offline-Neustart OK')
} finally {
  await restart.close()
}
