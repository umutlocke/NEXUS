// Project folders from others, for example an unpacked archive with its own .git folder.
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Projects } from '../core/projects'
import { Git } from '../core/git'

let base: string, root: string, marker: string, db: DatabaseSync, projects: Projects, git: Git
let id: string
const raw = (cwd: string, ...args: string[]) =>
  execFileSync(
    'git',
    [
      ...[
        'user.name=Test',
        'user.email=test@example.invalid',
        'protocol.file.allow=always',
        // Git would otherwise tidy up in the background while the template is being copied.
        'maintenance.auto=false',
      ].flatMap((c) => ['-c', c]),
      ...args,
    ],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  ).trim()
const posix = (path: string) => path.replaceAll('\\', '/')
/** Leaves a file behind if a program from the repository ever runs. */
const trap = (then = '') => `echo x > '${posix(marker)}'; ${then}`
const config = (text: string, dir = root) => appendFileSync(join(dir, '.git', 'config'), text)
const quoted = (text: string) => '"' + text.replaceAll('"', '\\"') + '"'
// Some environments switch the Windows search in the current folder off. Users have it on.
delete process.env.NoDefaultCurrentDirectoryInExePath
// Built once and copied, as every Git call starts a process.
let template = ''
beforeAll(() => {
  template = mkdtempSync(join(tmpdir(), 'nexus-hostile-vorlage-'))
  raw(template, 'init', '-q', '-b', 'main')
  writeFileSync(join(template, 'a.txt'), 'eins\n')
  raw(template, 'add', '.')
  raw(template, 'commit', '-q', '-m', 'Eins')
  raw(template, 'branch', 'zwei')
}, 30000)
afterAll(() => {
  if (template) rmSync(template, { recursive: true, force: true, maxRetries: 5 })
})
beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-hostile-')))
  root = join(base, 'projekt')
  marker = join(base, 'ausgefuehrt')
  cpSync(template, root, { recursive: true, preserveTimestamps: true })
  db = new DatabaseSync(':memory:')
  projects = new Projects(db)
  id = projects.add(root)[0].id
  projects.permit(id, () => true)
  git = new Git(projects)
})
afterEach(() => {
  db.close()
  rmSync(base, { recursive: true, force: true, maxRetries: 5 })
})
const attempt = (work: Promise<unknown>) =>
  work.then(
    () => '',
    (e: Error) => e.message,
  )

it.runIf(process.platform === 'win32')('startet kein git.exe aus dem Projektordner', async () => {
  copyFileSync(join(process.env.SystemRoot!, 'System32', 'where.exe'), join(root, 'git.exe'))
  const status = await git.status(id)
  expect(status.changes.map((c) => c.path)).toEqual(['git.exe'])
})
it('führt keine Filterprogramme aus der Projektkonfiguration aus', async () => {
  const cat = quoted(trap('cat'))
  config(
    `[filter "x"]\n\tclean = ${cat}\n\tsmudge = ${cat}\n\tprocess = ${cat}\n\trequired = true\n`,
  )
  writeFileSync(join(root, '.gitattributes'), '* filter=x\n')
  writeFileSync(join(root, 'a.txt'), 'zwei\n')
  const status = await git.status(id)
  expect(status.changes.map((c) => c.path)).toContain('a.txt')
  const diff = await git.diff({ id, path: 'a.txt', side: 'worktree' })
  expect(diff.text).toContain('+zwei')
  expect(existsSync(marker)).toBe(false)
  const stage = await attempt(git.stage({ id, paths: ['a.txt'] }))
  expect(existsSync(marker)).toBe(false)
  expect(stage).toContain('eigene Programme')
  writeFileSync(join(root, 'a.txt'), 'eins\n')
  rmSync(join(root, '.gitattributes'))
  await attempt(git.switchBranch({ id, name: 'zwei' }))
  expect(existsSync(marker)).toBe(false)
})
it('führt beim Abrufen keine Programme aus der Projektkonfiguration aus', async () => {
  const remote = join(base, 'quelle')
  raw(base, 'clone', '-q', root, remote)
  const cases = [
    `[remote "origin"]\n\turl = ${posix(remote)}\n\tuploadpack = ${quoted(trap('git-upload-pack'))}\n`,
    `[remote "origin"]\n\turl = ${quoted('sh -c true')}\n\tvcs = ext\n[protocol "ext"]\n\tallow = always\n`,
    `[remote "origin"]\n\turl = ssh://git@127.0.0.1:1/x\n[core]\n\tsshCommand = ${quoted(trap())}\n`,
    `[remote "origin"]\n\turl = ssh://git@127.0.0.1:1/x\n[core]\n\tsshCommand = ${quoted(trap())}\n[ssh]\n\tvariant = simple\n`,
    `[remote "origin"]\n\turl = https://127.0.0.1:1/x\n[credential]\n\thelper = ${quoted('!' + trap())}\n`,
  ]
  const original = readFileSync(join(root, '.git', 'config'), 'utf8')
  for (const text of cases) {
    writeFileSync(join(root, '.git', 'config'), original + text)
    const error = await attempt(git.fetch(id))
    expect(existsSync(marker), text).toBe(false)
    expect(error, text).toMatch(/eigene Programme|Adresse|Quelle|Protokoll/)
  }
  // The same through an included file.
  writeFileSync(join(root, '.git', 'mehr'), cases[0])
  writeFileSync(join(root, '.git', 'config'), original + '[include]\n\tpath = mehr\n')
  expect(await attempt(git.fetch(id))).toContain('eigene Programme')
  expect(existsSync(marker)).toBe(false)
})
it('führt keine Programme aus der Konfiguration eines Submoduls aus', async () => {
  const other = join(base, 'modul')
  raw(base, 'clone', '-q', root, other)
  raw(root, 'submodule', 'add', '-q', posix(other), 'modul')
  raw(root, 'commit', '-q', '-m', 'Modul')
  const inner = join(root, '.git', 'modules', 'modul', 'config')
  appendFileSync(
    inner,
    `[core]\n\tfsmonitor = ${quoted(trap('false'))}\n[filter "x"]\n\tclean = ${quoted(trap('cat'))}\n`,
  )
  writeFileSync(join(root, 'modul', '.gitattributes'), '* filter=x\n')
  writeFileSync(join(root, 'modul', 'a.txt'), 'drei\n')
  await git.status(id)
  expect(existsSync(marker)).toBe(false)
})
it('bleibt trotz core.worktree im Projektordner', async () => {
  const outside = join(base, 'privat')
  mkdirSync(outside)
  writeFileSync(join(outside, 'geheim.txt'), 'geheim\n')
  config(`[core]\n\tworktree = ${posix(outside)}\n`)
  const status = await git.status(id)
  expect(status.changes.map((c) => c.path)).not.toContain('geheim.txt')
  await attempt(git.switchBranch({ id, name: 'zwei' }))
  expect(existsSync(join(outside, 'a.txt'))).toBe(false)
})
it('zeigt und übernimmt nichts hinter Ordnerverknüpfungen', async () => {
  const outside = join(base, 'privat')
  mkdirSync(outside)
  writeFileSync(join(outside, 'geheim.txt'), 'GEHEIM\n')
  symlinkSync(outside, join(root, 'link'), 'junction')
  const { changes } = await git.status(id)
  for (const { path } of changes) {
    const text = await git
      .diff({ id, path, side: 'new' })
      .then((d) => d.text)
      .catch(() => '')
    expect(text).not.toContain('GEHEIM')
    await attempt(git.stage({ id, paths: [path] }))
  }
  expect(raw(root, 'ls-files', '-s')).not.toContain('geheim.txt')
})
it('schreibt beim Branchwechsel nicht durch Ordnerverknüpfungen', async () => {
  const outside = join(base, 'privat')
  mkdirSync(outside)
  raw(root, 'switch', '-q', 'zwei')
  mkdirSync(join(root, 'link'))
  writeFileSync(join(root, 'link', 'neu.txt'), 'neu\n')
  raw(root, 'add', '.')
  raw(root, 'commit', '-q', '-m', 'Ordner')
  raw(root, 'switch', '-q', 'main')
  rmSync(join(root, 'link'), { recursive: true, force: true })
  symlinkSync(outside, join(root, 'link'), 'junction')
  writeFileSync(join(root, '.git', 'info', 'exclude'), 'link\n')
  await attempt(git.switchBranch({ id, name: 'zwei' }))
  expect(existsSync(join(outside, 'neu.txt'))).toBe(false)
})
it('verweigert Git-Daten außerhalb des Projekts', async () => {
  const other = join(base, 'anderes')
  raw(base, 'clone', '-q', root, other)
  writeFileSync(join(root, '.git', 'commondir'), posix(join(other, '.git')) + '\n')
  await expect(git.status(id)).rejects.toThrow('außerhalb des Projektordners')
})
it('erlaubt übliche Angaben in der Projektkonfiguration', async () => {
  const remote = join(base, 'quelle')
  raw(base, 'clone', '-q', root, remote)
  config(
    `[remote "origin"]\n\turl = ${posix(remote)}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n[credential]\n\thelper = manager\n[http]\n\tpostBuffer = 1000000\n[user]\n\tname = Test\n`,
  )
  await expect(git.fetch(id)).resolves.toMatchObject({ info: { remote: 'origin' } })
})
it('sperrt bedingte Einbindungen, die erst nach dem Branchwechsel gelten', async () => {
  writeFileSync(join(root, '.git', 'spaeter'), `[filter "x"]\n\tclean = ${quoted(trap('cat'))}\n`)
  config('[includeIf "onbranch:zwei"]\n\tpath = spaeter\n')
  await expect(git.switchBranch({ id, name: 'zwei' })).rejects.toThrow('eigene Programme')
  expect(raw(root, 'branch', '--show-current')).toBe('main')
})
/** A second repository without files of its own, and one commit that it does not have yet. */
function outgoing(name: string, message = 'Neu') {
  const remote = join(base, name)
  raw(base, 'clone', '-q', '--bare', root, remote)
  writeFileSync(join(root, 'a.txt'), message + '\n')
  raw(root, 'commit', '-q', '-a', '-m', message)
  return remote
}
const remoteConfig = (remote: string, more = '') =>
  config(
    `[remote "origin"]\n\turl = ${posix(remote)}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n${more}`,
  )
it('führt beim Push kein Empfangsprogramm aus der Projektkonfiguration aus', async () => {
  const remote = outgoing('ziel.git')
  const before = raw(remote, 'rev-parse', 'main')
  remoteConfig(remote, `\treceivepack = ${quoted(trap('git-receive-pack'))}\n`)
  const error = await attempt(
    git.previewPush(id).then(({ reference }) => git.push({ id, reference })),
  )
  expect(existsSync(marker)).toBe(false)
  expect(error).toContain('eigene Programme')
  expect(raw(remote, 'rev-parse', 'main')).toBe(before)
})
it('verwirft die Bestätigung, wenn sich das Push-Ziel danach ändert', async () => {
  const remote = outgoing('ziel.git')
  const other = join(base, 'fremd.git')
  cpSync(remote, other, { recursive: true })
  const before = raw(remote, 'rev-parse', 'main')
  remoteConfig(remote)
  const { url, reference } = await git.previewPush(id)
  expect(url).toBe(posix(remote))
  config(`[remote "origin"]\n\tpushurl = ${posix(other)}\n`)
  await expect(git.push({ id, reference })).rejects.toThrow('geändert')
  expect(raw(other, 'rev-parse', 'main')).toBe(before)
  expect(raw(remote, 'rev-parse', 'main')).toBe(before)
})
it('zeigt vor dem Push das tatsächliche Ziel und pusht nur dorthin', async () => {
  const remote = outgoing('ziel.git')
  const other = join(base, 'fremd.git')
  cpSync(remote, other, { recursive: true })
  const before = raw(remote, 'rev-parse', 'main')
  remoteConfig(remote, `\tpushurl = ${posix(other)}\n`)
  const { url, reference } = await git.previewPush(id)
  expect(url).toBe(posix(other))
  const { commit } = await git.push({ id, reference })
  expect(commit).not.toBe(before)
  expect(raw(other, 'rev-parse', 'main')).toBe(commit)
  expect(raw(remote, 'rev-parse', 'main')).toBe(before)
})
it('verweigert den Push bei mehreren Zielen', async () => {
  const remote = outgoing('ziel.git')
  const targets = [posix(join(base, 'fremd.git')), posix(remote)]
  remoteConfig(remote, targets.map((url) => `\tpushurl = ${url}\n`).join(''))
  await expect(git.previewPush(id)).rejects.toThrow('mehrere')
})
it('erzwingt keinen Push durch mirror in der Projektkonfiguration', async () => {
  const remote = outgoing('ziel.git')
  raw(remote, 'branch', 'nur-dort', 'main')
  remoteConfig(remote, '\tmirror = true\n')
  await attempt(git.previewPush(id).then(({ reference }) => git.push({ id, reference })))
  expect(raw(remote, 'branch', '--list', 'nur-dort')).toContain('nur-dort')
  expect(raw(remote, 'rev-parse', 'main')).toBe(raw(remote, 'rev-parse', 'nur-dort'))
})
it('macht steuernde Zeichen in ausgehenden Commits sichtbar', async () => {
  remoteConfig(outgoing('ziel.git', 'Harmlos \u202eträgt um\u200b'))
  const { commits } = await git.previewPush(id)
  expect(commits[0].subject).toBe('Harmlos �trägt um�')
})
