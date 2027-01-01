import { _electron } from 'playwright'
import { History } from '../dist/core/history.js'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-chat-'))
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Test',
  unit: null,
  policy: { online: 'deny', context: 'deny', review: 'deny' },
})
for (const name of ['Atlas', 'Beta'])
  db.team.save({ type: 'agent', name, provider: 'codex', instructions: '', position, model: '' })
db.close()
const app = await _electron.launch({
  args: [
    '.',
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(13000)
  const click = async (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Chats')
  await page.getByLabel('Atlas').check()
  await page.getByLabel('Beta').check()
  await page.getByLabel('Chatname').fill('Testteam')
  await click('Chat erstellen')
  await page.locator('.roomTitle').waitFor()
  await click('@Beta')
  assert.equal(await page.getByPlaceholder('Nachricht schreiben …').inputValue(), '@Beta ')
  await page.getByPlaceholder('Nachricht schreiben …').fill('@Niemand')
  assert.ok(await page.getByRole('button', { name: 'Senden', exact: true }).isDisabled())
  await page.getByPlaceholder('Nachricht schreiben …').fill('Test ohne Onlinefreigabe')
  await page.getByLabel('Automatische Übergabe').check()
  await page.getByLabel('Max. Aufrufe').selectOption({ label: '2' })
  await page.getByText(/Atlas → Beta/).waitFor()
  await click('Übergabe starten')
  await page.getByRole('alert').waitFor()
  await page.getByLabel('Automatische Übergabe').uncheck()
  await click('Senden')
  await page.getByRole('alert').waitFor()
  assert.equal(await page.locator('.letter').count(), 0)
  await click('Neuer Chat')
  await page.getByLabel('Atlas').check()
  await click('Chat erstellen')
  await page.locator('.roomTitle h3').filter({ hasText: 'Atlas' }).waitFor()
  await page.reload()
  await click('Chats')
  await page.locator('.rooms button').nth(2).waitFor()
  assert.equal(await page.locator('.rooms button').count(), 3)
  await page.getByLabel('Chats filtern').selectOption('group')
  await page.locator('.rooms button').filter({ hasText: 'Testteam' }).click()
  await click('Chat anheften')
  await click('Als ungelesen markieren')
  await page.reload()
  await click('Chats')
  await page.getByLabel('Chats filtern').selectOption('unread')
  await page.getByLabel('Chats und Mitglieder suchen').fill('Beta')
  await page.locator('.rooms button').filter({ hasText: '★ Testteam' }).click()
  await click('Als gelesen markieren')
  assert.equal(await page.locator('.rooms button').count(), 1)
  console.log('Chat UI OK')
} finally {
  await app.close()
}
