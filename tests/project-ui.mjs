import { _electron } from 'playwright'
import { mkdtemp, readFile, writeFile, mkdir, rm, readdir, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { truly } from './truly.mjs'
const profile = realpathSync.native(await mkdtemp(join(tmpdir(), 'nexus-project-ui-')))
const root = join(profile, 'sample')
await mkdir(join(root, 'src'), { recursive: true })
const file = join(root, 'src', 'demo.ts')
await writeFile(file, 'alt\r\n')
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
        GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
      },
    },
  )
const git = (...args) => runGit(root, ...args)
git('init', '-q', '-b', 'main')
git('config', 'user.name', 'Test')
git('config', 'user.email', 'test@example.invalid')
await writeFile(join(root, 'plan.txt'), 'alt\n')
await writeFile(join(root, 'alt-name.txt'), 'Inhalt\n')
git('add', '-A')
git('commit', '-q', '-m', 'Basis')
const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
// The permissions UI needs a position even when the packaged app has no test adapter.
{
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
  const branchTitle = page.locator('.workspace .git > .bar > b')
  const gitRow = (name) => page.getByRole('button', { name, exact: true })
  await click('Git')
  await branchTitle.getByText('main', { exact: true }).waitFor()
  await gitPane.getByText('Keine Änderungen').waitFor()
  await gitPane.getByText(/Schreibgeschützt: Vormerken, Commit, Branch anlegen/).waitFor()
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
  const stageInfo = page.locator('.workspace .git .stageInfo')
  const confirm = page.locator('.workspace .commit .confirm')
  const commitButton = page.getByRole('button', { name: 'Commit ausführen', exact: true })
  const headBefore = git('rev-parse', 'HEAD').trim()
  const lockedId = await page.evaluate(async () => (await window.nexus.projects())[0].id)
  const denied = await page.evaluate(
    async ({ id }) => {
      const call = async (fn) => {
        try {
          await fn()
          return ''
        } catch (e) {
          return e.message
        }
      }
      return {
        stage: await call(() => window.nexus.gitStage({ id, paths: ['plan.txt'] })),
        commit: await call(() =>
          window.nexus.gitCommit({
            id,
            message: 'x',
            reference: '00000000-0000-4000-8000-000000000000',
            foreign: false,
            sensitive: false,
          }),
        ),
        create: await call(() => window.nexus.gitCreateBranch({ id, name: 'gesperrt' })),
        switch: await call(() => window.nexus.gitSwitchBranch({ id, name: 'main' })),
        fetch: await call(() => window.nexus.gitFetch(id)),
        pull: await call(() => window.nexus.gitPull(id)),
        push: await call(() =>
          window.nexus.gitPush({ id, reference: '00000000-0000-4000-8000-000000000000' }),
        ),
        resolve: await call(() =>
          window.nexus.gitResolve({
            id,
            path: 'plan.txt',
            reference: '00000000-0000-4000-8000-000000000000',
          }),
        ),
      }
    },
    { id: lockedId },
  )
  for (const message of Object.values(denied)) assert.match(message, /schreibgeschützt/)
  await page.getByLabel('Vormerken: plan.txt', { exact: true }).check()
  assert.ok(await page.getByRole('button', { name: 'Vormerken', exact: true }).isDisabled())
  await click('Bearbeiten erlauben')
  await gitPane.getByText(/Freigegeben: Editor und Git-Schreiben/).waitFor()
  await page.getByLabel('Vormerken: frisch.txt', { exact: true }).check()
  await click('Vormerken')
  await stageInfo.getByText('Index verglichen: vorher 2 · nachher 4').waitFor()
  await stageInfo.getByText('Neu vorgemerkt: frisch.txt, plan.txt').waitFor()
  await stageInfo.getByText('Fremd vorgemerkt: neu-name.txt, notiz.txt').waitFor()
  await gitRow('Index: plan.txt').waitFor()
  await gitRow('Index: frisch.txt').waitFor()
  await gitRow('Index: notiz.txt').waitFor()
  await page.getByLabel('Commit-Nachricht').fill('Testcommit')
  await click('Commit prüfen')
  await confirm.getByText('notiz.txt · fremd vorgemerkt').waitFor()
  assert.ok(await commitButton.isDisabled())
  await click('Abbrechen')
  assert.equal(git('rev-parse', 'HEAD').trim(), headBefore)
  await gitRow('Index: plan.txt').waitFor()
  await gitRow('Index: frisch.txt').waitFor()
  assert.deepEqual(git('diff', '--cached', '--name-only').trim().split('\n').sort(), [
    'frisch.txt',
    'neu-name.txt',
    'notiz.txt',
    'plan.txt',
  ])
  await click('Commit prüfen')
  await page.getByLabel('Fremd vorgemerkte Dateien mit committen', { exact: true }).check()
  await click('Commit ausführen')
  await gitPane.getByText(/Commit [0-9a-f]{7} · 4 Dateien/).waitFor()
  await gitRow('Index: plan.txt').waitFor({ state: 'hidden' })
  assert.equal(git('log', '-1', '--format=%s').trim(), 'Testcommit')
  assert.deepEqual(
    git('diff', '--no-renames', '--name-status', 'HEAD~1', 'HEAD').trim().split('\n').sort(),
    ['A\tfrisch.txt', 'A\tnotiz.txt', 'A\tneu-name.txt', 'D\talt-name.txt', 'M\tplan.txt'].sort(),
  )
  assert.equal(git('show', 'HEAD:frisch.txt'), 'frisch\n')
  assert.equal(git('show', 'HEAD:notiz.txt'), 'vorgemerkt\n')
  assert.match(git('status', '--porcelain').trim(), /^\?\? bild\.bin$/)
  await writeFile(join(root, 'privat.key'), 'geheim\n')
  await gitPane.getByRole('button', { name: 'Git-Status aktualisieren' }).click()
  await gitRow('Neu: privat.key').waitFor()
  await page.getByLabel('Vormerken: privat.key', { exact: true }).check()
  await click('Vormerken')
  await stageInfo.getByText('Index verglichen: vorher 0 · nachher 1').waitFor()
  await stageInfo.getByText('Sensible Namen: privat.key').waitFor()
  await gitRow('Index: privat.key').waitFor()
  await page.getByLabel('Commit-Nachricht').fill('Schlüssel')
  await click('Commit prüfen')
  await confirm.getByText('privat.key · sensibler Name').waitFor()
  assert.ok(await commitButton.isDisabled())
  await click('Abbrechen')
  await gitRow('Index: privat.key').waitFor()
  assert.equal(git('log', '-1', '--format=%s').trim(), 'Testcommit')
  await click('Commit prüfen')
  await page.getByLabel('Sensible Namen mit committen', { exact: true }).check()
  await click('Commit ausführen')
  await gitPane.getByText(/Commit [0-9a-f]{7} · 1 Datei/).waitFor()
  await gitRow('Index: privat.key').waitFor({ state: 'hidden' })
  assert.equal(git('log', '-1', '--format=%s').trim(), 'Schlüssel')
  assert.equal(git('show', 'HEAD:privat.key'), 'geheim\n')
  assert.match(git('status', '--porcelain').trim(), /^\?\? bild\.bin$/)
  await writeFile(join(root, '.env'), 'TARNSECRET\n')
  git('add', '.env')
  git('commit', '-q', '-m', 'Umgebung')
  git('mv', '.env', 'offen.txt')
  await mkdir(join(root, 'konfig'))
  await writeFile(join(root, 'konfig', '.env.production'), 'TARNSECRET-PROD\n')
  await gitPane.getByRole('button', { name: 'Git-Status aktualisieren' }).click()
  await gitRow('Index: .env → offen.txt').waitFor()
  await gitRow('Index: .env → offen.txt').getByText('sensibel', { exact: true }).waitFor()
  await gitRow('Neu: konfig/.env.production').waitFor()
  await gitRow('Neu: konfig/.env.production').getByText('sensibel', { exact: true }).waitFor()
  await page.getByLabel('Vormerken: konfig/.env.production', { exact: true }).check()
  await gitPane
    .getByText('Sensible Namen: konfig/.env.production – vor dem Vormerken prüfen.')
    .waitFor()
  await click('Vormerken')
  await stageInfo.getByText('Sensible Namen: .env, konfig/.env.production').waitFor()
  await gitRow('Index: .env → offen.txt').waitFor()
  await gitRow('Index: konfig/.env.production').waitFor()
  await page.getByLabel('Commit-Nachricht').fill('Umgebung')
  await click('Commit prüfen')
  await confirm.getByText('konfig/.env.production · sensibler Name').waitFor()
  await confirm.getByText('Sensibler Name an der Umbenennung beteiligt: .env').waitFor()
  assert.ok(await commitButton.isDisabled())
  await page.getByLabel('Fremd vorgemerkte Dateien mit committen', { exact: true }).check()
  await page.getByLabel('Sensible Namen mit committen', { exact: true }).check()
  await click('Commit ausführen')
  await gitPane.getByText(/Commit [0-9a-f]{7} · 2 Dateien/).waitFor()
  assert.equal(git('log', '-1', '--format=%s').trim(), 'Umgebung')
  assert.equal(git('show', 'HEAD:offen.txt'), 'TARNSECRET\n')
  assert.match(git('status', '--porcelain').trim(), /^\?\? bild\.bin$/)
  const branchPane = page.locator('.workspace .git .branches')
  await branchPane.getByText('main', { exact: true }).waitFor()
  const branchInput = page.getByLabel('Neuer Branchname')
  await branchInput.fill('bad name')
  await branchPane.getByText('Ungültiger Branchname.', { exact: true }).waitFor()
  assert.ok(await page.getByRole('button', { name: 'Branch anlegen', exact: true }).isDisabled())
  await branchInput.fill('nebenzweig')
  await click('Branch anlegen')
  await branchPane.getByText('nebenzweig', { exact: true }).waitFor()
  assert.equal(git('branch', '--show-current').trim(), 'main')
  assert.equal(git('rev-parse', 'nebenzweig').trim(), git('rev-parse', 'HEAD').trim())
  await page.getByRole('button', { name: 'Zu nebenzweig wechseln', exact: true }).click()
  await page.getByText(/Ungesicherte Änderungen/).waitFor()
  assert.equal(git('branch', '--show-current').trim(), 'main')
  assert.match(git('status', '--porcelain').trim(), /^\?\? bild\.bin$/)
  assert.equal(git('stash', 'list').trim(), '')
  await rm(join(root, 'bild.bin'))
  await gitPane.getByRole('button', { name: 'Git-Status aktualisieren' }).click()
  await gitPane.getByText('Keine Änderungen').waitFor()
  await page.getByRole('button', { name: 'Zu nebenzweig wechseln', exact: true }).click()
  await page.waitForFunction(
    () => document.querySelector('.workspace .git > .bar > b')?.textContent === 'nebenzweig',
  )
  assert.equal(git('branch', '--show-current').trim(), 'nebenzweig')
  assert.equal(git('status', '--porcelain').trim(), '')
  await page.getByRole('button', { name: 'Zu main wechseln', exact: true }).click()
  await page.waitForFunction(
    () => document.querySelector('.workspace .git > .bar > b')?.textContent === 'main',
  )
  assert.equal(git('branch', '--show-current').trim(), 'main')
  assert.equal(git('stash', 'list').trim(), '')
  assert.equal((await branchTitle.textContent()).trim(), 'main')
  const remote = join(profile, 'remote.git')
  runGit(profile, 'init', '-q', '--bare', '-b', 'main', remote)
  const second = join(profile, 'zweit')
  runGit(root, 'remote', 'add', 'origin', remote)
  runGit(root, 'push', '-q', '-u', 'origin', 'main')
  runGit(profile, 'clone', '-q', remote, second)
  const syncPane = page.locator('.workspace .git .sync')
  const refreshGit = () => gitPane.getByRole('button', { name: 'Git-Status aktualisieren' }).click()
  const fetchButton = syncPane.getByRole('button', { name: 'Abrufen', exact: true })
  const pullButton = syncPane.getByRole('button', { name: 'Fast-forward', exact: true })
  const missing = join(profile, 'fehlt.git')
  git('remote', 'set-url', 'origin', missing)
  await refreshGit()
  await syncPane.getByText(/Remote: origin · .*fehlt\.git$/).waitFor()
  await syncPane.getByText('Branch: main · Upstream: origin/main', { exact: true }).waitFor()
  await syncPane.getByText('Abweichung: ↑0 ↓0 · auf dem neuesten Stand', { exact: true }).waitFor()
  assert.ok(await pullButton.isDisabled())
  git('remote', 'set-url', 'origin', remote)
  await refreshGit()
  await syncPane.getByText(/Remote: origin · .*remote\.git$/).waitFor()
  await writeFile(join(second, 'remote.txt'), 'vom Remote\n')
  runGit(second, 'add', '-A')
  runGit(second, 'commit', '-q', '-m', 'Remote-Änderung')
  runGit(second, 'push', '-q', 'origin', 'main')
  const remoteHead = runGit(second, 'rev-parse', 'HEAD').trim()
  const localBefore = git('rev-parse', 'HEAD').trim()
  await refreshGit()
  await syncPane.getByText('Abweichung: ↑0 ↓0 · auf dem neuesten Stand', { exact: true }).waitFor()
  assert.equal(existsSync(join(root, 'remote.txt')), false)
  assert.ok(await pullButton.isDisabled())
  await fetchButton.click()
  await syncPane.getByText('Abweichung: ↑0 ↓1 · Fast-forward möglich', { exact: true }).waitFor()
  await syncPane.getByText('Abgerufen · ↑0 ↓1 · Fast-forward möglich', { exact: true }).waitFor()
  assert.equal(existsSync(join(root, 'remote.txt')), false)
  assert.equal(git('rev-parse', 'HEAD').trim(), localBefore)
  assert.ok(await pullButton.isEnabled())
  await pullButton.click()
  await syncPane.getByText(/Fast-forward ausgeführt: [0-9a-f]{7} → [0-9a-f]{7}/).waitFor()
  assert.equal(await readFile(join(root, 'remote.txt'), 'utf8'), 'vom Remote\n')
  await click('Dateien')
  await page.getByRole('button', { name: 'remote.txt', exact: true }).waitFor()
  await click('Git')
  assert.equal(git('rev-parse', 'HEAD').trim(), remoteHead)
  assert.equal(git('rev-list', '--merges', 'HEAD').trim(), '')
  assert.equal(git('stash', 'list').trim(), '')
  assert.equal(git('status', '--porcelain').trim(), '')
  await syncPane.getByText('Abweichung: ↑0 ↓0 · auf dem neuesten Stand', { exact: true }).waitFor()
  assert.ok(await pullButton.isDisabled())
  const pushButton = syncPane.getByRole('button', { name: 'Push prüfen', exact: true })
  const pushConfirm = syncPane.getByRole('group', { name: 'Push bestätigen' })
  await writeFile(join(root, 'push.txt'), 'per Push\n')
  git('add', 'push.txt')
  git('commit', '-q', '-m', 'Push-Inhalt')
  const pushedHead = git('rev-parse', 'HEAD').trim()
  await refreshGit()
  await syncPane.getByText('Abweichung: ↑1 ↓0 · lokal voraus', { exact: true }).waitFor()
  await pushButton.click()
  await pushConfirm.getByText(/Ziel: origin · .*remote\.git$/).waitFor()
  await pushConfirm
    .getByText('Branch: main → origin/main · Upstream eingerichtet', { exact: true })
    .waitFor()
  await pushConfirm.getByText('Ausgehende Commits: 1', { exact: true }).waitFor()
  await pushConfirm.locator('li').filter({ hasText: 'Push-Inhalt' }).waitFor()
  assert.equal(runGit(remote, 'rev-parse', 'refs/heads/main').trim(), remoteHead)
  await pushConfirm.getByRole('button', { name: 'Push ausführen', exact: true }).click()
  await syncPane.getByText(/Push ausgeführt: main → origin\/main · [0-9a-f]{7}/).waitFor()
  assert.equal(runGit(remote, 'rev-parse', 'refs/heads/main').trim(), pushedHead)
  assert.equal(git('rev-parse', 'HEAD').trim(), pushedHead)
  await syncPane.getByText('Abweichung: ↑0 ↓0 · auf dem neuesten Stand', { exact: true }).waitFor()
  assert.ok(await pushButton.isEnabled())
  await writeFile(join(root, 'lokal.txt'), 'lokal\n')
  git('add', 'lokal.txt')
  git('commit', '-q', '-m', 'Lokal')
  const localHead = git('rev-parse', 'HEAD').trim()
  runGit(second, 'pull', '-q', '--ff-only')
  await writeFile(join(second, 'remote2.txt'), 'Remote 2\n')
  runGit(second, 'add', '-A')
  runGit(second, 'commit', '-q', '-m', 'Remote 2')
  runGit(second, 'push', '-q', 'origin', 'main')
  const remote2Head = runGit(second, 'rev-parse', 'HEAD').trim()
  await refreshGit()
  await syncPane.getByText('Abweichung: ↑1 ↓0 · lokal voraus', { exact: true }).waitFor()
  await pushButton.click()
  await pushConfirm
    .getByText('Branch: main → origin/main · Upstream eingerichtet', { exact: true })
    .waitFor()
  await pushConfirm.locator('li').filter({ hasText: 'Lokal' }).waitFor()
  await pushConfirm.getByRole('button', { name: 'Push ausführen', exact: true }).click()
  await page
    .getByRole('alert')
    .getByText(
      /Push abgewiesen: Remote hat neuere Commits\. Zuerst abrufen\. Der lokale Commit bleibt erhalten\./,
    )
    .waitFor()
  assert.equal(runGit(remote, 'rev-parse', 'refs/heads/main').trim(), remote2Head)
  assert.equal(git('rev-parse', 'HEAD').trim(), localHead)
  assert.equal(await readFile(join(root, 'lokal.txt'), 'utf8'), 'lokal\n')
  assert.equal(existsSync(join(root, 'remote2.txt')), false)
  assert.equal(git('status', '--porcelain').trim(), '')
  assert.equal(git('stash', 'list').trim(), '')
  await fetchButton.click()
  await syncPane
    .getByText('Abweichung: ↑1 ↓1 · divergiert – keine automatische Zusammenführung', {
      exact: true,
    })
    .waitFor()
  await syncPane
    .getByText('Abgerufen · ↑1 ↓1 · divergiert – keine automatische Zusammenführung', {
      exact: true,
    })
    .waitFor()
  assert.ok(await pullButton.isDisabled())
  const divergence = await page.evaluate(
    async ({ id }) => {
      try {
        await window.nexus.gitPull(id)
        return ''
      } catch (e) {
        return e.message
      }
    },
    { id: lockedId },
  )
  assert.match(divergence, /auseinandergelaufen|Zusammenführung/)
  assert.equal(git('rev-parse', 'HEAD').trim(), localHead)
  assert.equal(git('branch', '--show-current').trim(), 'main')
  assert.equal(await readFile(join(root, 'lokal.txt'), 'utf8'), 'lokal\n')
  assert.equal(existsSync(join(root, 'remote2.txt')), false)
  assert.equal(git('status', '--porcelain').trim(), '')
  assert.equal(git('stash', 'list').trim(), '')
  git('switch', '-q', '-c', 'konflikt')
  await writeFile(join(root, 'streit.txt'), 'Basis\n')
  await writeFile(join(root, 'entfernt.txt'), 'Basis\n')
  await writeFile(join(root, 'bild.bin'), Buffer.from([0, 1, 2]))
  git('add', '-A')
  git('commit', '-q', '-m', 'Konfliktbasis')
  git('switch', '-q', '-c', 'fremd')
  await writeFile(join(root, 'streit.txt'), 'Fremd\n')
  await rm(join(root, 'entfernt.txt'))
  await writeFile(join(root, 'bild.bin'), Buffer.from([0, 9, 2]))
  git('add', '-A')
  git('commit', '-q', '-m', 'Fremd')
  git('switch', '-q', 'konflikt')
  await writeFile(join(root, 'streit.txt'), 'Lokal\n')
  await writeFile(join(root, 'entfernt.txt'), 'Lokal geändert\n')
  await writeFile(join(root, 'bild.bin'), Buffer.from([0, 7, 2]))
  git('add', '-A')
  git('commit', '-q', '-m', 'Lokal')
  let merged = true
  try {
    git('merge', 'fremd')
  } catch {
    merged = false
  }
  assert.equal(merged, false)
  await refreshGit()
  await gitRow('Konflikte: streit.txt').waitFor()
  await gitRow('Konflikte: entfernt.txt').waitFor()
  await gitRow('Konflikte: bild.bin').waitFor()
  const conflictPane = page.locator('.workspace .editor .conflictView')
  const conflictSides = conflictPane.locator('.conflictSides')
  const resolveConfirm = conflictPane.getByRole('group', { name: 'Auflösung bestätigen' })
  await gitRow('Konflikte: streit.txt').click()
  await conflictPane.getByText('Konflikt UU', { exact: true }).waitFor()
  assert.equal(
    (await conflictSides.locator('section[aria-label="Basis"] pre').textContent()).trim(),
    'Basis',
  )
  assert.equal(
    (await conflictSides.locator('section[aria-label="Lokal"] pre').textContent()).trim(),
    'Lokal',
  )
  assert.equal(
    (await conflictSides.locator('section[aria-label="Fremd"] pre').textContent()).trim(),
    'Fremd',
  )
  const resolutionText = page.getByLabel('Aufgelöster Dateiinhalt')
  assert.match(await resolutionText.inputValue(), /<<<<<<</)
  await resolutionText.fill('Gemeinsam gelöst\n')
  await conflictPane.getByRole('button', { name: 'Auflösung prüfen', exact: true }).click()
  await resolveConfirm.getByText(/manueller Text · wird vorgemerkt/).waitFor()
  assert.equal(
    (await resolveConfirm.getByLabel('Auflösung Vorschau').textContent()).trim(),
    'Gemeinsam gelöst',
  )
  assert.match(await readFile(join(root, 'streit.txt'), 'utf8'), /<<<<<<</)
  await resolveConfirm.getByRole('button', { name: 'Auflösung vormerken', exact: true }).click()
  await gitPane.getByText(/Konflikt aufgelöst und vorgemerkt: streit\.txt/).waitFor()
  await gitRow('Index: streit.txt').waitFor()
  assert.equal(await readFile(join(root, 'streit.txt'), 'utf8'), 'Gemeinsam gelöst\n')
  assert.equal(git('ls-files', '-u', 'streit.txt').trim(), '')
  await gitRow('Konflikte: entfernt.txt').click()
  await conflictPane.getByText('Konflikt UD', { exact: true }).waitFor()
  await conflictSides
    .locator('section[aria-label="Fremd"]')
    .getByText('gelöscht', { exact: true })
    .waitFor()
  await conflictPane.getByRole('button', { name: 'Datei löschen', exact: true }).click()
  await resolveConfirm.getByText(/Datei wird gelöscht/).waitFor()
  assert.equal(existsSync(join(root, 'entfernt.txt')), true)
  await resolveConfirm.getByRole('button', { name: 'Auflösung vormerken', exact: true }).click()
  await gitPane.getByText(/als gelöscht vorgemerkt: entfernt\.txt/).waitFor()
  await gitRow('Index: entfernt.txt').waitFor()
  assert.equal(existsSync(join(root, 'entfernt.txt')), false)
  assert.equal(git('ls-files', 'entfernt.txt').trim(), '')
  await gitRow('Konflikte: bild.bin').click()
  await conflictPane.getByText('Konflikt UU', { exact: true }).waitFor()
  await conflictSides
    .locator('section[aria-label="Basis"]')
    .getByText(/Binärdatei · 3 Bytes/)
    .waitFor()
  const localBinary = await readFile(join(root, 'bild.bin'))
  await conflictPane
    .getByRole('button', { name: 'Fremde Fassung übernehmen', exact: true })
    .click()
  await resolveConfirm.getByText(/fremde Fassung · wird vorgemerkt · 3 Bytes/).waitFor()
  await resolveConfirm.getByText('Binärdatei · keine Textvorschau', { exact: true }).waitFor()
  assert.equal(Buffer.compare(await readFile(join(root, 'bild.bin')), localBinary), 0)
  await resolveConfirm.getByRole('button', { name: 'Auflösung vormerken', exact: true }).click()
  await gitPane.getByText(/Konflikt aufgelöst und vorgemerkt: bild\.bin/).waitFor()
  await gitRow('Index: bild.bin').waitFor()
  assert.equal(
    Buffer.compare(await readFile(join(root, 'bild.bin')), Buffer.from([0, 9, 2])),
    0,
  )
  assert.equal(git('ls-files', '-u').trim(), '')
  git('merge', '--abort')
  git('switch', '-q', 'main')
  await refreshGit()
  await gitPane.getByText('Keine Änderungen').waitFor()
  await click('Rechte')
  const rightSelect = page.getByLabel('Test: Dateien löschen')
  await rightSelect.waitFor()
  assert.equal(
    await page
      .locator('.workspace .rights section')
      .first()
      .locator('.rule')
      .filter({ hasText: 'hier ohne Wirkung' })
      .count(),
    11,
  )
  if (process.env.RIGHTS_PREVIEW) await page.screenshot({ path: process.env.RIGHTS_PREVIEW })
  assert.equal(await page.getByLabel('Test: Dateien lesen').inputValue(), 'default')
  await rightSelect.selectOption('allow')
  await truly(page, async () => {
    const rows = await window.nexus.projectRights()
    return rows.length === 1 && rows[0].action === 'filesDelete' && rows[0].policy === 'allow'
  })
  await rightSelect.selectOption('deny')
  await truly(page, async () => {
    const rows = await window.nexus.projectRights()
    return rows.length === 1 && rows[0].policy === 'deny'
  })
  await rightSelect.selectOption('default')
  await truly(page, async () => (await window.nexus.projectRights()).length === 0)
  await click('Dateien')
  await click('src')
  await click('demo.ts')
  const editor = page.getByLabel('Dateiinhalt')
  assert.ok(await editor.isEditable())
  await click('Sperren')
  assert.ok(!(await editor.isEditable()))
  await click('Bearbeiten erlauben')
  await page.getByText('Sperren', { exact: true }).waitFor()
  const draftEditor = page.getByLabel('Dateiinhalt')
  await draftEditor.fill('Ungespeicherter Entwurf')
  await click('Git')
  await branchPane.getByText('nebenzweig', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Zu nebenzweig wechseln', exact: true }).click()
  await page
    .getByRole('alert')
    .getByText(/Ungespeicherter Entwurf/)
    .waitFor()
  assert.equal(git('branch', '--show-current').trim(), 'main')
  assert.equal(git('status', '--porcelain').trim(), '')
  await click('Dateien')
  assert.equal(await draftEditor.inputValue(), 'Ungespeicherter Entwurf')
  await click('Verwerfen')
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
  const quelle = join(profile, 'quelle')
  await mkdir(quelle)
  runGit(quelle, 'init', '-q', '-b', 'main')
  await writeFile(join(quelle, 'quelle.txt'), 'aus dem Klon\n')
  runGit(quelle, 'add', '-A')
  runGit(quelle, 'commit', '-q', '-m', 'Basis')
  const ziel = join(profile, 'ziel')
  await mkdir(ziel)
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
  }, ziel)
  await click('Klonen')
  await page.getByLabel('Repository-Adresse').fill(quelle)
  await click('Ziel wählen')
  await page.waitForFunction(
    (dir) => document.querySelector('.workspace input[aria-label="Zielordner"]')?.value === dir,
    ziel,
  )
  assert.equal(await page.getByLabel('Zielordner').inputValue(), ziel)
  await click('Klonen starten')
  await page.getByRole('button', { name: 'quelle.txt', exact: true }).waitFor()
  assert.equal(await readFile(join(ziel, 'quelle.txt'), 'utf8'), 'aus dem Klon\n')
  assert.match(
    await page
      .locator('.workspace select[aria-label="Projektordner"]')
      .evaluate((node) => node.selectedOptions[0].textContent),
    /ziel/,
  )
  const frei = join(profile, 'frei')
  await mkdir(frei)
  const abgelehnt = await page.evaluate(
    async ({ source, target }) => {
      try {
        await window.nexus.cloneRepo({ source, target })
        return ''
      } catch (e) {
        return e.message
      }
    },
    { source: quelle, target: frei },
  )
  assert.match(abgelehnt, /nicht aus der Auswahl/)
  assert.deepEqual(await readdir(frei), [])
  await click('Klonen')
  await page.getByLabel('Repository-Adresse').fill(quelle)
  const getauscht = join(profile, 'getauscht')
  await mkdir(getauscht)
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
  }, getauscht)
  await click('Ziel wählen')
  await page.waitForFunction(
    (dir) => document.querySelector('.workspace input[aria-label="Zielordner"]')?.value === dir,
    getauscht,
  )
  await rename(getauscht, getauscht + '-alt')
  await mkdir(getauscht)
  await click('Klonen starten')
  await page.getByText(/Zielordner wurde ausgewechselt/).waitFor()
  assert.deepEqual(await readdir(getauscht), [])
  await click('Zurück')
  await page.getByRole('button', { name: 'quelle.txt', exact: true }).waitFor()
  await click('Klonen')
  await page.getByLabel('Repository-Adresse').fill(quelle)
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
  }, root)
  await click('Ziel wählen')
  await page.waitForFunction(
    (dir) => document.querySelector('.workspace input[aria-label="Zielordner"]')?.value === dir,
    root,
  )
  await click('Klonen starten')
  await page.getByText(/Zielordner ist nicht leer/).waitFor()
  assert.equal(await readFile(file, 'utf8'), 'extern')
  await click('Zurück')
  await page.getByRole('button', { name: 'quelle.txt', exact: true }).waitFor()
  console.log(
    'Explorer, Rechte, CRLF, Vorschau, Speichern, Rücknahme, Konflikte mit Auflösung, Anlage, Vormerken, Commit, Branches, Abrufen, Fast-forward, Push und Klonen OK',
  )
} finally {
  await app.close()
}
