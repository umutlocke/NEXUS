import { _electron } from 'playwright'
import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { verifyProfile } from '../dist/core/backup.js'
if (process.platform !== 'win32' || process.arch !== 'x64') process.exit(0)
const profile = await mkdtemp(join(tmpdir(), 'nexus-update-test-'))
const app = await _electron.launch({
  args: [
    'tests/update-host.cjs',
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
})
let ended = false
app.on('close', () => {
  ended = true
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  const view = page.locator('.landing')
  await view.waitFor()
  await page.locator('header button[title="Verbindungen prüfen"]:enabled').waitFor()
  const install = async () => {
    await view.getByText('Nach Updates suchen').click()
    await view.getByText('Update laden und neu starten').click()
  }
  await install()
  await view.getByText('Installation abgebrochen.').waitFor()
  assert(
    !(await readdir(profile)).some(
      (name) => name.startsWith('update-') || name === 'installer-requested' || name === 'backups',
    ),
  )
  await app.evaluate(() => {
    globalThis.approved = true
  })
  // The emergency stop works at every moment and no installer starts afterwards.
  for (const moment of ['download', 'question', 'backup']) {
    await app.evaluate((_, at) => {
      globalThis.halted = undefined
      globalThis.haltAt = at
    }, moment)
    await install()
    await view.getByText(/^(Update|Installation) abgebrochen\.$/).waitFor()
    assert.equal(await app.evaluate(() => globalThis.halted), 'ok', moment)
    assert.equal((await page.evaluate(() => window.nexus.snapshot())).emergency.since > 0, true)
    // Nothing can be installed until the user lifts the stop.
    await view.getByText('Nach Updates suchen').click()
    await view
      .getByText('Update nicht möglich. Prüfe den Notstopp und laufende Vorgänge.')
      .waitFor()
    assert(
      !(await readdir(profile)).some(
        (name) => name.startsWith('update-') || name === 'installer-requested',
      ),
      moment,
    )
    await page.evaluate(() => window.nexus.releaseHalt())
    await page.locator('header button[title="Verbindungen prüfen"]:enabled').waitFor()
  }
  const closed = app.waitForEvent('close', { timeout: 15000 })
  await install()
  await closed
  const dir = join(profile, 'backups')
  // The stop during the backup left a complete one as well.
  const backup = (await readdir(dir)).sort().at(-1)
  assert.equal((await verifyProfile(join(dir, backup))).app, '0.9.0-beta.7')
  assert.equal(await readFile(join(profile, 'installer-requested'), 'utf8'), 'requested')
  console.log('Abbruch, Notstopp, Bestätigung, Sicherung und Installer-Übergabe OK (Simulation)')
} finally {
  if (!ended) await app.close()
}
