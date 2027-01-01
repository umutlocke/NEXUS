import { enterComposer } from './enter-composer.mjs'
// Isolated real direct-mode test. Only a text-only arithmetic prompt and its follow-up.
import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
if (!process.argv.includes('--use-quota'))
  throw Error('Kontingentverbrauch mit --use-quota bestätigen.')
const profile = await mkdtemp(join(tmpdir(), 'nexus-context-'))
const launch = () => _electron.launch({ args: ['.', '--smoke', '--user-data-dir=' + profile] })
const app = await launch()
try {
  const page = await app.firstWindow()
  await enterComposer(page)
  page.setDefaultTimeout(25000)
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1
  })
  await page.getByText('Direkt', { exact: true }).click()
  await page.locator('textarea').fill('Was ist 13 mal 17? Nur die Zahl ausgeben.')
  await page.getByText('Senden', { exact: true }).click()
  const follow = page.getByText('Gespräch fortsetzen', { exact: true })
  await follow.waitFor({ timeout: 220000 })
  assert.equal(await page.locator('.msg p').last().innerText(), '221')
  await follow.click()
  const send = page.getByText('Folgefrage senden')
  await page
    .locator('textarea')
    .fill(
      'Addiere 18 zum Ergebnis der ausgewählten Nachricht und antworte ausschließlich mit der Zahl.',
    )
  assert.ok(await send.isDisabled())
  await page.getByLabel('Nachricht von Codex übernehmen').check()
  assert.equal(await page.locator('input:checked').count(), 1)
  await send.click()
  await page.getByText('← Ursprung öffnen').waitFor()
  await follow.waitFor({ timeout: 220000 })
  assert.equal(await page.locator('.msg p').last().innerText(), '239')
  console.log('Folgefrage und richtige Kontextübernahme OK')
} finally {
  await app.close()
}
const restart = await launch()
try {
  const page = await restart.firstWindow()
  await page.locator('nav button').first().click()
  await page.getByText('← Ursprung öffnen').click()
  await page.getByText('221', { exact: true }).waitFor()
  assert.equal(await page.locator('nav button').count(), 2)
  console.log('Rücksprung nach Neustart OK')
} finally {
  await restart.close()
}
