import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-check-release-'))
const app = await _electron.launch({
  executablePath: resolve('release/win-unpacked/NEXUS.exe'),
  args: [
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(20000)
  const view = page.locator('.landing')
  await view.waitFor()
  for (const channel of ['beta', 'stable']) {
    await view.locator('select').selectOption(channel)
    await view.getByText('Nach Updates suchen').click()
    await view.locator('select:enabled').waitFor()
    const result = await view.locator('[role=status]').innerText()
    console.log(channel, result)
    assert.match(result, /Noch keine Veröffentlichung|Keine neuere Version|verfügbar ·/)
  }
  await view.locator('select').selectOption('dev')
  assert.equal(await view.getByText('Nach Updates suchen').count(), 0)
  await assert.rejects(
    page.evaluate(() => window.nexus.updateApp({ action: 'install', channel: 'dev' })),
  )
} finally {
  await app.close()
}
