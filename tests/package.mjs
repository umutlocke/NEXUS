import { _electron } from 'playwright'
import { mkdtemp, access, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const executablePath = resolve(process.argv[2] ?? 'release/win-unpacked/NEXUS.exe')
await access(executablePath)
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const profile = await mkdtemp(join(tmpdir(), 'nexus-package-'))
async function launch() {
  return _electron.launch({
    executablePath,
    args: [
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
    timeout: 35000,
  })
}
let app = await launch()
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(20000)
  await page.getByText('Woran möchtest du arbeiten?').waitFor()
  assert.ok(await app.evaluate(({ app }) => app.isPackaged))
  const build = await page.evaluate(async () => (await window.nexus.snapshot()).build)
  assert.deepEqual(build, {
    version,
    packaged: true,
    platform: process.platform,
    arch: process.arch,
  })
  await page.getByRole('button', { name: 'Beta-Test', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('0 von 11 bewertet').waitFor()
  await dialog.getByLabel('Start und Anmeldung').selectOption('Bestanden')
  await dialog.getByRole('button', { name: 'Beta-Test schließen' }).click()
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  await page.evaluate(() =>
    window.nexus.editNote({ type: 'save', form: { title: 'Paketprüfung', body: 'Neustart' } }),
  )
  await page.getByRole('button', { name: 'Terminal', exact: true }).click()
  if (process.platform === 'win32')
    await page.getByLabel('Shell').selectOption('Windows PowerShell')
  await page.getByText('Neues Terminal', { exact: true }).click()
  await page.locator('.pty:visible textarea').waitFor({ state: 'attached' })
  await page.keyboard.type(
    process.platform === 'win32' ? 'Write-Output (349 * 613)' : 'echo $((349 * 613))',
  )
  await page.keyboard.press('Enter')
  await page.waitForFunction(() =>
    document.querySelector('.pty .xterm-rows')?.textContent.includes(String(349 * 613)),
  )
  await app.close()
  app = await launch()
  const again = await app.firstWindow()
  await again.getByRole('button', { name: 'Beta-Test', exact: true }).click()
  const beta = again.getByRole('dialog')
  await beta.getByText('1 von 11 bewertet').waitFor()
  await beta.getByRole('button', { name: 'Bericht ansehen' }).click()
  const report = await beta.locator('pre').innerText()
  assert.ok(report.includes(version) && report.includes('· Paket'))
  assert.match(report, /Start und Anmeldung \| Bestanden/)
  assert.doesNotMatch(report, /Paketprüfung/)
  await beta.getByRole('button', { name: 'Beta-Test schließen' }).click()
  await again.getByRole('button', { name: 'Wissen', exact: true }).click()
  await again.locator('.book').filter({ hasText: 'Paketprüfung' }).waitFor()
  assert.equal((await again.evaluate(() => window.nexus.notes({ query: 'Neustart' }))).length, 1)
  console.log('Package OK', process.platform, process.arch)
} finally {
  await app.close()
}
