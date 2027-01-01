import { _electron } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
import { quiet } from './quiet.mjs'

const shots = process.env.NEXUS_SHOTS
const base = realpathSync.native(await mkdtemp(join(tmpdir(), 'nexus-desk-')))
const root = join(base, 'Beispielprojekt')
await mkdir(join(root, 'src'), { recursive: true })
await writeFile(join(root, 'src', 'demo.ts'), 'export const antwort = 42\n')
const git = (...args) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd: root,
  })
git('init', '-q', '-b', 'main')
git('add', '-A')
git('-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Basis')
await writeFile(join(root, 'neu.txt'), 'neu\n')

const db = new History(join(base, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Entwicklung',
  unit: null,
  policy: { online: 'allow', context: 'allow', contact: 'allow', review: 'allow' },
})
for (const [name, provider] of [
  ['Ada', 'claude'],
  ['Bruno', 'codex'],
  ['Clara', 'ollama'],
])
  db.team.save({ type: 'agent', name, provider, position, instructions: '', model: '' })
const people = db.team.list().agents
const room = db.bus.create('Produktteam', [
  people.find((a) => a.name === 'Ada'),
  people.find((a) => a.name === 'Bruno'),
])
const pending = db.tasks.save({
  form: {
    title: 'Startseite abnehmen',
    state: 'Wartet auf Benutzer',
    criteria: 'Alle Texte stimmen',
    result: 'Die Startseite ist fertig.',
  },
})
db.tasks.record({ ...pending, readyForApproval: true }, 'Bereit')
db.tasks.save({ form: { title: 'Zugang klären', state: 'Blockiert' } })
db.projects.add(root)
db.close()

async function withApp(action) {
  const app = await _electron.launch({
    args: ['tests/desk-host.cjs', '--smoke', '--user-data-dir=' + base],
  })
  try {
    await quiet(app)
    const page = await app.firstWindow()
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('dialog', (d) => d.accept())
    await page.locator('header').waitFor()
    // Works from every restored view, also with a folded sidebar.
    await page.keyboard.press('Control+Shift+D')
    await page.locator('.desk').waitFor()
    // One status bar, one emergency stop, no second sidebar.
    assert.equal(await page.locator('footer:visible, aside:visible').count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Notstopp', exact: true }).count(), 1)
    const size = (w, h) =>
      app.evaluate(
        ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s),
        [w, h],
      )
    const shot = async (name) => {
      if (shots) await page.screenshot({ path: join(shots, name + '.png') })
      // Nothing may push the workspace beyond the window.
      assert.deepEqual(
        await page.evaluate(() => [
          document.documentElement.scrollWidth <= innerWidth,
          document.querySelector('.deskStatus').getBoundingClientRect().bottom <= innerHeight + 1,
        ]),
        [true, true],
        name,
      )
    }
    const button = (name) => page.getByRole('button', { name, exact: true })
    const tab = (name) => page.locator('.deskCenter').getByRole('tab', { name, exact: true })
    const areas = () => page.locator('.deskCenter > .deskBar:visible').count()
    const palette = async (text, key = 'Enter') => {
      await page.keyboard.press('Control+k')
      await page.getByRole('combobox', { name: 'Öffnen und Befehle' }).fill(text)
      await page.keyboard.press(key)
    }
    await action({ app, page, size, shot, button, tab, areas, palette })
    assert.deepEqual(errors, [])
  } finally {
    await app.close()
  }
}
const menu = async (page, name) => {
  await page.locator('.deskMenu summary').click()
  await page.locator('.deskMenu').getByRole('button', { name, exact: true }).click()
}

await withApp(async ({ app, page, size, shot, button, tab, areas, palette }) => {
  await size(1440, 900)
  await page.getByText('Was möchtest du öffnen?').waitFor()
  await shot('start')

  // Two employees and their shared chat at the same time.
  await page
    .locator('.deskStart')
    .getByRole('button', { name: 'Zwei Mitarbeiter und Chat' })
    .click()
  for (const name of ['Ada', 'Bruno', 'Produktteam']) await tab(name).waitFor()
  assert.equal(await areas(), 3)
  for (const name of ['Ada', 'Bruno']) {
    const pane = page.getByRole('tabpanel', { name, exact: true })
    await pane.getByRole('button', { name: 'Chat beginnen' }).click()
    await pane.locator('.composer textarea').waitFor()
  }
  assert.equal(await page.locator('.deskCenter .composer:visible').count(), 3)
  await shot('team')

  // A working employee is visible while the others stay usable.
  const ada = page.getByRole('tabpanel', { name: 'Ada', exact: true })
  const team = page.locator('[id="desk-room:' + room + '"]')
  await team.locator('.composer textarea').fill('Entwurf im Team')
  await ada.locator('.composer textarea').fill('Bitte prüfen')
  await ada.getByRole('button', { name: 'Senden', exact: true }).click()
  const status = page.getByRole('region', { name: 'Statusleiste' })
  await status.getByText('Claude Code arbeitet').waitFor()
  await status.getByRole('button', { name: 'Auftrag stoppen' }).waitFor()
  await status.getByRole('button', { name: 'Notstopp' }).waitFor()
  assert.ok(await page.getByRole('region', { name: 'Entscheidungen' }).isVisible())
  await shot('arbeitet')
  // One order at a time is the default, so the second one waits in the queue.
  const bruno = page.getByRole('tabpanel', { name: 'Bruno', exact: true })
  await bruno.locator('.composer textarea').fill('Bitte ebenfalls prüfen')
  await bruno.getByRole('button', { name: 'Senden', exact: true }).click()
  await status.getByText('1 wartet').waitFor()
  await ada.locator('.deskState').getByText('Arbeitet', { exact: true }).waitFor()
  await bruno.locator('.deskState').getByText('Wartet', { exact: true }).waitFor()
  await app.evaluate(() => global.answers.claude())
  await status.getByText('Codex arbeitet').waitFor()
  await app.evaluate(() => global.answers.codex())
  await status.getByText('Leerlauf').waitFor()
  await bruno.getByText('Antwort von codex').waitFor()

  // Two at once. Stopping one leaves the other one running and the queue open.
  await page.evaluate(() =>
    window.nexus.queueAction({
      type: 'settings',
      parallel: 2,
      rounds: 20,
      seconds: 3600,
      retries: 1,
    }),
  )
  for (const pane of [ada, bruno]) {
    await pane.locator('.composer textarea').fill('Gleichzeitig')
    await pane.getByRole('button', { name: 'Senden', exact: true }).click()
  }
  await status.getByRole('button', { name: '2 Aufträge laufen' }).click()
  const list = page.getByRole('region', { name: 'Unterer Bereich' })
  await list.locator('.queuePanel summary').click()
  for (const pane of [ada, bruno])
    await pane.locator('.deskState').getByText('Arbeitet', { exact: true }).waitFor()
  await shot('zwei-auftraege')
  await list
    .getByRole('button', { name: /stoppen$/ })
    .first()
    .click()
  await status.getByRole('button', { name: 'Auftrag stoppen' }).waitFor()
  const queue = () => page.evaluate(() => window.nexus.snapshot().then((s) => s.queue))
  assert.equal((await queue()).jobs.filter((j) => j.state === 'läuft').length, 1)
  await status.getByRole('button', { name: 'Auftrag stoppen' }).click()
  await status.getByText('Leerlauf').waitFor()
  assert.equal((await queue()).held, false)
  await page.keyboard.press('Control+j')
  await ada.getByText('Antwort von claude').waitFor()

  // Decide without leaving the workspace.
  const side = page.getByRole('region', { name: 'Entscheidungen' })
  await side.getByText('Die Startseite ist fertig.').waitFor()
  const approve = side.getByRole('button', { name: 'Freigeben', exact: true })
  assert.ok(await approve.isDisabled())
  await side.getByLabel('Entscheidungsgrund').fill('Geprüft')
  assert.ok(await approve.isDisabled())
  await side.getByLabel('Ergebnis und Kriterien geprüft').check()
  await approve.click()
  await side.getByText('Nichts offen.').waitFor()
  assert.equal(
    (await page.evaluate(() => window.nexus.tasks())).find((t) => t.title === 'Startseite abnehmen')
      .state,
    'Abgeschlossen',
  )

  // The palette opens beside, a tab is never doubled, drafts survive.
  await palette('Clara', 'Shift+Enter')
  await tab('Clara').waitFor()
  assert.equal(await areas(), 4)
  await palette('Produktteam')
  assert.equal(await tab('Produktteam').count(), 1)
  assert.equal(await team.locator('.composer textarea').inputValue(), 'Entwurf im Team')
  await tab('Clara').focus()
  await page.keyboard.press('Delete')
  await tab('Clara').waitFor({ state: 'detached' })
  assert.equal(await areas(), 3)

  // Tabs move by keyboard and by mouse.
  await palette('Leitstand')
  await tab('Leitstand').waitFor()
  await tab('Leitstand').press('Alt+ArrowRight')
  await page.waitForFunction(() => document.activeElement?.textContent === 'Leitstand')
  const order = () =>
    page
      .locator('.deskCenter > .deskBar')
      .evaluateAll((all) =>
        all.map((b) => [...b.querySelectorAll('[role=tab]')].map((t) => t.textContent)),
      )
  assert.equal((await order()).flat().length, 4)
  await tab('Leitstand').dragTo(tab('Produktteam'))
  assert.ok((await order()).some((t) => t.join() === 'Leitstand,Produktteam'))
  assert.equal(await team.locator('.composer textarea').inputValue(), 'Entwurf im Team')
  await shot('verschoben')

  // Sizes change with the keyboard. Unusable sizes are refused.
  const grip = page.getByRole('separator', { name: 'Breite der Bereiche' })
  await grip.press('ArrowRight')
  assert.equal(await grip.getAttribute('aria-valuenow'), '55')
  await grip.press('End')
  assert.equal(await grip.getAttribute('aria-valuenow'), '55')

  // The error list, events and processes below.
  await status.getByRole('button', { name: /neue[rn]? Fehler/ }).click()
  const dock = page.getByRole('region', { name: 'Unterer Bereich' })
  await dock.getByText('Zugang klären').waitFor()
  await dock.getByRole('tab', { name: /Fehler/ }).press('ArrowRight')
  await dock.getByText('Kein laufender Auftrag').waitFor()
  await dock.getByRole('tab', { name: 'Prozesse' }).press('ArrowRight')
  await dock.getByText('Startseite abnehmen').waitFor()
  await shot('ereignisse')

  // One terminal survives other tabs and pages.
  await dock.getByRole('tab', { name: 'Terminal' }).click()
  await dock.getByRole('button', { name: 'Neues Terminal' }).click()
  await dock.locator('.xterm').waitFor()
  await page.waitForFunction(() => document.activeElement?.closest('.pty'))
  await page.keyboard.press('F6')
  await page.waitForFunction(() => !document.activeElement?.closest('.pty'))
  // Messages stay readable above an open terminal.
  for (const height of await page
    .locator('.letters:visible')
    .evaluateAll((all) => all.map((e) => e.clientHeight)))
    assert.ok(height >= 70, 'Nur ' + height + ' px für Nachrichten')
  await shot('terminal')
  await page.getByTitle('Seitenleiste').click()
  await page.locator('aside').getByRole('button', { name: 'Aufgaben', exact: true }).click()
  await page.locator('.desk').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.xterm:visible').count(), 0)
  await page.locator('footer').getByRole('button', { name: 'Terminal' }).click()
  await page.locator('.xterm').waitFor()
  assert.equal(await page.locator('.sessions > div').count(), 1)
  await button('Arbeitsoberfläche').click()
  await page.getByTitle('Seitenleiste').click()
  await dock.locator('.xterm').waitFor()
  assert.equal(await dock.locator('.sessions > div').count(), 1)
  assert.equal(await team.locator('.composer textarea').inputValue(), 'Entwurf im Team')
  await dock.getByTitle('Sitzung beenden').click()

  // Projects open as a tab and become the active project.
  const files = await page.evaluate(() => window.nexus.projects())
  assert.equal(files.length, 1)
  await palette('Beispielprojekt')
  const project = page.getByRole('tabpanel', { name: 'Beispielprojekt' })
  await project.getByText('1 geänderte Datei').waitFor()
  await project.getByRole('button', { name: 'src' }).click()
  await project.getByRole('button', { name: 'demo.ts' }).click()
  await project.getByText('export const antwort = 42').waitFor()
  assert.equal(await status.getByLabel('Aktives Projekt').inputValue(), files[0].id)
  await shot('projekt')
  await menu(page, 'Als bevorzugt merken')
})

await withApp(async ({ page, size, shot, button, tab, areas, palette }) => {
  // Everything is back after a restart.
  await size(1440, 900)
  for (const name of ['Ada', 'Bruno', 'Produktteam', 'Leitstand', 'Beispielprojekt'])
    await tab(name).waitFor()
  assert.equal(await areas(), 3)
  assert.ok(await page.getByRole('region', { name: 'Unterer Bereich' }).isVisible())
  await page.evaluate(() => (localStorage.theme = 'light'))

  // The smallest window shows one area at a time and keeps the others.
  await size(930, 660)
  await page.locator('.desk.narrow').waitFor()
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.deskCenter > .deskBar')].filter((e) => !e.hidden).length ===
      1,
  )
  await page.keyboard.press('Control+j')
  await shot('klein')
  await page.keyboard.press('Control+b')
  await page.getByRole('navigation', { name: 'Projekte und Mitarbeiter' }).waitFor()
  await shot('klein-navigation')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+Shift+E')
  await page.getByRole('region', { name: 'Entscheidungen' }).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.deskSide').count(), 0)

  await size(2400, 1300)
  await page.waitForFunction(() => !document.querySelector('.desk.narrow'))
  assert.equal(await areas(), 3)
  await shot('gross')

  // The favourite comes back after other arrangements.
  await menu(page, 'Ein Bereich')
  assert.equal(await areas(), 1)
  await menu(page, 'Bevorzugtes laden')
  assert.equal(await areas(), 3)
  await menu(page, 'Zurücksetzen')
  await page.getByText('Was möchtest du öffnen?').waitFor()

  // By keyboard only: open, split and walk through the areas.
  await palette('Aufgaben Ansicht')
  await tab('Aufgaben').waitFor()
  await palette('Wissen Ansicht', 'Shift+Enter')
  await page.waitForFunction(() => document.activeElement?.textContent === 'Wissen')
  await page.keyboard.press('Control+1')
  await page.waitForFunction(() => document.activeElement?.textContent === 'Aufgaben')
  await page.keyboard.press('F6')
  await page.waitForFunction(() => document.activeElement?.textContent === 'Wissen')
  await palette('Zugang klären')
  await page.locator('.taskDialog[open]').getByText('Aufgabe bearbeiten').waitFor()
  await page.keyboard.press('Escape')
  await size(1366, 768)
  await shot('laptop')
  await page.reload()
  await page.locator('.desk').waitFor()
  await size(1440, 900)
  await tab('Wissen').waitFor()
  await shot('hell')

  // Broken settings never block the workspace.
  await page.evaluate(() => {
    window.addEventListener('beforeunload', () => localStorage.setItem('desk-layout', '{"root":1}'))
  })
  await page.reload()
  await page.locator('.desk').waitFor()
  await page.getByText('Was möchtest du öffnen?').waitFor()
  // Orders keep their own page.
  await page.locator('.deskNav').getByRole('button', { name: 'Neuer Auftrag' }).click()
  await page.locator('.bench .composer textarea').waitFor()
  assert.equal(await page.locator('.desk:visible').count(), 0)
})
console.log('Arbeitsoberfläche OK')
