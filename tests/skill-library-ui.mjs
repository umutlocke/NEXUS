// K10, K11 and J11 in the real window: manage skills, exchange a package, survive a damaged state.
import { _electron } from 'playwright'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
import { Exchange } from '../dist/core/exchange.js'
import { quiet } from './quiet.mjs'

const profile = mkdtempSync(join(tmpdir(), 'nexus-skill-ui-'))
const shots = process.env.SHOTS
function packet() {
  const dir = join(profile, 'quelle')
  mkdirSync(dir)
  const history = new History(join(dir, 'nexus.sqlite'))
  try {
    const exchange = new Exchange(history.memory, dir, () => [])
    const note = history.memory.edit({
      type: 'save',
      form: { title: 'Geteiltes Wissen', body: 'Erfundener Inhalt', summary: '', source: '' },
    })
    return exchange.exportText({
      notes: [{ id: note.id, version: note.version }],
      skills: [],
      projectStable: null,
    })
  } finally {
    history.close()
  }
}
const text = packet()
const active = join(profile, 'aktiv')
const app = await _electron.launch({
  args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + active],
})
try {
  await quiet(app)
  const page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const asked = []
  page.on('dialog', (d) => {
    asked.push(d.message())
    void d.accept()
  })
  await page.setViewportSize({ width: 1100, height: 760 })
  const snap = (name) => shots && page.screenshot({ path: join(shots, name + '.png') })

  await page.getByRole('button', { name: 'Skills', exact: true }).first().click()
  const skills = page.getByRole('dialog', { name: 'Skills', exact: true })
  await skills.getByRole('button', { name: 'Verwalten' }).click()
  const library = page.getByRole('dialog', { name: 'Skill-Bibliothek' })
  const press = (name) => library.getByRole('button', { name, exact: true }).click()
  await library.getByRole('button', { name: 'Neuer Skill' }).click()
  const fill = (label, value) => library.getByLabel(label, { exact: true }).fill(value)
  await fill('Kennung', 'mein-test')
  await fill('Name', 'Mein Test')
  await fill('Version', '1.0.0')
  await fill('Kategorie', 'Prüfung')
  await fill('Beschreibung', 'Erfundener Skill')
  await fill('Verwendungszweck', 'Nur für den Test')
  await fill('Schlüsselwörter (mit Komma trennen)', 'bericht, test')
  await library.locator('.skill-editor textarea').fill('Erste Fassung')
  await snap('editor')
  await press('Speichern')
  const file = join(active, 'skills', 'mein-test', 'SKILL.md')
  await library.getByRole('button', { name: 'Bearbeiten', exact: true }).waitFor()
  assert.match(readFileSync(file, 'utf8'), /Erste Fassung/)

  await press('Bearbeiten')
  await fill('Version', '1.0.1')
  await library.locator('.skill-editor textarea').fill('Zweite Fassung')
  await press('Speichern')
  await library.getByText('Mein Test v1.0.1').first().waitFor()
  assert.match(readFileSync(file, 'utf8'), /Zweite Fassung/)
  await snap('verlauf')
  await press('Deaktivieren')
  await library.getByRole('button', { name: 'Aktivieren', exact: true }).click()
  await library.getByRole('button', { name: 'Deaktivieren', exact: true }).waitFor()
  await library.locator('.skill-history').getByRole('button', { name: 'Wiederherstellen' }).click()
  await library.locator('.skill-history').getByText('Wiederhergestellt').waitFor()
  await snap('zurueck')
  assert.match(readFileSync(file, 'utf8'), /Erste Fassung/)
  assert.ok(asked.some((text) => text.startsWith('Version v1.0.0')))
  const { width } = await library.boundingBox()
  assert.ok(width > 900, 'Bibliothek zu schmal: ' + width)
  await press('Archivieren')
  await library.getByRole('button', { name: 'Aus Archiv holen (deaktiviert)' }).waitFor()
  assert.ok(!existsSync(file))
  assert.ok(existsSync(join(active, 'skill-archive', 'mein-test', 'SKILL.md')))
  await library.getByTitle('Skill-Bibliothek schließen').click()
  console.log('Skill anlegen, ändern, zurückholen und archivieren OK')

  await skills.getByRole('button', { name: 'Austausch' }).click()
  const exchange = page.getByRole('dialog', { name: 'Wissen und Skills austauschen' })
  const paste = exchange.getByLabel('Austauschpaket einfügen')
  await paste.fill(text.replace('Erfundener', 'Veränderter'))
  await exchange.getByRole('button', { name: 'Import prüfen' }).click()
  await exchange.getByRole('alert').waitFor()
  await paste.fill(text)
  await exchange.getByRole('button', { name: 'Import prüfen' }).click()
  await exchange.getByText('Vorschau · 1 Einträge · 1 neu').waitFor()
  await snap('austausch')
  const box = exchange.getByLabel('Geteiltes Wissen übernehmen')
  if (!(await box.isChecked())) await box.check()
  await exchange.getByRole('button', { name: 'Auswahl übernehmen' }).click()
  await page.waitForFunction(async () => {
    return (await window.nexus.exchangeInventory()).notes.length === 1
  })
  assert.ok(existsSync(join(active, 'exchange-state.json')))
  await exchange.getByTitle('Austausch schließen').click()
  console.log('Austausch mit Prüfung und Übernahme OK')

  // The window must keep working although nobody knows which skills were disabled.
  writeFileSync(join(active, 'skill-state.json'), '{')
  const state = await page.evaluate(() => window.nexus.snapshot())
  assert.deepEqual(state.skills, [])
  assert.match(state.rejected.join(), /beschädigt/)
  assert.deepEqual(errors, [])
  console.log('Beschädigter Skill-Zustand OK')
} finally {
  await app.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
}
