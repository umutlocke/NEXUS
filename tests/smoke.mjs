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
  await page.getByText('Direkt', { exact: true }).click()
  await page.setViewportSize({ width: 930, height: 660 })
  assert.equal(await page.locator('article').count(), 1)
  await page.getByText('Projekt planen').click()
  assert.match(await page.locator('textarea').inputValue(), /Projektplan/)
  await page.getByText('Anbieter wechseln').click()
  await page.getByText('Claude Code', { exact: true }).waitFor()
  await page.getByTitle('Darstellung wechseln').click()
  await page.locator('.light').waitFor()
  await page.getByTitle('Seitenleiste').click()
  assert.equal(await page.locator('aside').count(), 0)
  console.log('Desktop OK')
} finally {
  await app.close()
}
