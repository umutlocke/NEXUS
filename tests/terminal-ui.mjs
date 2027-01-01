// Real shells in the running app, no model calls. Optional screenshots with NEXUS_SHOTS.
import { _electron } from 'playwright'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'

const windows = process.platform === 'win32'
const shell = windows ? 'CMD' : 'Bash'
const shots = process.env.NEXUS_SHOTS
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-terminal-')))
const profile = join(base, 'profil')
const project = join(base, 'Projekt Ö')
const later = join(base, 'Später')
for (const dir of [profile, project, later]) mkdirSync(dir)
const db = new History(join(profile, 'nexus.sqlite'))
db.projects.add(project)
db.close()

const app = await _electron.launch({
  args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const size = (w, h) =>
    app.evaluate(
      ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s),
      [w, h],
    )
  const shot = async (name) => shots && page.screenshot({ path: join(shots, name + '.png') })
  await size(1280, 800)
  await page.getByRole('button', { name: 'Terminal', exact: true }).first().click()
  const panel = page.locator('.console')
  const button = (name) => panel.getByRole('button', { name, exact: true })
  const tabs = panel.getByRole('tab')
  const focused = panel.locator('.pty.focused')
  const type = async (text) => {
    await focused.locator('textarea').focus()
    await page.keyboard.type(text)
    await page.keyboard.press('Enter')
  }
  // Long paths wrap, so lines are joined before the comparison.
  const shows = (text) =>
    page.waitForFunction(
      (wanted) =>
        [...document.querySelectorAll('.pty.focused .xterm-rows > div')]
          .map((row) => row.textContent)
          .join('')
          .replace(/\s/g, '')
          .includes(wanted),
      text.replace(/\s/g, ''),
    )

  // A shell starts inside the released project folder.
  await panel.getByLabel('Shell').selectOption(shell)
  await panel.getByLabel('Projektordner', { exact: true }).selectOption({ label: project })
  await button('Neues Terminal').click()
  await tabs.first().waitFor()
  await type(windows ? 'cd' : 'pwd')
  await shows(project)

  // Renaming accepts clear names only.
  await button('Aktive Sitzung umbenennen').click()
  await panel.getByLabel('Sitzungsname').fill('Bauen')
  await page.keyboard.press('Enter')
  await panel.getByRole('tab', { name: '1 · Bauen · Aktiv' }).waitFor()

  // Splitting starts a second, independent session beside the first.
  await panel.getByLabel('Projektordner', { exact: true }).selectOption('')
  await button('Vertikal teilen').click()
  await panel.getByRole('tab', { name: /^2 · / }).waitFor()
  await page.waitForFunction(() => document.querySelectorAll('.pty:not([hidden])').length === 2)
  const boxes = async () =>
    Promise.all((await panel.locator('.pty:not([hidden])').all()).map((x) => x.boundingBox()))
  let [left, right] = await boxes()
  assert.ok(left.width > 300 && Math.abs(left.width - right.width) < 3, 'Gleich breit')
  assert.ok(right.x >= left.x + left.width)
  await type('echo nur-rechts')
  await shows('nur-rechts')
  assert.ok(!(await panel.locator('.pty:not([hidden])').first().innerText()).includes('nur-rechts'))
  await button('Horizontal teilen').click()
  await page.waitForFunction(() => document.querySelector('.layout-rows'))
  ;[left, right] = await boxes()
  assert.ok(right.y >= left.y + left.height)

  // Search finds the output and counts the matches.
  await button('Im Terminal suchen').click()
  await panel.getByLabel('Suchbegriff').fill('nur-rechts')
  await page.waitForFunction(() =>
    /[1-9]/.test(document.querySelector('.matchCount')?.textContent ?? ''),
  )
  await panel.getByLabel('Suchbegriff').press('Escape')
  await panel.getByLabel('Suchbegriff').waitFor({ state: 'detached' })

  // Closing the search changes the height, which must not bring the highlight back.
  await page.waitForFunction(() => !document.querySelector('.pty.focused .xterm-selection div'))

  const font = () =>
    focused.locator('.xterm-rows').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const before = await font()
  await button('Schrift vergrößern').click()
  await page.waitForFunction(
    (old) =>
      parseFloat(getComputedStyle(document.querySelector('.pty.focused .xterm-rows')).fontSize) >
      old,
    before,
  )
  await page.waitForFunction(() => !document.querySelector('.pty.focused .xterm-selection div'))
  await panel.getByRole('button', { name: /^Sitzungen/ }).click()
  await panel.getByRole('region', { name: 'Sitzungsübersicht' }).getByText('2 aktiv').waitFor()
  // Two split terminals stay usable, also in a small window.
  const rows = () =>
    panel
      .locator('.pty:not([hidden]) .xterm-rows')
      .evaluateAll((all) => Math.min(...all.map((el) => el.childElementCount)))
  assert.ok((await rows()) >= 4, 'Zu wenig Zeilen: ' + (await rows()))
  await shot('terminal-geteilt')
  await size(820, 620)
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), 'Kein Überlauf')
  assert.ok((await rows()) >= 2, 'Zu wenig Zeilen: ' + (await rows()))
  await shot('terminal-schmal')
  await size(1280, 800)

  // An ended shell keeps its output and says so.
  await type('exit')
  await panel.getByRole('tab', { name: /^2 · .* · Beendet$/ }).waitFor()
  await panel.getByRole('region', { name: 'Sitzungsübersicht' }).getByText('1 beendet').waitFor()

  // Folders released on another page appear after returning.
  await page.evaluate(() => window.nexus.projects())
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
  }, later)
  await page.evaluate(() => window.nexus.pickProject())
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Daten', exact: true }).click()
  await page.getByRole('button', { name: 'Terminal', exact: true }).first().click()
  await panel
    .getByLabel('Projektordner', { exact: true })
    .locator('option', { hasText: later })
    .waitFor({ state: 'attached' })
  // The first session survived the other page.
  await panel.getByRole('tab', { name: '1 · Bauen · Aktiv' }).click()
  await type('echo noch-da')
  await shows('noch-da')

  // Neither unknown projects nor paths reach a shell.
  const open = (extra) =>
    page.evaluate(
      ([shell, extra]) =>
        window.nexus.terminal({ type: 'open', id: crypto.randomUUID(), shell, ...extra }),
      [shell, extra],
    )
  await assert.rejects(open({ project: crypto.randomUUID() }), /Projekt entfernt/)
  await assert.rejects(open({ cwd: base }), /Ungültige Eingabe/)
  assert.deepEqual(errors, [])
  console.log('L07 UI OK')
} finally {
  await app.close()
  rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
