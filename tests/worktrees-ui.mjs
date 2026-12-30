// Worktrees: anlegen, offene Datei anzeigen, vergleichen, konfliktfrei übernehmen, sauber entfernen.
import { _electron } from 'playwright'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const profile = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-worktrees-ui-')))
const root = join(profile, 'sample')
mkdirSync(join(root, 'src'), { recursive: true })
writeFileSync(join(root, 'src', 'demo.ts'), 'alt\n')
const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const runGit = (cwd, ...args) =>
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
      cwd,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: nullDevice,
      },
    },
  )
const git = (...args) => runGit(root, ...args)
git('init', '-q', '-b', 'main')
git('config', 'user.name', 'Test')
git('config', 'user.email', 'test@example.invalid')
git('add', '-A')
git('commit', '-q', '-m', 'Basis')

{
  const { History } = await import('../dist/core/history.js')
  const db = new History(join(profile, 'nexus.sqlite'))
  const position = db.team.save({
    type: 'position',
    name: 'Entwicklung',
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

const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
let app
try {
  app = await _electron.launch({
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
  await app.evaluate(({ dialog }, root) => {
    dialog.showOpenDialogSync = () => [root]
    dialog.showMessageBoxSync = () => 1
  }, root)
  const page = await app.firstWindow()
  page.setDefaultTimeout(18000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Projekte')
  await click('Ordner öffnen')
  await click('Bearbeiten erlauben')
  await page.getByRole('button', { name: 'Sperren', exact: true }).waitFor()
  await click('Worktrees')
  const pane = page.locator('.workspace .worktrees')
  await pane.getByText('Keine Worktrees für dieses Projekt.').waitFor()

  await page.getByLabel('Agent für Worktree').selectOption({ label: 'Ada' })
  await page.getByLabel('Aufgabe für Worktree').fill('Demo-Datei bearbeiten')
  await page.getByLabel('Branch für Worktree').fill('agent/ada')
  await click('Worktree anlegen')
  const createConfirm = page.getByRole('group', { name: 'Worktree anlegen bestätigen' })
  await createConfirm.getByText(/agent\/ada/).waitFor()
  await createConfirm.getByRole('button', { name: 'Jetzt anlegen', exact: true }).click()
  const card = pane.locator('article.worktree').filter({ hasText: 'agent/ada' })
  await card.waitFor()
  await card.getByText('Ada · Demo-Datei bearbeiten').waitFor()
  await card.getByText('Aktiv', { exact: true }).waitFor()
  const worktreePath = (await card.locator('code').textContent()).trim()
  assert.ok(existsSync(worktreePath))
  assert.notEqual(worktreePath, root)

  writeFileSync(join(worktreePath, 'src', 'demo.ts'), 'Ada ändert\n')
  await page.getByTitle('Worktrees aktualisieren').click()
  await card.getByText('geändert: src/demo.ts').waitFor()
  await click('Vergleichen')
  const result = pane.locator('.compareResult')
  await result.getByText(/Offene Änderungen im Quell-Worktree/).waitFor()
  assert.ok(await result.getByRole('button', { name: 'Übernehmen', exact: true }).isDisabled())
  assert.equal(readFileSync(join(root, 'src', 'demo.ts'), 'utf8'), 'alt\n')

  runGit(worktreePath, 'add', '-A')
  runGit(worktreePath, 'commit', '-q', '-m', 'Ada Arbeit')
  await page.getByTitle('Worktrees aktualisieren').click()
  await card.getByText('Keine offenen Änderungen').waitFor()
  await click('Vergleichen')
  await result.getByText('Konfliktfrei geprüft. Übernahme nach Sichtprüfung möglich.').waitFor()
  const patch = result.getByLabel('Worktree-Patch')
  await patch.waitFor()
  assert.match(await patch.textContent(), /\+Ada ändert/)
  await result.getByRole('button', { name: 'Übernehmen', exact: true }).click()
  const adoptConfirm = page.getByRole('group', { name: 'Übernahme bestätigen' })
  await adoptConfirm.getByText(/Quell-Worktree und sein Branch bleiben erhalten/).waitFor()
  await adoptConfirm.getByRole('button', { name: 'Jetzt übernehmen', exact: true }).click()
  await pane.getByRole('status').filter({ hasText: 'Übernommen als Commit' }).waitFor()
  assert.equal(readFileSync(join(root, 'src', 'demo.ts'), 'utf8'), 'Ada ändert\n')
  assert.equal(runGit(root, 'status', '--porcelain').trim(), '')
  await card.waitFor()

  writeFileSync(join(worktreePath, 'src', 'offen.txt'), 'Nicht gesichert\n')
  await page.getByTitle('Worktrees aktualisieren').click()
  await card.getByText('neu: src/offen.txt').waitFor()
  await card.getByRole('button', { name: 'Entfernen', exact: true }).click()
  await pane
    .getByRole('alert')
    .filter({ hasText: /offene Änderung/ })
    .waitFor()
  assert.equal(await page.getByRole('group', { name: 'Worktree entfernen bestätigen' }).count(), 0)
  assert.ok(existsSync(worktreePath))
  rmSync(join(worktreePath, 'src', 'offen.txt'))
  await page.getByTitle('Worktrees aktualisieren').click()
  await card.getByText('Keine offenen Änderungen').waitFor()
  await card.getByRole('button', { name: 'Entfernen', exact: true }).click()
  const removeConfirm = page.getByRole('group', { name: 'Worktree entfernen bestätigen' })
  await removeConfirm.getByText(worktreePath).waitFor()
  await removeConfirm.getByText(/Branch bleibt erhalten/).waitFor()
  await removeConfirm.getByRole('button', { name: 'Jetzt entfernen', exact: true }).click()
  await pane.getByRole('status').filter({ hasText: 'Worktree entfernt' }).waitFor()
  await pane.getByText('Keine Worktrees für dieses Projekt.').waitFor()
  assert.equal(existsSync(worktreePath), false)
  assert.match(git('branch', '--list', 'agent/ada'), /agent\/ada/)
  assert.equal(errors.length, 0, 'Seitenfehler: ' + errors.join('; '))
  console.log('worktrees-ui: ok')
} finally {
  await app?.close().catch(() => {})
  rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 })
}
