import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-vault-'))
const app = await _electron.launch({
  args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
})
try {
  const page = await app.firstWindow()
  await enterComposer(page)
  page.setDefaultTimeout(10000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Obsidian')
  assert.ok(await page.getByLabel('Markdown-Datei').isDisabled())
  await page.getByRole('dialog').getByText('Abbrechen').click()
  await page.getByText('Direkt', { exact: true }).click()
  await page.getByLabel('Anbieter für den Entwurf').selectOption('ollama')
  await click('Obsidian')
  await page.getByLabel('Markdown-Datei').setInputFiles({
    name: 'Versteckt.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('Harmlos \u202egedreht'),
  })
  await page.getByRole('alert').getByText('unsichtbare Steuerzeichen').waitFor()
  assert.equal(await page.getByLabel('Notizausschnitt').inputValue(), '')
  await page
    .getByLabel('Markdown-Datei')
    .setInputFiles({ name: 'Note.md', mimeType: 'text/markdown', buffer: Buffer.from('Test') })
  await page.getByRole('button', { name: 'Ausschnitt übernehmen' }).click()
  await page.getByLabel('Anbieter für den Entwurf').selectOption('codex')
  await click('Obsidian · 4 Zeichen')
  assert.ok(await page.getByRole('button', { name: 'Ausschnitt übernehmen' }).isDisabled())
  await click('Notiz entfernen')
  await page.getByRole('button', { name: 'Obsidian', exact: true }).waitFor()
  console.log('Vault UI OK')
} finally {
  await app.close()
}
