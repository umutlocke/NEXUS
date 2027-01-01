import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { copyFile, mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const base = await mkdtemp(join(tmpdir(), 'nexus-profiles-'))
const dest = join(base, 'transfer.json')
const download = join(base, 'download.json')
const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
async function withApp(id, action) {
  const app = await _electron.launch({
    executablePath,
    args: [
      ...(executablePath ? [] : ['.']),
      '--smoke',
      '--user-data-dir=' + join(base, id),
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
  try {
    const page = await app.firstWindow()
    await enterComposer(page)
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.setDefaultTimeout(18000)
    await page.locator('.composer textarea').waitFor()
    if (executablePath) assert.ok(await app.evaluate(({ app }) => app.isPackaged))
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    const agents = () => page.evaluate(async () => (await window.nexus.snapshot()).team.agents)
    await action({ page, app, click, agents })
    assert.deepEqual(errors, [])
  } finally {
    await app.close()
  }
}
const seed = async (page, second) =>
  page.evaluate(async (second) => {
    const api = window.nexus
    await api.saveTeam({
      type: 'agent',
      name: 'Atlas',
      provider: 'codex',
      position: null,
      model: '',
      instructions: 'Hinweis A',
    })
    if (second)
      await api.saveTeam({
        type: 'agent',
        name: 'Nova',
        provider: 'claude',
        position: null,
        model: 'sonnet',
        instructions: 'Hinweis B',
      })
    await api.editNote({ type: 'save', form: { title: 'Intern', body: 'VERTRAULICH' } })
  }, second)
let source
await withApp('sender', async ({ page, app, click, agents }) => {
  await seed(page, true)
  source = await agents()
  await click('Agenten verwalten')
  await click('Austausch')
  const box = page.locator('.profileTransfer')
  await box.getByLabel(/Atlas/).check()
  await box.getByLabel(/Nova/).check()
  const preview = box.locator('pre')
  assert.doesNotMatch(
    await preview.textContent(),
    /Hinweis|VERTRAULICH|position|instructions|state|id"/,
  )
  await box.getByLabel('Rollenhinweise mitgeben').check()
  const text = await preview.textContent()
  assert.match(text, /Hinweis B/)
  await app.evaluate(({ session }, path) => {
    session.defaultSession.once('will-download', (_e, item) => item.setSavePath(path))
  }, download)
  await click('Auswahl speichern (2)')
  const deadline = Date.now() + 15000
  while ((await readFile(download, 'utf8').catch(() => undefined)) !== text) {
    if (Date.now() > deadline) throw Error('Export weicht von der Vorschau ab')
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  // Playwright removes managed downloads on close. Keep a separate copy for the receiver.
  await copyFile(download, dest)
})
await withApp('receiver', async ({ page, app, click, agents }) => {
  await seed(page, false)
  const original = (await agents())[0]
  await click('Agenten verwalten')
  await click('Austausch')
  await click('Importieren')
  const input = page.getByLabel('Profildatei', { exact: true })
  await input.setInputFiles(dest)
  const name = page.getByLabel('Lokaler Name 1')
  await name.waitFor()
  assert.equal(await name.inputValue(), 'Atlas (Kopie)')
  await name.fill('Atlas')
  const submit = page.getByRole('button', { name: 'Inaktiv importieren (2)' })
  assert.ok(await submit.isDisabled())
  await name.fill('Atlas QA')
  assert.equal(await page.getByLabel('Rollenhinweise für Atlas übernehmen').isChecked(), false)
  await page.getByLabel('Rollenhinweise für Nova übernehmen').check()
  if (process.env.PROFILE_PREVIEW) await page.screenshot({ path: process.env.PROFILE_PREVIEW })
  await input.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"id":"VERTRAULICH"}'),
  })
  await page.getByRole('alert').waitFor()
  assert.equal(await submit.count(), 0)
  assert.deepEqual(await agents(), [original])
  await input.setInputFiles(dest)
  await name.fill('Atlas QA')
  await page.getByLabel('Rollenhinweise für Nova übernehmen').check()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(930, 660))
  await page.waitForFunction(() => window.innerWidth <= 930)
  assert.ok(await page.locator('dialog.team').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await submit.click()
  await page.getByText(/2 Profile importiert/).waitFor()
  const list = await agents()
  assert.equal(list.length, 3)
  assert.deepEqual(list[0], original)
  for (const copy of list.slice(1)) {
    assert.equal(copy.state, 'inactive')
    assert.equal(copy.position, null)
    assert.ok(!source.some((a) => a.id === copy.id))
  }
  assert.equal(list[1].instructions, '')
  assert.equal(list[2].instructions, 'Hinweis B')
  assert.equal(list[2].model, 'sonnet')
  await click('Profile')
  await page.locator('.teamRow').filter({ hasText: 'Atlas QA' }).click()
  const activate = page.getByRole('button', { name: 'Aktivieren', exact: true })
  await activate.waitFor()
  await click('Positionen & Rechte')
  const template = page.getByLabel('Vorlage für die Position')
  assert.equal(await template.locator('optgroup option').count(), 17)
  await template.selectOption({ label: 'Reviewer' })
  assert.equal(await page.getByLabel('Name der Position').inputValue(), 'Reviewer')
  assert.match(await page.getByLabel('Aufgabenbeschreibung').inputValue(), /Abnahmekriterien/)
  assert.deepEqual(
    await page.locator('.rule select').evaluateAll((nodes) => nodes.map((n) => n.value)),
    [
      'ask',
      'ask',
      'ask',
      'ask',
      'deny',
      'deny',
      'deny',
      'deny',
      'deny',
      'deny',
      'deny',
      'deny',
      'deny',
      'deny',
      'deny',
    ],
  )
  assert.equal(await page.locator('.rule').filter({ hasText: 'noch ohne Funktion' }).count(), 7)
  const paid = page.locator('.rule').filter({ hasText: 'Kostenpflichtige Modelle verwenden' })
  assert.equal(await paid.locator('em').count(), 0)
  assert.equal(await paid.locator('select').inputValue(), 'deny')
  await page.getByLabel('Name der Position').fill('Qualitätsprüfung')
  await page.getByLabel('Aufgabenbeschreibung').fill('Nur lokal abnehmen')
  await page.getByLabel('Internetzugriff für Online-Modelle').selectOption('deny')
  await click('Position anlegen')
  await page.locator('.teamRow').filter({ hasText: 'Qualitätsprüfung' }).waitFor()
  await click('Profile')
  const atlas = page.locator('.teamRow').filter({ hasText: 'Atlas QA' })
  await atlas.click()
  await page.getByLabel('Position', { exact: true }).selectOption({ label: 'Qualitätsprüfung' })
  assert.ok(await activate.isDisabled())
  await page.getByText('Verboten', { exact: true }).first().waitFor()
  await page.getByText('Nur lokal abnehmen', { exact: true }).waitFor()
  await click('Profil speichern')
  await atlas.filter({ hasText: 'Qualitätsprüfung' }).click()
  assert.equal(await page.getByLabel('Rollenhinweise', { exact: true }).inputValue(), '')
  if (process.env.ROLE_PREVIEW) await page.screenshot({ path: process.env.ROLE_PREVIEW })
  await click('Aktivieren')
  await atlas.filter({ hasText: 'Aktiv' }).waitFor()
  await page.getByTitle('Schließen', { exact: true }).click()
  await page.getByLabel('Profil für Codex').selectOption({ label: 'Atlas QA · Qualitätsprüfung' })
  await page.locator('.hint').filter({ hasText: 'verbietet' }).waitFor()
})
await withApp('receiver', async ({ agents, page }) => {
  const role = await page.evaluate(async () => (await window.nexus.snapshot()).team.positions[0])
  assert.equal(role.brief, 'Nur lokal abnehmen')
  assert.equal(role.policy.online, 'deny')
  const list = await agents()
  assert.equal(list.length, 3)
  assert.equal(list[2].state, 'inactive')
  assert.equal(list[2].instructions, 'Hinweis B')
})
console.log('Profilaustausch mit zwei isolierten App-Profilen und Neustart OK')
