// The real restart of a built program: refused with an open terminal, cancelled, then carried out.
import { _electron, chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const executablePath = resolve(process.argv[2] ?? 'release/win-unpacked/NEXUS.exe')
const profile = await mkdtemp(join(tmpdir(), 'nexus-restart-'))
const port = join(profile, 'DevToolsActivePort')
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
/** Main processes of this test only. The folder name is unique. */
function running() {
  const own = basename(profile)
  const lines =
    process.platform === 'win32'
      ? execFileSync(
          join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            "Get-CimInstance Win32_Process -Filter \"Name='NEXUS.exe'\" | ForEach-Object { '{0} {1}' -f $_.ProcessId, $_.CommandLine }",
          ],
          { encoding: 'utf8', windowsHide: true },
        )
      : execFileSync('/bin/ps', ['-A', '-ww', '-o', 'pid=,args='], { encoding: 'utf8' })
  return lines
    .split(/\r?\n/)
    .filter((line) => line.includes(own) && !line.includes('--type='))
    .map((line) => parseInt(line, 10))
}
const app = await _electron.launch({
  executablePath,
  args: [
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
  timeout: 35000,
})
let ended = false
app.on('close', () => {
  ended = true
})
const first = app.process().pid
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(20000)
  const view = page.locator('.landing')
  await view.waitFor()
  await page.locator('header button[title="Verbindungen prüfen"]:enabled').waitFor()
  await page.evaluate(() =>
    window.nexus.editNote({ type: 'save', form: { title: 'Neustart', body: 'bleibt' } }),
  )
  await app.evaluate(({ dialog }) => {
    globalThis.answer = 0
    globalThis.asked = 0
    dialog.showMessageBox = async () => {
      globalThis.asked++
      return { response: globalThis.answer }
    }
  })
  const restart = () => view.getByRole('button', { name: 'App neu starten' }).click()

  await page.getByRole('button', { name: 'Terminal', exact: true }).click()
  await page.getByText('Neues Terminal', { exact: true }).click()
  await page.locator('.pty:visible textarea').waitFor({ state: 'attached' })
  await restart()
  await view.getByText('Zuerst laufende Vorgänge beenden und Terminals schließen.').waitFor()
  assert.equal(await app.evaluate(() => globalThis.asked), 0)
  console.log('Offenes Terminal sperrt den Neustart OK')
  await page.getByTitle('Sitzung beenden').first().click()
  await page.locator('.pty:visible').waitFor({ state: 'detached' })

  await restart()
  await sleep(500)
  assert.equal(await app.evaluate(() => globalThis.asked), 1)
  assert.equal(ended, false)
  console.log('Abbruch OK')

  await app.evaluate(() => {
    globalThis.answer = 1
  })
  const closed = app.waitForEvent('close', { timeout: 20000 })
  await rm(port, { force: true })
  await restart()
  await closed
  let address
  for (let i = 0; i < 60 && !address; i++) {
    await sleep(500)
    address = await readFile(port, 'utf8').catch(() => undefined)
  }
  assert(address, 'NEXUS ist nach dem Neustart nicht erschienen')
  const pids = running()
  assert.equal(pids.length, 1)
  assert.notEqual(pids[0], first)
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + address.split('\n')[0])
  const again =
    browser.contexts()[0].pages()[0] ?? (await browser.contexts()[0].waitForEvent('page'))
  await again.locator('header').first().waitFor({ timeout: 20000 })
  const notes = await again.evaluate(() => window.nexus.notes({ query: 'bleibt' }))
  assert.equal(notes.length, 1)
  await browser.close()
  console.log('Neustart mit erhaltenem Profil OK', process.platform, process.arch)
} finally {
  if (!ended) await app.close()
  for (const pid of running()) process.kill(pid)
}
