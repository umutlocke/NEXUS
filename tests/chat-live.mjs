import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { History } from '../dist/core/history.js'
import { mkdtemp } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
if (!process.argv.includes('--use-quota'))
  throw Error('Zwei Online-Anfragen mit --use-quota bestätigen.')
const profile = await mkdtemp(join(tmpdir(), 'nexus-handoff-'))
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Test',
  unit: null,
  policy: {
    online: 'allow',
    context: 'allow',
    review: 'allow',
    contact: 'allow',
    delegation: 'allow',
  },
})
const marker = 'NEXUS-' + randomUUID().slice(0, 8).toUpperCase()
const agents = ['codex', 'claude'].map((provider, i) => {
  const id = db.team.save({
    type: 'agent',
    provider,
    name: i ? 'Beta' : 'Atlas',
    position,
    model: '',
    instructions: i
      ? 'Lies die Prüfkennung aus der vorigen Antwort und gib sie exakt zurück.'
      : 'Deine Prüfkennung lautet ' + marker + '. Gib ausschließlich diese Kennung aus.',
  })
  return db.team.list().agents.find((a) => a.id === id)
})
const room = db.bus.create('Übergabetest', agents)
db.close()
const app = await _electron.launch({
  args: ['.', '--smoke', '--user-data-dir=' + profile, '--disable-renderer-backgrounding'],
})
try {
  const page = await app.firstWindow()
  await enterComposer(page)
  await page.locator('.composer textarea').waitFor()
  await page.locator('.flow .ok').nth(1).waitFor({ timeout: 30000 })
  await page.getByRole('button', { name: 'Chats', exact: true }).click()
  await page
    .getByPlaceholder('Nachricht schreiben …')
    .fill('@Atlas @Beta Gebt nacheinander die Prüfkennung aus. Nur die Kennung, keine Werkzeuge.')
  await page.getByLabel('Automatische Übergabe').check()
  await page.getByLabel('Max. Aufrufe').selectOption({ label: '2' })
  await page.getByRole('button', { name: 'Übergabe starten' }).click()
  await page.locator('.letter, [role=alert]').first().waitFor()
  await page
    .getByText('Auftrag stoppen', { exact: true })
    .waitFor({ state: 'hidden', timeout: 215000 })
  const deadline = Date.now() + 215000
  while ((await page.evaluate(() => window.nexus.snapshot())).active) {
    if (Date.now() > deadline) throw Error('Zeitlimit im Test')
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  const rows = await page.evaluate((id) => window.nexus.readRoom(id), room)
  console.log(
    JSON.stringify(rows.map((r) => [r.name, r.kind, r.receipts.map((d) => [d.state, d.error])])),
  )
  assert.equal(rows.length, 3)
  assert.ok(rows[1].body.includes(marker))
  assert.ok(rows[2].body.includes(marker))
  assert.equal(rows[2].reply, rows[1].id)
  await page.locator('.letter').nth(2).waitFor()
  await page.getByRole('button', { name: 'Thread', exact: true }).first().click()
  await page.getByText('Alle Nachrichten anzeigen').waitFor()
  assert.equal(await page.locator('.letter').count(), 3)
  if (process.env.CHAT_PREVIEW) await page.screenshot({ path: process.env.CHAT_PREVIEW })
  console.log('Übergabe und Thread OK')
} finally {
  await app.close()
}
