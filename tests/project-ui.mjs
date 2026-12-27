import { _electron } from 'playwright'
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-project-ui-'))
const root = join(profile, 'sample')
await mkdir(join(root, 'src'), { recursive: true })
const file = join(root, 'src', 'demo.ts')
await writeFile(file, 'alt\r\n')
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
  await app.evaluate(({ dialog }, root) => {
    dialog.showOpenDialogSync = () => [root]
    dialog.showMessageBoxSync = () => 1
  }, root)
  const page = await app.firstWindow()
  page.setDefaultTimeout(18000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Projekte')
  await click('Ordner öffnen')
  await click('src')
  await click('demo.ts')
  const editor = page.getByLabel('Dateiinhalt')
  assert.ok(!(await editor.isEditable()))
  await click('Bearbeiten erlauben')
  await click('Sperren')
  await click('Bearbeiten erlauben')
  await page.getByText('Sperren', { exact: true }).waitFor()
  await editor.fill('neu\n')
  await click('Vergleichen')
  assert.equal(await readFile(file, 'utf8'), 'alt\r\n')
  await click('Änderungen speichern')
  await page.getByText('Rückgängig', { exact: true }).waitFor()
  assert.equal(await readFile(file, 'utf8'), 'neu\r\n')
  await click('Rückgängig')
  await page.getByText('Rückgängig', { exact: true }).waitFor({ state: 'hidden' })
  assert.equal(await readFile(file, 'utf8'), 'alt\r\n')
  await editor.fill('Entwurf')
  await writeFile(file, 'extern')
  await click('Vergleichen')
  await click('Änderungen speichern')
  await page.getByText(/extern geändert/).waitFor()
  assert.equal(await readFile(file, 'utf8'), 'extern')
  await click('Weiter bearbeiten')
  assert.equal(await editor.inputValue(), 'Entwurf')
  await click('Verwerfen')
  await page.getByLabel('Neuer Dateiname').fill('neu.md')
  await click('Anlegen')
  await page.getByRole('button', { name: 'neu.md', exact: true }).waitFor()
  assert.equal(await readFile(join(root, 'src', 'neu.md'), 'utf8'), '')
  await click('Vergessen')
  await page.getByText('Lokales Projekt öffnen').waitFor()
  assert.equal(await readFile(file, 'utf8'), 'extern')
  console.log('Explorer, Rechte, CRLF, Vorschau, Speichern, Rücknahme, Konflikt und Anlage OK')
} finally {
  await app.close()
}
