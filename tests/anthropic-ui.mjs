import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const profile = mkdtempSync(join(tmpdir(), 'nexus-api-'))
async function test(restart) {
  const app = await _electron.launch({
    args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
  })
  try {
    const page = await app.firstWindow()
    await enterComposer(page)
    page.setDefaultTimeout(12000)
    const button = (name) => page.getByRole('button', { name, exact: true })
    await button('Verbindungen').click()
    const on = button('Anthropic API aktivieren')
    const off = button('Anthropic API deaktivieren')
    await on.waitFor()
    if (restart) return
    const answer = (choice) =>
      app.evaluate(({ clipboard, dialog }, id) => {
        clipboard.readText = async () => 'sk-ant-' + 'Test0'.repeat(8)
        clipboard.clear = () => {}
        dialog.showMessageBoxSync = () => id
      }, choice)
    await answer(1)
    await button('Anthropic API aus Zwischenablage übernehmen').click()
    await button('Anthropic API entfernen').waitFor()
    await answer(0)
    await on.click()
    await on.waitFor()
    await answer(1)
    await on.click()
    await off.waitFor()
    assert.ok(!(await page.locator('body').innerText()).includes('Test0Test0'))
    await button('OpenAI API aktivieren').waitFor()
    await off.click()
    await on.click()
    await off.waitFor()
    await button('Verbindungen').click()
    await page.getByLabel('Anbieter für den Entwurf').selectOption('anthropic')
    assert.ok(await button('Review').isDisabled())
    await button('Agenten verwalten').click()
    await button('Profile').click()
    await button('Neues Profil').click()
    await page.locator('form select:has(option[value="anthropic"])').selectOption('anthropic')
    const models = page.getByLabel('Anthropic-Modell')
    await models.selectOption('claude-sonnet-4-6')
    assert.equal(await models.inputValue(), 'claude-sonnet-4-6')
  } finally {
    await app.close()
  }
}
try {
  await test(false)
  await test(true)
  console.log('Anthropic API: Freigabe, Ablehnung, Widerruf, Neustart OK')
} finally {
  rmSync(profile, { recursive: true, force: true })
}
