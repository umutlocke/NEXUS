import { _electron } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { History } from '../dist/core/history.js'

const profile = await mkdtemp(join(tmpdir(), 'nexus-results-ui-'))
const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
let app
try {
  const h = new History(join(profile, 'nexus.sqlite'))
  const project = h.projects.add(profile)[0]
  h.tasks.save({ form: { title: 'Testkarte', result: 'Kartenfund' } })
  h.memory.edit({ type: 'save', form: { title: 'Testnotiz', body: 'Wissensfund' } })
  const run = h.begin({ author: 'codex', mode: 'direct', prompt: 'Testauftrag' }, () => true)
  h.add(run, 'codex', 'Antwortfund')
  h.finish(run, 'done')
  for (let i = 1; i <= 250; i++)
    h.finish(
      h.begin({ author: 'codex', mode: 'direct', prompt: 'Verlauf ' + i }, () => true),
      'done',
    )
  const agent = { id: randomUUID(), name: 'Test', provider: 'codex', position: null }
  const room = h.bus.create('Testraum', [agent])
  h.bus.post({ room, id: randomUUID(), targets: [agent.id], body: 'Chatfund', priority: 'normal' })
  h.close()
  app = await _electron.launch({
    executablePath,
    args: [
      ...(executablePath ? [] : ['.']),
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  async function find(text) {
    await click('Ergebnisse')
    await page.getByLabel('Ergebnisse durchsuchen').fill(text)
    await page.locator('.resultDetail pre').filter({ hasText: text }).waitFor()
  }
  // The history is drawn in steps. Search still covers every run.
  const history = page.locator('aside nav button:has(b)')
  const older = page.getByRole('button', { name: 'Ältere Aufträge anzeigen' })
  await history.first().filter({ hasText: 'Verlauf 250' }).waitFor()
  assert.equal(await history.count(), 100)
  await older.click()
  await history.nth(199).waitFor()
  assert.equal(await history.count(), 200)
  await page.getByLabel('Verlauf durchsuchen').fill('Testauftrag')
  await history.filter({ hasText: 'Testauftrag' }).waitFor()
  assert.equal(await history.count(), 1)
  await page.getByLabel('Verlauf durchsuchen').fill('')
  await history.nth(99).waitFor()
  assert.equal(await history.count(), 100)
  await find('Kartenfund')
  await page.getByLabel('Projekt zuordnen').selectOption(project.id)
  await page
    .locator('[aria-label="Projekt zuordnen"] option:checked[value="' + project.id + '"]')
    .waitFor({ state: 'attached' })
  await page.getByLabel('Projektfilter').selectOption(project.id)
  await page.getByLabel('Ergebnisse durchsuchen').fill('')
  await page.locator('.resultDetail pre').filter({ hasText: 'Kartenfund' }).waitFor()
  assert.equal(await page.locator('.resultRows button').count(), 1)
  if (process.env.NEXUS_RESULTS_PREVIEW)
    await page.screenshot({ path: process.env.NEXUS_RESULTS_PREVIEW })
  await click('Ursprung öffnen')
  assert.equal(
    await page.locator('.taskDialog[open]').getByLabel('Titel', { exact: true }).inputValue(),
    'Testkarte',
  )
  await page.getByTitle('Aufgabe schließen').click()
  await find('Wissensfund')
  await click('Ursprung öffnen')
  assert.equal(
    await page.locator('.library dialog[open]').getByLabel('Titel', { exact: true }).inputValue(),
    'Testnotiz',
  )
  await page.getByTitle('Eintrag schließen').click()
  await find('Chatfund')
  await click('Merken')
  await page.getByRole('button', { name: 'Merker entfernen' }).waitFor()
  await click('☆ Gespeichert')
  await page.getByLabel('Unterhaltung', { exact: true }).selectOption(room)
  await page.getByRole('button', { name: 'Merker entfernen' }).waitFor()
  await click('Ursprung öffnen')
  await page.locator('.resultTarget').filter({ hasText: 'Chatfund' }).waitFor()
  await find('Antwortfund')
  await click('Ursprung öffnen')
  await page.locator('.bench').filter({ hasText: 'Antwortfund' }).waitFor()
  // The oldest run lies beyond the first step and is still marked in the history.
  await page.locator('aside nav button.selected').filter({ hasText: 'Testauftrag' }).waitFor()
  assert.equal(await history.count(), 251)
  assert.deepEqual(errors, [])
  console.log('Ergebnissuche, Projektfilter und alle vier Ursprünge OK')
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5 })
}
