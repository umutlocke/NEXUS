// Optional Windows integration test. Only CLI metadata and login status are queried.
import { _electron } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { locateCli } from '../dist/core/cli-location.js'

if (process.platform !== 'win32' || !process.argv[2])
  throw Error('Windows und Pfad zur NEXUS.exe erforderlich.')
const executablePath = resolve(process.argv[2])
const dir = await mkdtemp(join(tmpdir(), 'nexus-store-'))
let app
try {
  delete process.env.NEXUS_CODEX
  process.env.PATH = join(process.env.SystemRoot, 'System32')
  const file = await locateCli('codex', dir)
  assert.match(
    file ?? '',
    /\\OpenAI\.Codex_[\d.]+_\w+__2p2nqsd0c76g0\\app\\resources\\codex\.exe$/i,
  )
  app = await _electron.launch({
    executablePath,
    env: { ...process.env },
    args: [
      '--smoke',
      '--user-data-dir=' + dir,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
  const page = await app.firstWindow()
  assert.ok(await app.evaluate(({ app }) => app.isPackaged))
  const badge = page.locator('article').filter({ hasText: 'Codex' }).locator('.badge').first()
  async function check() {
    await badge.filter({ hasNotText: 'Wird geprüft' }).waitFor({ timeout: 40000 })
    const status = await page.evaluate(async () => (await window.nexus.snapshot()).providers.codex)
    assert.ok(status.ready, status.label)
    assert.equal(status.label, 'ChatGPT')
    assert.ok(await badge.evaluate((node) => node.classList.contains('ok')))
    assert.equal((await badge.textContent()).trim(), 'ChatGPT')
    console.log('Store-Erkennung OK ·', status.version, status.label)
  }
  await check()
  await page.getByRole('button', { name: 'Verbindungen prüfen', exact: true }).click()
  await badge.filter({ hasText: 'Wird geprüft' }).waitFor()
  await check()
} finally {
  await app?.close()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
}
