import { enterComposer } from './enter-composer.mjs'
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
  await enterComposer(page)
  const errors = []
  page.on('pageerror', () => errors.push('Rendererfehler'))
  page.setDefaultTimeout(15000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const panel = page.getByRole('dialog')
  await page.locator('.composer textarea').waitFor()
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
  await click('Berichte vergleichen')
  const upload = (side, text) =>
    panel.locator('input[aria-label="Datei ' + side + '"]').setInputFiles({
      name: 'Privater Name.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(text),
    })
  const second = preview.replace(
    '| Wissen und Suche | Fehler |',
    '| Wissen und Suche | Bestanden |',
  )
  await upload('B', second)
  const table = panel.getByRole('table')
  await table.getByText('Wissen und Suche').waitFor()
  assert.equal(await table.locator('tbody tr').count(), 11)
  assert.equal(await table.locator('tbody th').first().textContent(), 'Wissen und Suche')
  await panel.getByText('1 von 11 gemeinsam bestanden').waitFor()
  if (process.env.BETA_COMPARE) await page.screenshot({ path: process.env.BETA_COMPARE })
  await click('Abweichungen · 1')
  assert.equal(await table.locator('tbody tr').count(), 1)
  await click('Fehler und Blockaden · 2')
  assert.equal(await table.locator('tbody tr').count(), 2)
  const checkFile = async (name, filename) => {
    const text = await panel.locator('pre').innerText()
    await click(name)
    const result = await page.evaluate(async () => [
      window.betaDownload.file,
      await window.betaBlob.text(),
    ])
    assert.equal(result[0], filename)
    assert.equal(result[1].trimEnd(), text.trimEnd())
    assert.doesNotMatch(text, /VERTRAULICH|Privater Name|Privater Test/)
    await click('Zum Vergleich')
    assert.equal(await table.locator('tbody tr').count(), 2)
    return text
  }
  await click('Entwurf für Wissen und Suche')
  const issue = await checkFile('Entwurf speichern', 'NEXUS-Entwurf-notes.md')
  assert.match(issue, /Auf Rechner B/)
  assert.doesNotMatch(issue, /Aufgaben|Blockiert/)
  await click('Prüfplan ansehen')
  const plan = await checkFile('Prüfplan speichern', 'NEXUS-Vergleich.md')
  assert.match(plan, /Gruppenchat/)
  assert.match(plan, /1 von 11 gemeinsam bestanden/)
  await upload('B', second + 'VERTRAULICH')
  await panel.getByRole('alert').waitFor()
  assert.equal(await table.count(), 0)
  assert.doesNotMatch(await panel.innerText(), /VERTRAULICH|Privater Name/)
  const older = preview.replace(/^\d+\.\d+\.\d+[^ ]*/m, '0.8.0')
  await upload('B', older)
  await panel.getByText(/Unterschiedliche Versionen/).waitFor()
  await upload('A', older)
  await panel.getByText(/Beide Berichte sind identisch/).waitFor()
  await click('Abweichungen · 0')
  await panel.getByText(/Keine Treffer/).waitFor()
  await click('Lokale Liste')
  await panel.getByText(/Unterschiedliche Versionen/).waitFor()
  await click('Zur Testliste')
  await panel.getByText('3 von 11 bewertet').waitFor()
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
