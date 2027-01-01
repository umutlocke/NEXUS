import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
const profile = await mkdtemp(join(tmpdir(), 'nexus-capabilities-'))
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Planung',
  unit: null,
  policy: {
    online: 'allow',
    review: 'allow',
    contact: 'allow',
    context: 'allow',
    delegation: 'allow',
  },
})
const id = db.team.save({
  type: 'agent',
  name: 'Atlas',
  position,
  model: 'old-id',
  instructions: '',
  provider: 'codex',
})
db.close()
const app = await _electron.launch({
  args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.setViewportSize({ width: 930, height: 660 })
  await enterComposer(page)
  await click('Verbindungen')
  const panel = page.getByLabel('Anbieterfähigkeiten')
  for (const entry of await panel.locator('summary').all()) await entry.click()
  await panel.getByText('Nur CLI-Standard').waitFor()
  const summary = await panel.innerText()
  for (const value of [
    'Denkstufen · high',
    'Anmeldung unbestätigt',
    'mini · aus, an',
    'local · Standard',
    'API-Schlüssel derzeit deaktiviert',
  ])
    assert.ok(summary.includes(value), summary)
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth))
  const profileOption = page.getByLabel('Profil für Codex').locator('option[value="' + id + '"]')
  assert.ok(await profileOption.isDisabled())
  await click('Verbindungen prüfen')
  await panel.getByText(/Manuelle Kennung/).waitFor()
  assert.ok(await profileOption.isEnabled())
  await click('Verbindungen')
  await page.getByLabel('Profil für Codex').selectOption(id)
  await page.getByText('old-id', { exact: true }).first().waitFor()
  await click('Agenten verwalten')
  const atlas = page.locator('.teamRow').filter({ hasText: 'Atlas' })
  await atlas.click()
  const model = page.getByLabel('Modellkennung', { exact: true })
  await model.fill('v2')
  await click('Modelländerung verwerfen')
  assert.equal(await model.inputValue(), 'old-id')
  await model.fill('v2')
  await page.getByLabel('Modellwechsel bestätigen').check()
  await click('Profil speichern')
  await page.getByText('Profil gespeichert.', { exact: true }).waitFor()
  await atlas.click()
  await click('Vorheriges Modell wieder einsetzen')
  assert.equal(await model.inputValue(), 'old-id')
  await page.getByLabel('Modellwechsel bestätigen').check()
  await click('Profil speichern')
  await page.getByText('Profil gespeichert.', { exact: true }).waitFor()
  await page.getByTitle('Schließen', { exact: true }).click()
  await click('Aufgaben')
  await click('Neue Aufgabe')
  await page.getByLabel('Automatische Modellwahl').check()
  const entry = page.locator('.routeOptions').getByRole('checkbox', { name: /Atlas/ })
  assert.ok(await entry.isDisabled())
  await page.getByLabel('Nur lokal').uncheck()
  await entry.check()
  await page.getByLabel(/Denkstufe anpassen · high/).check()
  await page.getByLabel('Nur lokal').check()
  assert.ok(await page.getByLabel(/Denkstufe anpassen · high/).isDisabled())
  console.log('K01 UI OK')
} finally {
  await app.close()
}
