// Künstliches Altprofil, keine Modellaufrufe. Optional den Pfad zur gepackten App übergeben.
import { _electron } from 'playwright'
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { schema } from '../dist/core/schema.js'
import { SkillLibrary } from '../dist/core/skill-library.js'
import { oldProfile } from './fixtures/old-profile.ts'

const executable = process.argv[2]
const root = mkdtempSync(join(tmpdir(), 'nexus-backup-ui-'))
const profile = join(root, 'aktiv')
const target = join(root, 'ziel')
mkdirSync(profile)
mkdirSync(target)
oldProfile(join(profile, 'nexus.sqlite'))
// One own skill with history, one archived, one of the program switched off.
const skill = (id, version) => ({
  id,
  name: id,
  description: 'Erfundener Skill',
  version,
  keywords: ['test'],
  body: 'Inhalt der Fassung ' + version,
})
const library = new SkillLibrary(profile, resolve('skills'))
const first = library.save({ mode: 'create', id: 'eigener', draft: skill('eigener', '1.0.0') })
library.save({
  mode: 'update',
  id: 'eigener',
  expectedRevision: first.revision,
  draft: skill('eigener', '1.0.1'),
})
const old = library.save({ mode: 'create', id: 'alter', draft: skill('alter', '1.0.0') })
library.status({ id: 'alter', action: 'archive', expectedRevision: old.revision })
const supplied = library.inventory().skills.find((s) => s.origin === 'bundled')
library.status({ id: supplied.id, action: 'disable', expectedRevision: supplied.revision })
const sideFiles = (dir) =>
  ['skill-state.json', 'skills', 'skill-archive', 'skill-history']
    .flatMap((name) =>
      name.endsWith('.json')
        ? [name]
        : readdirSync(join(dir, name), { recursive: true }).map((file) => join(name, file)),
    )
    .filter((name) => statSync(join(dir, name)).isFile())
    .sort()
const launch = (dir) =>
  _electron.launch({
    ...(executable ? { executablePath: resolve(executable) } : {}),
    args: [
      ...(executable ? [] : ['tests/capabilities-host.cjs']),
      '--smoke',
      '--user-data-dir=' + dir,
    ],
  })
const content = (page) =>
  page.evaluate(async () => {
    const { runs, team } = await window.nexus.snapshot()
    const skills = (await window.nexus.skillLibrary()).skills.map((s) => [
      s.id,
      s.version,
      s.status,
    ])
    return {
      runs,
      team,
      skills,
      messages: await window.nexus.messages('r1').catch(() => 'keine UUID'),
    }
  })
const app = await launch(profile)
let copy
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  await page.setViewportSize({ width: 930, height: 660 })
  const before = await content(page)
  assert.deepEqual(
    before.runs.map((r) => [r.title, r.state]),
    [
      ['Unterbrochen', 'stopped'],
      ['Alter Auftrag', 'done'],
    ],
  )
  assert.deepEqual(readdirSync(join(profile, 'backups')), ['vor-schema-' + schema])
  for (const entry of [
    ['eigener', '1.0.1', 'active'],
    ['alter', '1.0.0', 'archived'],
  ])
    assert.ok(
      before.skills.some((found) => found.join() === entry.join()),
      entry.join(),
    )
  // The automatic backup before the upgrade holds the skills as well.
  assert.deepEqual(sideFiles(join(profile, 'backups', 'vor-schema-' + schema)), sideFiles(profile))
  const pick = (...folders) =>
    app.evaluate(({ dialog }, list) => {
      dialog.showOpenDialogSync = () => {
        if (!list.length) throw Error('Unerwarteter Dialog')
        const next = list.shift()
        return next ? [next] : undefined
      }
    }, folders)
  await page.getByRole('button', { name: 'Daten', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Daten und Sicherung' })
  const click = (name) => panel.getByRole('button', { name, exact: true }).click()

  await pick(null)
  await click('Jetzt sichern')
  await panel.getByText('Bitte warten …').waitFor({ state: 'detached' })
  assert.deepEqual(readdirSync(target), [])

  await pick(target)
  await click('Jetzt sichern')
  await panel.getByText(/Sicherung erstellt und geprüft/).waitFor()
  const [name] = readdirSync(target)
  assert.match(name, /^NEXUS-Sicherung-\d{4}(-\d{2}){5}$/)
  const saved = join(target, name)
  await pick(saved)
  await click('Sicherung prüfen')
  await panel.getByText(/Sicherung ist in Ordnung/).waitFor()

  await pick(saved, target)
  await click('In neuen Ordner')
  await panel.getByText(/^Wiederhergestellt/).waitFor()
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth))
  assert.ok(await page.locator('footer').evaluate((el) => el.scrollWidth <= el.clientWidth))
  if (process.env.NEXUS_PREVIEW) await page.screenshot({ path: process.env.NEXUS_PREVIEW })
  const restored = join(
    target,
    readdirSync(target).find((x) => x.startsWith('NEXUS-Profil-')),
  )
  // The active profile stays open while the restored copy runs beside it.
  copy = await launch(restored)
  assert.deepEqual(await content(await copy.firstWindow()), before)
  const files = sideFiles(profile)
  assert.equal(files.length, 4)
  // The test host starts without the supplied skills. Their state is part of the compared file.
  assert.ok(readFileSync(join(restored, 'skill-state.json'), 'utf8').includes(supplied.id))
  assert.deepEqual(sideFiles(restored), files)
  for (const file of files)
    assert.ok(readFileSync(join(restored, file)).equals(readFileSync(join(profile, file))), file)
  await copy.close()
  copy = undefined

  const live = readFileSync(join(profile, 'nexus.sqlite'))
  const damaged = readFileSync(join(saved, 'nexus.sqlite'))
  damaged[damaged.length - 1] ^= 1
  writeFileSync(join(saved, 'nexus.sqlite'), damaged)
  const folders = readdirSync(target).sort()
  await pick(saved, target)
  await click('In neuen Ordner')
  await panel.getByText('Prüfsumme der Sicherung stimmt nicht.', { exact: true }).waitFor()
  assert.deepEqual(readdirSync(target).sort(), folders)
  assert.ok(readFileSync(join(profile, 'nexus.sqlite')).equals(live))
  assert.deepEqual(await content(page), before)
  await assert.rejects(
    page.evaluate(() => window.nexus.profileBackup('C:\\')),
    /Ungültige Eingabe/,
  )

  // Deleting needs the native confirmation and can include the automatic backup.
  const answer = (response, checkboxChecked) =>
    app.evaluate(
      ({ dialog }, result) => {
        dialog.showMessageBox = async (_win, options) => {
          globalThis.asked = options
          return result
        }
      },
      { response, checkboxChecked },
    )
  await panel.getByText('2 Aufträge, 0 Chats, 0 Aufgaben', { exact: true }).waitFor()
  await answer(0, true)
  await click('Löschen …')
  await page.waitForFunction(() => document.querySelector('.backupInfo select')?.disabled === false)
  assert.equal((await content(page)).runs.length, 2)
  const question = await app.evaluate(() => globalThis.asked)
  assert.match(question.message, /2 Aufträge.*endgültig löschen/)
  assert.match(question.checkboxLabel, /automatische Sicherungen/)
  await answer(1, true)
  await click('Löschen …')
  await panel.getByText(/^Gelöscht · 2 Aufträge/).waitFor()
  assert.equal((await content(page)).runs.length, 0)
  assert.ok(!readdirSync(profile).includes('backups'))
  assert.ok(!readFileSync(join(profile, 'nexus.sqlite')).includes('Alter Auftrag'))
  if (process.env.NEXUS_PREVIEW) await page.screenshot({ path: process.env.NEXUS_PREVIEW })

  // Closing during a backup waits for the finished folder.
  await pick(target)
  const closed = app.waitForEvent('close')
  const prevented = await app.evaluate(async ({ BrowserWindow, dialog }) => {
    const [win] = BrowserWindow.getAllWindows()
    const choose = dialog.showOpenDialogSync
    return new Promise((resolve) => {
      dialog.showOpenDialogSync = (...args) => {
        // The folder is chosen, the copy starts next. Close like the title bar does.
        setImmediate(() => {
          win.close()
          resolve(!win.isDestroyed())
        })
        return choose(...args)
      }
      void win.webContents.executeJavaScript("void window.nexus.profileBackup('save')")
    })
  })
  assert.ok(prevented)
  await closed
  const last = readdirSync(target)
    .filter((x) => x.startsWith('NEXUS-Sicherung-'))
    .sort()
    .at(-1)
  assert.notEqual(last, name)
  assert.deepEqual(readdirSync(join(target, last)).sort(), [
    'manifest.json',
    'nexus.sqlite',
    'skill-archive',
    'skill-history',
    'skill-state.json',
    'skills',
  ])
  console.log('M03 UI OK')
} finally {
  await copy?.close()
  await app.close().catch(() => {})
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
