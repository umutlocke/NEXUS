import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-beta5-'))
const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
const app = await _electron.launch({
  executablePath,
  args: [
    ...(executablePath ? [] : ['.']),
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
  timeout: 35000,
})
try {
  if (executablePath) assert.ok(await app.evaluate(({ app }) => app.isPackaged))
  const page = await app.firstWindow()
  await enterComposer(page)
  page.setDefaultTimeout(20000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Skills')
  const skill = page.getByRole('dialog', { name: 'Skills' })
  await skill.locator('summary').filter({ hasText: 'Codeprüfung' }).click()
  await skill.getByLabel('Privater Entwurf').fill('Privater Test')
  await click('Lokal speichern')
  await click('In Auftrag einfügen')
  assert.match(await page.locator('.composer textarea').inputValue(), /Fehlerfälle/)
  await click('Aufgaben')
  await click('Neue Aufgabe')
  await page.getByLabel('Titel', { exact: true }).fill('Was ist 17 × 24?')
  await page.getByLabel('Akzeptanzkriterien', { exact: true }).fill('Richtiges Ergebnis')
  await page.getByLabel('Automatische Modellwahl').check()
  assert.ok(await page.getByLabel('Nur lokal').isChecked())
  const mode = page.getByLabel('Abstimmung vor Erhöhung')
  assert.equal(await mode.inputValue(), '')
  await mode.selectOption('switch')
  await page.getByText(/Bitte oben ein Prüfprofil wählen/).waitFor()
  await mode.selectOption('level')
  assert.equal(await mode.inputValue(), 'level')
  await mode.selectOption('')
  await click('Aufgabe speichern')
  await page.locator('.taskCard').filter({ hasText: '17 × 24' }).click()
  await page.getByText('Grundrechenarten · lokal · 0 Modellaufrufe').waitFor()
  await click('Plan starten')
  await page.locator('.execution p').filter({ hasText: /^408$/ }).waitFor()
  await page.reload()
  await click('Skills')
  assert.equal(await skill.getByLabel('Privater Entwurf').inputValue(), 'Privater Test')
  const state = await page.evaluate(async () => ({
    snapshot: await window.nexus.snapshot(),
    tasks: await window.nexus.tasks(),
  }))
  assert.equal(state.tasks[0].meter.calls, 0)
  assert.equal(state.tasks[0].result, '408')
  assert.equal(state.snapshot.skills.length >= 3, true)
  assert.equal(JSON.stringify(state).includes('Privater Test'), false)
  assert.deepEqual(errors, [])
  console.log('Skills, privater Entwurf, lokales Rechnen und Neuladen OK')
} finally {
  await app.close()
}
