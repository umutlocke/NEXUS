import { enterComposer } from './enter-composer.mjs'
// Only run manually. Consumes subscription quotas on both signed-in accounts.
import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

if (!process.argv.includes('--use-quota'))
  throw Error('Kontingentverbrauch mit --use-quota bestätigen.')
const profile = await mkdtemp(join(tmpdir(), 'nexus-live-'))
const launch = () => _electron.launch({ args: ['.', '--smoke', '--user-data-dir=' + profile] })
const app = await launch()
let original
try {
  const page = await app.firstWindow()
  await enterComposer(page)
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1
  })
  await page.locator('.composer textarea').waitFor()
  await page.getByText('Wird geprüft …').first().waitFor({ state: 'hidden', timeout: 30000 })
  console.log(await page.locator('.flow').innerText())
  const start = page.getByText('Review starten')
  await page
    .locator('textarea')
    .fill('Was ist 13 mal 17? Antworte nur mit der Zahl. Keine Werkzeuge.')
  assert.ok(await start.isEnabled(), 'Beide Anmeldungen erforderlich.')
  await page.evaluate(() => {
    window.observedPreview = false
    new MutationObserver(() => {
      if (document.querySelector('.partial p')?.textContent) window.observedPreview = true
    }).observe(document.body, { subtree: true, childList: true })
  })
  await start.click()
  await page.locator('h3').waitFor()
  await page.waitForFunction(
    () => !document.querySelector('h3')?.textContent.includes('In Arbeit'),
    null,
    { timeout: 420000 },
  )
  console.log(await page.locator('h3').innerText(), await page.locator('.hint').allTextContents())
  console.log('Live-Vorschau sichtbar:', await page.evaluate(() => window.observedPreview))
  assert.equal(await page.locator('.partial').count(), 0)
  original = await page.locator('.msg:not(.partial) p').allTextContents()
  assert.equal(original.length, 3)
  assert.match(original[1], /221/)
  assert.ok(original[2].trim())
  assert.match(await page.locator('h3').innerText(), /Abgeschlossen/)
  console.log(
    'Review OK',
    original.map((x) => x.length),
  )
} finally {
  await app.close()
}

const restart = await launch()
try {
  const page = await restart.firstWindow()
  await page.locator('nav button').first().click()
  await page.locator('.msg').nth(2).waitFor()
  assert.deepEqual(await page.locator('.msg p').allTextContents(), original)
  console.log('Neustart OK')
} finally {
  await restart.close()
}
