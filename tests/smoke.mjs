import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const profile = await mkdtemp(join(tmpdir(), 'nexus-smoke-'))
const app = await _electron.launch({
  args: ['.', '--smoke', '--user-data-dir=' + profile],
  timeout: 18000,
})
try {
  const page = await app.firstWindow({ timeout: 10000 })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => console.error(e.message))
  await page.getByText('Woran möchtest du arbeiten?').waitFor()
  await page.getByText('Wird geprüft …').first().waitFor({ state: 'hidden', timeout: 24000 })
  console.log(await page.locator('.flow').innerText())
  if (process.env.NEXUS_PREVIEW) await page.screenshot({ path: process.env.NEXUS_PREVIEW })
  const invalid = await page.evaluate(async () => {
    try {
      await window.nexus.start({ prompt: '', mode: 'direct', author: 'codex' })
      return false
    } catch {
      return true
    }
  })
  assert.ok(invalid)
  assert.equal(await page.locator('article').count(), 2)
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  await page.getByText('Agenten verwalten', { exact: true }).click()
  await page.getByLabel('Name der Position').fill('Entwicklung')
  await page.getByText('Position anlegen').click()
  await page.locator('.teamRow').first().waitFor()
  await page.getByLabel('Agentenname').fill('Atlas')
  await page.locator('.team select').first().selectOption({ label: 'Entwicklung' })
  await page.getByLabel('Rollenhinweise').fill('Technische Fragen knapp beantworten.')
  await page.getByText('Profil anlegen').click()
  await page.locator('.agentList button').first().waitFor()
  await page.getByTitle('Schließen', { exact: true }).click()
  await page.getByLabel('Profil für Codex').selectOption({ label: 'Atlas · Entwicklung' })
  assert.ok(await page.getByLabel('Profil für Codex').inputValue())
  await page.reload()
  await page.getByLabel('Profil für Codex').selectOption({ label: 'Atlas · Entwicklung' })
  console.log('Profile OK')
  await page.getByText('Direkt', { exact: true }).click()
  await page.setViewportSize({ width: 930, height: 660 })
  assert.equal(await page.locator('article').count(), 1)
  await page.getByText('Projekt planen').click()
  assert.match(await page.locator('.composer textarea').inputValue(), /Projektplan/)
  await page.getByText('Anbieter wechseln').click()
  await page.getByText('Claude Code', { exact: true }).waitFor()
  await page.getByTitle('Darstellung wechseln').click()
  await page.locator('.light').waitFor()
  await page.getByTitle('Seitenleiste').click()
  assert.equal(await page.locator('aside').count(), 0)
  await page.getByRole('button', { name: 'Terminal', exact: true }).click()
  const create = page.getByText('Neues Terminal', { exact: true })
  if (process.platform === 'win32')
    await page.getByLabel('Shell').selectOption('Windows PowerShell')
  await create.click()
  await page.locator('.pty:visible textarea').waitFor({ state: 'attached' })
  await page.keyboard.type(
    process.platform === 'win32' ? 'Write-Output (349 * 613)' : 'echo $((349 * 613))',
  )
  await page.keyboard.press('Enter')
  await page.waitForFunction(() =>
    document.querySelector('.pty .xterm-rows')?.textContent.includes(String(349 * 613)),
  )
  await create.click()
  await page.locator('.sessions>div').nth(1).waitFor()
  await page.getByText('Zum Auftrag').click()
  await page.getByRole('button', { name: 'Terminal', exact: true }).click()
  await page.keyboard.type('exit 37')
  await page.keyboard.press('Enter')
  await page.getByText(/Exit 37/).waitFor()
  await page.getByTitle('Sitzung beenden').last().click()
  await page.getByTitle('Sitzung beenden').first().click()
  await page.getByText('Lokales Terminal', { exact: true }).waitFor()
  console.log('PTY OK')
  console.log('Desktop OK')
} finally {
  await app.close()
}
