import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-review-'))
const app = await _electron.launch({
  args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
})
try {
  const page = await app.firstWindow()
  await enterComposer(page)
  page.setDefaultTimeout(12000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.setViewportSize({ width: 930, height: 660 })
  await click('Review')
  const author = page.getByLabel('Anbieter für den Entwurf')
  const reviewer = page.getByLabel('Anbieter für die Prüfung')
  await reviewer.selectOption('ollama')
  assert.equal(await reviewer.locator('option[value="openai"]').count(), 0)
  assert.equal(await reviewer.locator('option[value="claude"]').isDisabled(), true)
  await click('Rollen tauschen')
  assert.equal(await author.inputValue(), 'ollama')
  assert.equal(await reviewer.inputValue(), 'codex')
  assert.ok(await page.getByRole('button', { name: 'Review starten', exact: true }).isDisabled())
  await reviewer.selectOption('studio')
  assert.equal(await reviewer.inputValue(), 'studio')
  console.log('K07 Auswahl und Rollenwechsel OK')
} finally {
  await app.close()
}
