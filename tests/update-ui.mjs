import { _electron } from 'playwright'
import { appendFile, mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { database, restoreProfile, verifyProfile } from '../dist/core/backup.js'
import { History } from '../dist/core/history.js'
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
  await page.evaluate(() =>
    window.nexus.editNote({ type: 'save', form: { title: 'Rückweg', body: 'vor dem Update' } }),
  )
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
  // The window may close before Playwright has finished the click.
  await install().catch((error) => {
    if (!/has been closed/.test(error.message)) throw error
  })
  await closed
  const dir = join(profile, 'backups')
  // The stop during the backup left a complete one as well.
  const backup = (await readdir(dir)).sort().at(-1)
  assert.equal((await verifyProfile(join(dir, backup))).app, '0.9.0-beta.7')
  // The way back: the copy opens as a new profile and holds the data. The old profile stays.
  const back = join(profile, 'rueckweg')
  await restoreProfile(join(dir, backup), back)
  for (const folder of [back, profile]) {
    const db = new History(join(folder, database))
    assert.equal(db.memory.list({ query: 'vor dem Update' }).length, 1)
    db.close()
  }
  await appendFile(join(dir, backup, database), 'x')
  await assert.rejects(restoreProfile(join(dir, backup), join(profile, 'beschaedigt')))
  assert(!(await readdir(profile)).includes('beschaedigt'))
  assert.equal(await readFile(join(profile, 'installer-requested'), 'utf8'), 'requested')
  console.log(
    'Abbruch, Notstopp, Bestätigung, Sicherung, Rückweg und Installer-Übergabe OK (Simulation)',
  )
} finally {
  if (!ended) await app.close()
}
