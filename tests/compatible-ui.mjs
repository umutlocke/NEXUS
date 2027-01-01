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

    const on = button('Ziel prüfen und freigeben'),
      off = button('Ziel trennen')
    await on.waitFor()
    if (restart) return
    const answer = (choice) =>
      app.evaluate(({ dialog }, id) => {
        dialog.showMessageBoxSync = () => id
      }, choice)
    const base = page.getByLabel('API-Basisadresse')
    const key = page.getByLabel('Eigenen Schlüssel aus Zwischenablage', { exact: false })
    await key.check()
    await button('Gemini API CLI auswählen').click()
    assert.equal(await base.inputValue(), 'gemini-api:generate')
    assert.equal(await key.isChecked(), false)
    await key.check()
    await button('OpenRouter-Adresse einsetzen').click()
    assert.equal(await base.inputValue(), 'https://openrouter.ai/api/v1')
    assert.equal(await key.isChecked(), false)
    await page.getByText('OpenRouter leitet Eingaben', { exact: false }).waitFor()
    await key.check()
    await base.fill('http://127.0.0.1:8080/v1')
    assert.equal(await key.isChecked(), false)
    await page.getByLabel('Modell-ID').fill('org/test')
    await answer(0)
    await on.click()
    await on.waitFor()
    await answer(1)
    await on.click()
    await off.waitFor()
    await off.click()
    await base.fill('https://example.org/v1')
    await on.click()
    await off.waitFor()
    await button('Verbindungen').click()
    await page.getByLabel('Anbieter für den Entwurf').selectOption('compatible')
    assert.ok(await button('Review').isDisabled())
    await button('Agenten verwalten').click()
    await button('Profile').click()
    await button('Neues Profil').click()
    await page.locator('form select:has(option[value="compatible"])').selectOption('compatible')
    const model = page.getByLabel('Kompatibles Modell', { exact: true })
    await model.selectOption({ index: 1 })
    assert.match(await model.inputValue(), /^compat:[a-f0-9]{32}$/)
  } finally {
    await app.close()
  }
}
try {
  await test(false)
  await test(true)
  console.log('Kompatible API: Freigabe, Ablehnung, Widerruf, Neustart OK')
} finally {
  rmSync(profile, { recursive: true, force: true })
}
