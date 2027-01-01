import { _electron } from 'playwright'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setup, createTeamServer } from '../dist/core/team-server.js'
import { History } from '../dist/core/history.js'
const root = await mkdtemp(join(tmpdir(), 'nexus-pair-'))
const dir = join(root, 'cloud')
const keys = setup(dir, 'Werkstatt', [
  { name: 'Ada', role: 'Inhaber' },
  { name: 'Bob', role: 'Mitglied' },
])
const server = createTeamServer(dir)
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const apps = []
const errors = []
async function open(index) {
  const profile = await mkdtemp(join(root, 'profile-'))
  const db = new History(join(profile, 'nexus.sqlite'))
  db.memory.edit({ type: 'save', form: { title: 'Privat ' + index, body: 'Nur lokale Notiz' } })
  db.close()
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
  })
  apps.push(app)
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1
  })
  const p = await app.firstWindow()
  p.setDefaultTimeout(18000)
  p.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await click('Teambereich')
  const d = p.locator('.collab')
  await d.getByLabel('Serveradresse').fill(origin)
  await d.getByLabel('Persönlicher Schlüssel').fill(keys[index])
  await click('Verbinden')
  await d.getByText('Werkstatt', { exact: true }).waitFor()
  assert.equal(await d.getByText(/Privat/).count(), 0)
  assert.ok(!JSON.stringify(await p.evaluate(() => ({ ...localStorage }))).includes(keys[index]))
  return {
    p,
    d,
    click,
    title: d.getByLabel('Titel', { exact: true }),
    body: d.getByLabel('Inhalt', { exact: true }),
  }
}
try {
  const a = await open(0)
  await a.d.getByLabel('Inhaltstyp').selectOption('Aufgabe')
  await a.title.fill('Abnahme')
  await a.body.fill('Zusammen testen')
  await a.d.getByText('Suchen und ersetzen').click()
  await a.d.getByLabel('Suchtext').fill('Zusammen')
  await a.d.getByLabel('Ersatztext').fill('Gemeinsam')
  await a.click('Alle ersetzen (1)')
  await a.d.getByText('Suchen und ersetzen').click()
  await a.d.getByLabel('Zuständig').selectOption('Bob')
  await a.click('Im Team speichern')
  await a.d.getByText('Version 1', { exact: true }).waitFor()
  if (process.env.NEXUS_TEAM_PREVIEW)
    await a.p.screenshot({ path: process.env.NEXUS_TEAM_PREVIEW, scale: 'css' })
  const b = await open(1)
  await b.d.locator('.teamList button').filter({ hasText: 'Abnahme' }).click()
  assert.equal(await b.body.inputValue(), 'Gemeinsam testen')
  await b.body.fill('Eigener Text')
  await a.body.fill('Neue Fassung')
  await a.click('Im Team speichern')
  await a.d.getByText('Version 2', { exact: true }).waitFor()
  await b.click('Abgleichen')
  await b.d.getByText('Neuere Version von Ada').waitFor()
  assert.equal(await b.body.inputValue(), 'Eigener Text')
  await b.click('Als Kopie bearbeiten')
  await b.title.fill('Zweiter Entwurf')
  await b.click('Im Team speichern')
  await b.d.getByText('Version 1', { exact: true }).waitFor()
  assert.equal(await b.d.getByText('Für alle löschen').count(), 0)
  await a.click('Abgleichen')
  await a.d.locator('.teamList button').filter({ hasText: 'Zweiter Entwurf' }).waitFor()
  await a.d.getByTitle('Teambereich schließen').click()
  await a.click('Ergebnisse')
  await a.click('Vorschau ins Team übernehmen …')
  await a.d.getByText('Werkstatt', { exact: true }).waitFor()
  assert.equal(await a.body.inputValue(), 'Nur lokale Notiz')
  await a.body.fill('Freigegebener Ausschnitt')
  await a.click('Im Team speichern')
  await a.d.getByText('Version 1', { exact: true }).waitFor()
  await b.click('Abgleichen')
  await b.d.locator('.teamList button').filter({ hasText: 'Privat 0' }).click()
  assert.equal(await b.body.inputValue(), 'Freigegebener Ausschnitt')
  await b.click('Teamchat')
  await b.d.getByLabel('Teamnachricht').fill('Dokument **heute** prüfen')
  await b.click('An Team senden')
  await b.d.locator('article').filter({ hasText: 'Dokument heute prüfen' }).waitFor()
  // The list styles bold text as a title of its own. Inside a message it stays in the line.
  const bold = b.d.locator('.teamTalk .md strong')
  assert.equal(await bold.evaluate((el) => getComputedStyle(el).display), 'inline')
  await a.click('Teamchat')
  await a.click('Abgleichen')
  await a.click('Als Aufgabe übernehmen')
  assert.equal(await a.body.inputValue(), 'Bob · Dokument **heute** prüfen')
  await a.click('Im Team speichern')
  await a.d.getByText('Version 1', { exact: true }).waitFor()
  await a.click('Neuer Eintrag')
  await a.d.getByLabel('Inhaltstyp').selectOption('Agentenprofil')
  await a.title.fill('Dialog')
  await a.body.fill('Fragen sammeln')
  await a.click('Im Team speichern')
  await a.click('Als lokales Profil prüfen')
  assert.equal(await a.p.getByLabel('Agentenname').inputValue(), 'Dialog')
  assert.equal(await a.p.getByLabel('Rollenhinweise').inputValue(), 'Fragen sammeln')
  assert.equal(await a.p.getByLabel('Position', { exact: true }).inputValue(), '')
  assert.equal(
    await a.p.evaluate(async () => (await window.nexus.snapshot()).team.agents.length),
    0,
  )
  await b.click('Trennen')
  await b.d.getByLabel('Persönlicher Schlüssel').waitFor()
  assert.equal(await b.p.evaluate(() => window.nexus.teamExchange({ action: 'read' })), null)
  assert.deepEqual(errors, [])
  console.log('Zwei Profile, Aufgaben, Konflikte, Freigabe und Trennung OK')
} finally {
  for (const app of apps.reverse()) await app.close()
  const closing = once(server, 'close')
  server.close()
  server.closeAllConnections()
  await closing
  await rm(root, { recursive: true, force: true, maxRetries: 6 })
}
