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
if (!executablePath) {
  const { History } = await import('../dist/core/history.js')
  const db = new History(join(profile, 'nexus.sqlite'))
  const position = db.team.save({
    type: 'position',
    name: 'Test',
    unit: null,
    policy: { online: 'ask', review: 'allow', context: 'ask', contact: 'allow' },
  })
  db.team.save({
    type: 'agent',
    name: 'Ada',
    provider: 'codex',
    position,
    model: 'mini',
    instructions: '',
  })
  db.close()
}
const app = await _electron.launch({
  executablePath,
  args: [
    ...(executablePath ? [] : ['tests/project-host.cjs']),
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
  if (!executablePath) {
    await page.getByText('Agentenvorschlag', { exact: true }).click()
    await page.getByLabel('Dateiprofil').selectOption({ index: 1 })
    await page.getByLabel('Änderungsauftrag').fill('Kommentar ergänzen')
    await click('Vorschlag anfordern')
    await page
      .locator('.changes')
      .getByText(/Beispiel/)
      .first()
      .waitFor()
    assert.equal(await readFile(file, 'utf8'), 'alt\r\n')
    await click('Verwerfen')
  }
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
