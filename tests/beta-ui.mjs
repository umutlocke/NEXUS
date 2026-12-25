import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-beta-ui-'))
const app = await _electron.launch({
  args: [
    '.',
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
})
try {
  const page = await app.firstWindow()
  const errors = []
  page.on('pageerror', () => errors.push('Rendererfehler'))
  page.setDefaultTimeout(15000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const panel = page.getByRole('dialog')
  await page.getByText('Woran möchtest du arbeiten?').waitFor()
  await page.evaluate(() =>
    window.nexus.editNote({ type: 'save', form: { title: 'Privater Test', body: 'VERTRAULICH' } }),
  )
  await click('Beta-Test')
  await panel.getByText('0 von 11 bewertet').waitFor()
  await panel.getByLabel('Start und Anmeldung').selectOption('Bestanden')
  await panel.getByLabel('Wissen und Suche').selectOption('Fehler')
  await panel.getByLabel('Aufgaben', { exact: true }).selectOption('Blockiert')
  await panel.getByText('3 von 11 bewertet').waitFor()
  if (process.env.BETA_PREVIEW) await page.screenshot({ path: process.env.BETA_PREVIEW })
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await page.reload()
  await click('Beta-Test')
  await panel.getByText('3 von 11 bewertet').waitFor()
  await click('Bericht ansehen')
  const preview = await panel.locator('pre').textContent()
  assert.match(preview, /Wissen und Suche \| Fehler/)
  assert.match(preview, /Aufgaben \| Blockiert/)
  assert.doesNotMatch(preview, /VERTRAULICH|Privater Test/)
  await page.evaluate(() => {
    HTMLAnchorElement.prototype.click = function () {
      window.betaDownload = { blob: this.href, file: this.download }
    }
    const original = URL.createObjectURL
    URL.createObjectURL = function (blob) {
      window.betaBlob = blob
      return original.call(URL, blob)
    }
  })
  await click('Bericht speichern')
  const download = await page.evaluate(async () => ({
    ...window.betaDownload,
    text: await window.betaBlob.text(),
  }))
  assert.equal(download.file, 'NEXUS-Betatest.md')
  assert.match(download.blob, /^blob:/)
  assert.equal(download.text, preview)
  await click('Zur Testliste')
  await panel.getByLabel('Wissen und Suche').selectOption('Offen')
  await panel.getByText('2 von 11 bewertet').waitFor()
  await click('Beta-Test schließen')
  await page.evaluate(() =>
    localStorage.setItem(
      Object.keys(localStorage).find((k) => k.startsWith('nexus.beta.')),
      '{',
    ),
  )
  await click('Beta-Test')
  await panel.getByRole('alert').waitFor()
  await panel.getByLabel('Start und Anmeldung').selectOption('Bestanden')
  await panel.getByRole('alert').waitFor({ state: 'hidden' })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(930, 660))
  await page.waitForFunction(() => window.innerWidth <= 930)
  assert.ok(
    await panel.evaluate(
      (d) => d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight + 1,
    ),
  )
  assert.deepEqual(errors, [])
  console.log('Beta UI OK')
} finally {
  await app.close()
}
