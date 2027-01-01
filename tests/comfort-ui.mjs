// Settings, search, shortcuts, help and restoring in the real app. No model is called.
import { _electron } from 'playwright'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
import { quiet } from './quiet.mjs'

const shots = process.env.NEXUS_SHOTS
const base = realpathSync.native(await mkdtemp(join(tmpdir(), 'nexus-comfort-')))
const folders = ['Webseite', 'Rechnungen'].map((name) => join(base, name))
for (const root of folders) await mkdir(join(root, 'src'), { recursive: true })
await writeFile(join(folders[0], 'src', 'kontakt.ts'), 'export const kontakt = 1\n')
await writeFile(join(folders[0], '.env'), 'GEHEIM=1\n')
await writeFile(join(folders[1], 'kontakt-liste.txt'), 'Beispiel\n')
await mkdir(join(base, 'Fremd'))
await writeFile(join(base, 'Fremd', 'kontakt-fremd.txt'), 'nicht freigegeben\n')

const db = new History(join(base, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Entwicklung',
  unit: null,
  policy: { online: 'allow', context: 'ask', contact: 'allow', review: 'allow' },
})
for (const [name, provider] of [
  ['Ada', 'claude'],
  ['Bruno', 'codex'],
  ['Altprofil', 'codex'],
])
  db.team.save({ type: 'agent', name, provider, position, instructions: '', model: '' })
const people = db.team.list().agents
db.team.save({
  type: 'state',
  id: people.find((a) => a.name === 'Altprofil').id,
  state: 'archived',
})
db.bus.create(
  'Produktteam',
  people.filter((a) => a.name !== 'Altprofil'),
)
db.tasks.save({ form: { title: 'Kontaktformular prüfen', state: 'Backlog' } })
for (const root of folders) db.projects.add(root)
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
    const size = (w, h) =>
      app.evaluate(
        ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s),
        [w, h],
      )
    const shot = async (name) => {
      if (shots) await page.screenshot({ path: join(shots, name + '.png') })
      // Names what pushes the page beyond the window.
      const wide = await page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth
          ? []
          : [...document.querySelectorAll('.shell *')]
              .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
              .map((e) => e.tagName + '.' + e.className)
              .slice(0, 8),
      )
      assert.deepEqual(wide, [], name)
    }
    const title = (name) => page.locator('header b').getByText(name, { exact: true }).waitFor()
    const button = (name) => page.getByRole('button', { name, exact: true })
    const tab = (name) => page.getByRole('tab', { name, exact: true })
    const field = page.getByRole('combobox', { name: 'Öffnen und Befehle' })
    const rows = () => page.getByRole('option').allInnerTexts()
    await action({ app, page, size, shot, title, button, tab, field, rows })
    assert.deepEqual(errors, [])
  } finally {
    await app.close()
  }
}

await withApp(async ({ app, page, size, shot, title, button, tab, field, rows }) => {
  await size(1366, 768)
  // Every category opens and shows content.
  await page.keyboard.press('Control+,')
  await title('Einstellungen')
  const names = await page.locator('.setNav [role=tab]').allInnerTexts()
  assert.equal(names.length, 10)
  for (const name of names) {
    await tab(name).click()
    await page.locator('.setBody h2').getByText(name, { exact: true }).waitFor()
    await page.waitForTimeout(150)
    assert.ok((await page.locator('.setBody').innerText()).length > name.length + 60, name)
    assert.equal(await page.locator('.setBody [role=alert]').count(), 0, name)
    await shot('einstellung-' + (names.indexOf(name) + 1))
  }
  await tab('Allgemein').click()
  await page.keyboard.press('ArrowDown')
  await page.locator('.setBody h2').getByText('Erscheinungsbild').waitFor()

  // Appearance takes effect at once.
  const back = () =>
    page.evaluate(() => getComputedStyle(document.querySelector('.shell')).backgroundColor)
  const dark = await back()
  await page.getByRole('radio', { name: 'Hell' }).check()
  assert.notEqual(await back(), dark)
  await page.getByRole('radio', { name: 'Wie das System' }).check()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForFunction(
    (c) => getComputedStyle(document.querySelector('.shell')).backgroundColor === c,
    dark,
  )
  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForFunction(
    (c) => getComputedStyle(document.querySelector('.shell')).backgroundColor !== c,
    dark,
  )
  await page.emulateMedia({ colorScheme: null })
  await page.getByRole('radio', { name: 'Dunkel' }).check()
  const letter = () =>
    page.evaluate(() =>
      parseFloat(getComputedStyle(document.querySelector('.setNav button')).fontSize),
    )
  const normal = await letter()
  await page.getByLabel('Schriftgröße').selectOption('140')
  assert.ok(Math.abs((await letter()) / normal - 1.4) < 0.02)
  await size(930, 660)
  await shot('schrift-140-klein')
  assert.deepEqual(
    await page.evaluate(() => [
      document.querySelector('aside').scrollWidth <= document.querySelector('aside').clientWidth,
      document.querySelector('header').scrollWidth <= document.querySelector('header').clientWidth,
    ]),
    [true, true],
  )
  await size(1366, 768)
  await page.getByLabel('Schriftgröße').selectOption('100')
  // The window grows a moment later. Reading too early compares against the small one.
  await page.waitForFunction(() => innerWidth > 1300)
  const width = await page.evaluate(() => innerWidth)
  await page.getByLabel('Skalierung').selectOption('125')
  await page.waitForFunction((w) => innerWidth < w * 0.85, width)
  await shot('skalierung-125')
  await button('Zurücksetzen').click()
  await page.waitForFunction((w) => innerWidth === w, width)
  await page.getByRole('checkbox', { name: /Animationen ausschalten/ }).check()
  assert.equal(
    await page.evaluate(
      () => getComputedStyle(document.querySelector('.setNav button')).transitionDuration,
    ),
    '1e-05s',
  )
  // Focus stays visible with the keyboard.
  await page.keyboard.press('Tab')
  assert.notEqual(
    await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle),
    'none',
  )

  // Search: approved projects and active profiles only.
  await page.keyboard.press('Control+k')
  await field.fill('kontakt')
  await page.getByRole('option', { name: /kontakt\.ts/ }).waitFor()
  await page.getByRole('option', { name: /Kontaktformular prüfen/ }).waitFor()
  let found = (await rows()).join('\n')
  assert.match(found, /kontakt-liste\.txt/)
  assert.doesNotMatch(found, /fremd/i)
  await shot('suche')
  await page.getByLabel('Suchbereich').selectOption({ label: 'Nur Rechnungen' })
  await page.getByRole('option', { name: /kontakt-liste/ }).waitFor()
  await page.getByRole('option', { name: /kontakt\.ts/ }).waitFor({ state: 'detached' })
  found = (await rows()).join('\n')
  assert.doesNotMatch(found, /kontakt\.ts|Kontaktformular/)
  await page.getByLabel('Suchbereich').selectOption('')
  for (const text of ['.env', 'Altprofil', 'geheim']) {
    await field.fill(text)
    await page.getByText(/Keine Treffer/).waitFor()
  }
  await field.fill('kontakt.ts')
  await page.getByRole('option', { name: /kontakt\.ts/ }).waitFor()
  await page.keyboard.press('Enter')
  await title('Arbeitsoberfläche')
  await page.getByLabel('Inhalt von src/kontakt.ts').waitFor()
  await shot('datei')
  // The same search inside the workspace, with settings and actions.
  await page.keyboard.press('Control+k')
  await field.fill('schriftgröße')
  await page.keyboard.press('Enter')
  await page.locator('.setBody h2').getByText('Erscheinungsbild').waitFor()

  // Shortcuts between the views, not while a dialog is open.
  for (const [key, name] of [
    ['D', 'Arbeitsoberfläche'],
    ['L', 'Leitstand'],
    ['A', 'Aufgaben'],
    ['C', 'Nachrichten'],
    ['F', 'Ergebnisse'],
    ['B', 'Wissen'],
  ]) {
    await page.keyboard.press('Control+Shift+' + key)
    await title(name)
  }
  await page.keyboard.press('F1')
  const help = page.getByRole('dialog', { name: 'Hilfe' })
  await help.getByRole('heading', { name: 'Wissen' }).waitFor()
  await shot('hilfe')
  await page.keyboard.press('Control+Shift+L')
  await title('Wissen')
  await page.keyboard.press('Escape')
  await help.waitFor({ state: 'detached' })
  await page.keyboard.press('Control+b')
  await page.locator('aside').waitFor({ state: 'detached' })
  await page.keyboard.press('Control+b')
  await page.locator('aside').waitFor()

  // Tabs of the workspace without a mouse.
  await page.keyboard.press('Control+Shift+D')
  const tabs = page.locator('.deskCenter [role=tab]')
  for (const text of ['Ada', 'Bruno']) {
    await page.keyboard.press('Control+k')
    await field.fill(text)
    await page
      .getByRole('option', { name: new RegExp('^' + text) })
      .first()
      .waitFor()
    await page.keyboard.press('Enter')
    await tab(text).waitFor()
  }
  const count = await tabs.count()
  await page.keyboard.press('Control+Shift+S')
  await page.waitForFunction(() => document.querySelectorAll('.deskCenter > .deskBar').length === 2)
  await page.keyboard.press('Control+Shift+W')
  await page.waitForFunction(
    (n) => document.querySelectorAll('.deskCenter [role=tab]').length === n - 1,
    count,
  )

  // Alerts carry a fixed text and only appear in the background.
  await app.evaluate(({ Notification, BrowserWindow }) => {
    global.alerts = []
    Notification.isSupported = () => true
    Notification.prototype.show = function () {
      global.alerts.push(this.title + ' · ' + this.body)
    }
    BrowserWindow.getAllWindows()[0].isFocused = () => !!global.front
  })
  // The project window owns its keys, so an editor in it is never interrupted.
  await page.keyboard.press('Control+Shift+P')
  await page.locator('dialog.workspace[open]').waitFor()
  await page.keyboard.press('Control+Shift+F')
  await page.keyboard.press('Control+k')
  await page.waitForTimeout(200)
  assert.equal(await page.locator('dialog[open]').count(), 1)
  await page.keyboard.press('Escape')
  await page.locator('dialog.workspace').waitFor({ state: 'detached' })
  await page.keyboard.press('Control+,')
  await tab('Benachrichtigungen').click()
  await button('Testmeldung senden').click()
  await page.getByText('Testmeldung gesendet.').waitFor()
  await button('Testmeldung senden').click()
  await page.getByText('Gerade erst gemeldet.').waitFor()
  await page.getByRole('checkbox', { name: /Meldung des Betriebssystems/ }).check()
  await assert.rejects(page.evaluate(() => window.nexus.notify('Geheimer Titel')))
  const run = async () => {
    const id = await page.evaluate(
      (agent) =>
        window.nexus.start({
          author: 'codex',
          mode: 'direct',
          prompt: 'Geheimer Titel',
          agents: { codex: agent },
        }),
      people.find((a) => a.name === 'Bruno').id,
    )
    await page.locator('footer .elapsed').waitFor()
    await app.evaluate(() => global.answers.codex())
    await page.locator('footer .elapsed').waitFor({ state: 'detached' })
    return id
  }
  await run()
  const alerts = () => app.evaluate(() => global.alerts)
  await page.waitForTimeout(300)
  assert.deepEqual(await alerts(), [
    'NEXUS · Benachrichtigungen funktionieren.',
    'NEXUS · Ein Auftrag ist fertig.',
  ])
  await app.evaluate(() => (global.front = true))
  await run()
  await page.waitForTimeout(300)
  assert.equal((await alerts()).length, 2)

  // Unfinished work for the restart.
  await page.keyboard.press('Control+n')
  await page.locator('.bench .composer textarea').fill('Angefangener Auftrag')
  await page.keyboard.press('Control+Shift+A')
  await title('Aufgaben')
})

await withApp(async ({ page, title, button, tab }) => {
  await title('Aufgaben')
  await button('Neuer Auftrag').click()
  assert.equal(await page.locator('.bench .composer textarea').inputValue(), 'Angefangener Auftrag')
  await page.keyboard.press('Control+,')
  await tab('Allgemein').click()
  await page.getByRole('checkbox', { name: /Dort weitermachen/ }).uncheck()
  assert.equal(await page.evaluate(() => localStorage.getItem('place')), null)
})
await withApp(async ({ page, title }) => {
  await title('Neuer Auftrag')
  assert.equal(await page.locator('.bench .composer textarea').inputValue(), '')
})
console.log('Bedienkomfort OK')
