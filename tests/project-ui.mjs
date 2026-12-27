import { _electron } from 'playwright'
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const profile = await mkdtemp(join(tmpdir(), 'nexus-project-ui-'))
const root = join(profile, 'sample')
await mkdir(join(root, 'src'), { recursive: true })
const file = join(root, 'src', 'demo.ts')
await writeFile(file, 'alt\r\n')
const git = (...args) =>
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'core.autocrlf=false',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
      },
    },
  )
git('init', '-q', '-b', 'main')
await writeFile(join(root, 'plan.txt'), 'alt\n')
await writeFile(join(root, 'alt-name.txt'), 'Inhalt\n')
git('add', '-A')
git('commit', '-q', '-m', 'Basis')
const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
if (!executablePath) {
  const { History } = await import('../dist/core/history.js')
  const db = new History(join(profile, 'nexus.sqlite'))
  const position = db.team.save({
    type: 'position',
    name: 'Test',
    unit: null,
    policy: {
      online: 'ask',
      review: 'allow',
      context: 'ask',
      contact: 'allow',
      filesRead: 'allow',
      filesEdit: 'allow',
    },
  })
  db.team.save({
    type: 'agent',
    name: 'Ada',
    provider: 'codex',
    position,
    model: 'mini',
    instructions: '',
  })
  db.close()
}
const app = await _electron.launch({
  executablePath,
  args: [
    ...(executablePath ? [] : ['tests/project-host.cjs']),
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
  timeout: 35000,
})
try {
  await app.evaluate(({ dialog }, root) => {
    dialog.showOpenDialogSync = () => [root]
    dialog.showMessageBoxSync = () => 1
  }, root)
  const page = await app.firstWindow()
  page.setDefaultTimeout(18000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Projekte')
  await click('Ordner öffnen')
  const gitPane = page.locator('.workspace .git')
  const gitRow = (name) => page.getByRole('button', { name, exact: true })
  await click('Git')
  await gitPane.getByText('main', { exact: true }).waitFor()
  await gitPane.getByText('Keine Änderungen').waitFor()
  await writeFile(join(root, 'plan.txt'), 'geändert\n')
  await writeFile(join(root, 'frisch.txt'), 'frisch\n')
  await writeFile(join(root, 'bild.bin'), Buffer.from([0, 1, 2, 3]))
  await writeFile(join(root, 'notiz.txt'), 'vorgemerkt\n')
  git('add', 'notiz.txt')
  git('mv', 'alt-name.txt', 'neu-name.txt')
  await gitPane.getByRole('button', { name: 'Git-Status aktualisieren' }).click()
  await gitRow('Index: notiz.txt').waitFor()
  await gitRow('Index: alt-name.txt → neu-name.txt').waitFor()
  await gitRow('Arbeitsbaum: plan.txt').waitFor()
  await gitRow('Neu: frisch.txt').waitFor()
  await gitRow('Neu: bild.bin').waitFor()
  await gitRow('Arbeitsbaum: plan.txt').click()
  const patch = page.getByLabel('Diff')
  await patch.waitFor()
  assert.match(await patch.textContent(), /-alt/)
  assert.match(await patch.textContent(), /\+geändert/)
  await gitRow('Index: alt-name.txt → neu-name.txt').click()
  await patch.getByText(/rename to neu-name.txt/).waitFor()
  assert.match(await patch.textContent(), /rename from alt-name.txt/)
  await gitRow('Neu: bild.bin').click()
  await page.locator('.workspace .editor').getByText('Binärdatei', { exact: true }).waitFor()
  await click('Diff schließen')
  await click('Rechte')
  const rightSelect = page.getByLabel('Test: Dateien löschen')
  await rightSelect.waitFor()
  assert.equal(await page.getByLabel('Test: Dateien lesen').inputValue(), 'default')
  await rightSelect.selectOption('allow')
  await page.waitForFunction(async () => {
    const rows = await window.nexus.projectRights()
    return rows.length === 1 && rows[0].action === 'filesDelete' && rows[0].policy === 'allow'
  })
  await rightSelect.selectOption('deny')
  await page.waitForFunction(async () => {
    const rows = await window.nexus.projectRights()
    return rows.length === 1 && rows[0].policy === 'deny'
  })
  await rightSelect.selectOption('default')
  await page.waitForFunction(async () => (await window.nexus.projectRights()).length === 0)
  await click('Dateien')
  await click('src')
  await click('demo.ts')
  const editor = page.getByLabel('Dateiinhalt')
  assert.ok(!(await editor.isEditable()))
  await click('Bearbeiten erlauben')
  await click('Sperren')
  await click('Bearbeiten erlauben')
  await page.getByText('Sperren', { exact: true }).waitFor()
  if (!executablePath) {
    await page.getByText('Agentenvorschlag', { exact: true }).click()
    await page.getByLabel('Dateiprofil').selectOption({ index: 1 })
    await page.getByLabel('Änderungsauftrag').fill('Kommentar ergänzen')
    await click('Vorschlag anfordern')
    await page
      .locator('.changes')
      .getByText(/Beispiel/)
      .first()
      .waitFor()
    assert.equal(await readFile(file, 'utf8'), 'alt\r\n')
    await click('Verwerfen')
  }
  await editor.fill('neu\n')
  await click('Vergleichen')
  assert.equal(await readFile(file, 'utf8'), 'alt\r\n')
  await click('Änderungen speichern')
  await page.getByText('Rückgängig', { exact: true }).waitFor()
  assert.equal(await readFile(file, 'utf8'), 'neu\r\n')
  await click('Rückgängig')
  await page.getByText('Rückgängig', { exact: true }).waitFor({ state: 'hidden' })
  assert.equal(await readFile(file, 'utf8'), 'alt\r\n')
  await editor.fill('Entwurf')
  await writeFile(file, 'extern')
  await click('Vergleichen')
  await click('Änderungen speichern')
  await page.getByText(/extern geändert/).waitFor()
  assert.equal(await readFile(file, 'utf8'), 'extern')
  await click('Weiter bearbeiten')
  assert.equal(await editor.inputValue(), 'Entwurf')
  await click('Verwerfen')
  await page.getByLabel('Neuer Dateiname').fill('neu.md')
  await click('Anlegen')
  await page.getByRole('button', { name: 'neu.md', exact: true }).waitFor()
  assert.equal(await readFile(join(root, 'src', 'neu.md'), 'utf8'), '')
  await click('Vergessen')
  await page.getByText('Lokales Projekt öffnen').waitFor()
  assert.equal(await readFile(file, 'utf8'), 'extern')
  console.log('Explorer, Rechte, CRLF, Vorschau, Speichern, Rücknahme, Konflikt und Anlage OK')
} finally {
  await app.close()
}
