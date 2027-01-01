import { _electron } from 'playwright'
import { History } from '../dist/core/history.js'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-manual-'))
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Planung',
  unit: null,
  policy: { online: 'deny', context: 'deny', contact: 'deny', review: 'deny' },
})
db.team.save({
  type: 'agent',
  name: 'Atlas',
  provider: 'codex',
  position,
  model: '',
  instructions: 'Nicht kopieren',
})
const members = db.team.list().agents
const b = db.bus.create('Anderer Raum', members)
const a = db.bus.create('Planungsraum', members)
for (const body of ['Öffentlicher Hinweis', 'Privater Text'])
  db.bus.post({ room: a, id: randomUUID(), targets: [members[0].id], body, priority: 'normal' })
db.close()
for (const first of [true, false]) {
  const app = await _electron.launch({
    args: [
      '.',
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
  try {
    await app.evaluate(({ clipboard }) => {
      globalThis.copies = []
      clipboard.writeText = (s) => globalThis.copies.push(s)
    })
    const copies = () => app.evaluate(() => globalThis.copies)
    const page = await app.firstWindow()
    page.setDefaultTimeout(18000)
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    await click('Chats')
    const start = 'Freebuff · Übergabe vorbereiten'
    await page.getByText('Privater Text', { exact: true }).waitFor()
    if (first) {
      await click(start)
      await page.keyboard.press('Escape')
      assert.deepEqual(await copies(), [])
      await click(start)
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('Arbeitsziel').fill('Prüfen')
      await dialog.getByRole('combobox', { name: /^Rolle/ }).selectOption({ label: 'Planung' })
      await dialog.getByLabel(/Codeprüfung/).check()
      await dialog.getByLabel(/Öffentlicher Hinweis/).check()
      await click('Vorschau')
      const preview = dialog.getByLabel('Bearbeitbare Vorschau')
      const body = await preview.inputValue()
      assert.match(body, /Planung/)
      assert.match(body, /Fehlerfälle/)
      assert.match(body, /Öffentlicher Hinweis/)
      assert.doesNotMatch(body, /Privater Text|Nicht kopieren/)
      await preview.fill('Geprüfter Auftrag')
      await click('Auftrag kopieren')
      await page.getByText('Geprüfter Auftrag', { exact: true }).waitFor()
      assert.deepEqual(await copies(), ['Geprüfter Auftrag'])
      await page.locator('.rooms button').filter({ hasText: 'Anderer Raum' }).click()
      await page.getByText('Noch keine Nachrichten.', { exact: false }).waitFor()
      assert.equal(await page.locator('.manualReply').count(), 0)
    } else {
      await click('Antwort einfügen')
      const accept = page.getByRole('button', { name: 'Antwort übernehmen' })
      assert.ok(await accept.isDisabled())
      await page.getByLabel('Antwort von Freebuff').fill('@Atlas Test')
      await accept.click()
      await page.getByText('Freebuff · manuell eingefügt', { exact: true }).waitFor()
      assert.deepEqual(await copies(), [])
      assert.equal(await page.locator('.manualReply').count(), 0)
      assert.deepEqual(await page.evaluate((id) => window.nexus.readRoom(id), b), [])
      const rows = await page.evaluate((id) => window.nexus.readRoom(id), a)
      assert.equal(rows.at(-1).reply, rows.at(-2).id)
      assert.deepEqual(rows.at(-1).receipts, [])
      assert.equal(rows.at(-1).body, '@Atlas Test')
    }
  } finally {
    await app.close()
  }
}
console.log('Manuelle Übergabe, Raumbindung und Neustart OK')
