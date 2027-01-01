import { it, expect, afterAll, afterEach, beforeAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  readdirSync,
  existsSync,
  symlinkSync,
  realpathSync,
  renameSync,
  lstatSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { Clones, bindCloneTarget, cloneSource } from '../core/clone'
import { Git } from '../core/git'
import { gitPushRequest } from '../shared/project'
import { commitOf } from './commit-of'

const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const roots: string[] = []
let db: History | undefined

function temp(prefix = 'nexus-clone-') {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), prefix)))
  roots.push(dir)
  return dir
}
function git(cwd: string, ...args: string[]) {
  return execFileSync(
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
      '-c',
      // Git would otherwise tidy up in the background while a template is being copied.
      'maintenance.auto=false',
      '-c',
      'protocol.file.allow=always',
      ...args,
    ],
    {
      cwd,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: nullDevice,
        GIT_TERMINAL_PROMPT: '0',
      },
    },
  )
}
function sourceRepo() {
  const repo = temp('nexus-clone-src-')
  git(repo, 'init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'hallo.txt'), 'Inhalt\n')
  mkdirSync(join(repo, 'ordner'))
  writeFileSync(join(repo, 'ordner', 'teil.txt'), 'Teil\n')
  git(repo, 'add', '-A')
  git(repo, 'commit', '-q', '-m', 'Basis')
  return repo
}
function emptyTarget() {
  const target = join(temp(), 'ziel')
  mkdirSync(target)
  return target
}
function worktreeHashes(folder: string) {
  const files: Record<string, string> = {}
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir)) {
      if (!prefix && name === '.git') continue
      const full = join(dir, name)
      const rel = prefix ? prefix + '/' + name : name
      if (lstatSync(full).isDirectory()) walk(full, rel)
      else files[rel] = createHash('sha256').update(readFileSync(full)).digest('hex')
    }
  }
  walk(folder, '')
  return files
}
/** Remote with one commit and two clones. Built once and copied, as every Git call starts a process. */
let template = ''
/** The same, but the first clone ignores lokal.txt, which the remote has meanwhile added. */
let ignoring = ''
beforeAll(() => {
  template = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-clone-vorlage-')))
  const remote = join(template, 'remote.git')
  const first = join(template, 'eins')
  git(template, 'init', '-q', '--bare', '-b', 'main', remote)
  git(template, 'clone', '-q', remote, first)
  writeFileSync(join(first, 'basis.txt'), 'Basis\n')
  git(first, 'add', '-A')
  git(first, 'commit', '-q', '-m', 'Basis')
  git(first, 'push', '-q', '-u', 'origin', 'main')
  git(template, 'clone', '-q', remote, join(template, 'zwei'))
  ignoring = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-clone-vorlage-')))
  const copy = copyFixture(template, ignoring)
  writeFileSync(join(copy.first, '.gitignore'), 'lokal.txt\n')
  git(copy.first, 'add', '.gitignore')
  git(copy.first, 'commit', '-q', '-m', 'Ignorieren')
  git(copy.first, 'push', '-q', 'origin', 'main')
  git(copy.second, 'pull', '-q', '--ff-only')
  writeFileSync(join(copy.second, 'lokal.txt'), 'vom Remote\n')
  git(copy.second, 'add', '-f', 'lokal.txt')
  git(copy.second, 'commit', '-q', '-m', 'Ignorierte Datei versionieren')
  git(copy.second, 'push', '-q', 'origin', 'main')
}, 30000)
afterAll(() => {
  for (const folder of [template, ignoring])
    if (folder) rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
})
const remoteFixture = (source = template) => copyFixture(source, temp())
function copyFixture(source: string, base: string) {
  cpSync(source, base, { recursive: true, preserveTimestamps: true })
  const [first, second] = ['eins', 'zwei'].map((name) => join(base, name))
  // Git stores the address of the remote as an absolute, escaped path.
  const escaped = (path: string) => path.replaceAll('\\', '\\\\')
  for (const folder of [first, second]) {
    const config = join(folder, '.git', 'config')
    const before = readFileSync(config, 'utf8')
    const after = before.replace(escaped(source), escaped(base))
    if (after === before) throw Error('Adresse in der Vorlage nicht gefunden.')
    writeFileSync(config, after)
  }
  return { base, remote: join(base, 'remote.git'), first, second }
}
/** Commit, branch, stash and changes in one call. */
function state(repo: string) {
  const lines = git(repo, 'status', '--porcelain=v2', '--branch', '--show-stash').split('\n')
  const value = (key: string) =>
    lines.find((l) => l.startsWith('# ' + key + ' '))?.slice(key.length + 3)
  return {
    head: value('branch.oid'),
    branch: value('branch.head'),
    stash: Number(value('stash') ?? 0),
    changes: lines.filter((l) => l && !l.startsWith('#')),
  }
}
function open() {
  db = new History(':memory:')
  return db.projects
}
const text = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
afterEach(() => {
  db?.close()
  db = undefined
  while (roots.length) rmSync(roots.pop()!, { recursive: true, force: true, maxRetries: 5 })
})

it('prüft Quellen streng', () => {
  expect(cloneSource('https://example.org/team/repo.git')).toEqual({
    kind: 'https',
    address: 'https://example.org/team/repo.git',
  })
  expect(cloneSource('ssh://git@example.org/team/repo.git')).toEqual({
    kind: 'ssh',
    address: 'ssh://git@example.org/team/repo.git',
  })
  expect(cloneSource('git@example.org:team/repo.git')).toEqual({
    kind: 'ssh',
    address: 'git@example.org:team/repo.git',
  })
  const local = join(temp(), 'repo')
  expect(cloneSource(local)).toEqual({ kind: 'local', address: local })
  for (const bad of [
    '',
    'repo',
    '  https://example.org/repo.git',
    'https://example.org/repo.git\n',
    '--upload-pack=evil',
    'ext::sh -c whoami',
    'https://example.org/',
    'git@example.org:../repo.git',
    'git@example.org:-repo.git',
    '/',
  ])
    expect(() => cloneSource(bad), bad).toThrow(/Adresse|zugelassen|Repo/)
  expect(() => cloneSource('http://example.org/repo.git')).toThrow(/Nur HTTPS/)
  expect(() => cloneSource('file:///tmp/repo')).toThrow(/Nur HTTPS/)
  expect(() => cloneSource('git://example.org/repo.git')).toThrow(/Nur HTTPS/)
  expect(() => cloneSource('https://user:geheim@example.org/repo.git')).toThrow(/Zugangsdaten/)
  expect(() => cloneSource('https://ghp_geheim@example.org/repo.git')).toThrow(/Zugangsdaten/)
  expect(() => cloneSource('ssh://git:geheim@example.org/repo.git')).toThrow(/Zugangsdaten/)
  expect(() => cloneSource('https://example.org/repo.git?token=1')).toThrow(/Abfrage/)
  expect(() => cloneSource('https://example.org/repo.git#frag')).toThrow(/Abfrage/)
  expect(() => cloneSource('git@example.org:team/repo.git')).not.toThrow()
})

it('klont eine lokale Quelle in einen leeren Zielordner', async () => {
  const projects = open()
  const source = sourceRepo()
  const target = emptyTarget()
  const clones = new Clones(projects)
  const list = await clones.run({ source: realpathSync(source), target })
  expect(text(join(target, 'hallo.txt'))).toBe('Inhalt\n')
  expect(text(join(target, 'ordner', 'teil.txt'))).toBe('Teil\n')
  const real = realpathSync(target)
  expect(list[0].root).toBe(real)
  expect(list[0].writable).toBe(false)
  expect(projects.list()[0].root).toBe(real)
  const status = await new Git(projects).status(list[0].id)
  expect(status.branch).toBe('main')
  expect(status.changes).toEqual([])
  expect(clones.active).toBe(false)
  expect(text(join(source, 'hallo.txt'))).toBe('Inhalt\n')
})

it('lässt belegte Ziele und fremde Daten unangetastet', async () => {
  const projects = open()
  const source = realpathSync(sourceRepo())
  const clones = new Clones(projects)
  const occupied = temp()
  writeFileSync(join(occupied, 'fremd.txt'), 'bleibt\n')
  await expect(clones.run({ source, target: occupied })).rejects.toThrow(/nicht leer/)
  expect(readFileSync(join(occupied, 'fremd.txt'), 'utf8')).toBe('bleibt\n')
  expect(readdirSync(occupied)).toEqual(['fremd.txt'])
  expect(existsSync(join(occupied, '.git'))).toBe(false)
  const parent = temp()
  const file = join(parent, 'datei')
  writeFileSync(file, 'x')
  await expect(clones.run({ source, target: file })).rejects.toThrow(/Zielordner/)
  await expect(clones.run({ source, target: join(parent, 'fehlt') })).rejects.toThrow(/Zielordner/)
  await expect(clones.run({ source, target: 'ziel' })).rejects.toThrow(/Zielordner/)
  if (process.platform !== 'win32') {
    const realEmpty = join(parent, 'leer')
    mkdirSync(realEmpty)
    const link = join(parent, 'link')
    symlinkSync(realEmpty, link)
    await expect(clones.run({ source, target: link })).rejects.toThrow(/Zielordner/)
    expect(readdirSync(realEmpty)).toEqual([])
  }
  expect(projects.list()).toEqual([])
  expect(clones.active).toBe(false)
})

it('weist falsche Quellen und Nicht-Repositories ab', async () => {
  const projects = open()
  const target = emptyTarget()
  const clones = new Clones(projects)
  await expect(clones.run({ source: 'http://example.invalid/a.git', target })).rejects.toThrow(
    /Nur HTTPS/,
  )
  expect(readdirSync(target)).toEqual([])
  const plain = temp()
  writeFileSync(join(plain, 'x.txt'), 'x')
  await expect(clones.run({ source: realpathSync(plain), target })).rejects.toThrow(
    /kein Git-Repository/,
  )
  expect(readdirSync(target)).toEqual([])
  expect(projects.list()).toEqual([])
  expect(clones.active).toBe(false)
})

it('lädt keine Submodule und umgeht die Systemkonfiguration nicht', async () => {
  const projects = open()
  const sub = sourceRepo()
  const source = sourceRepo()
  git(source, 'submodule', 'add', '-q', realpathSync(sub), 'mod')
  git(source, 'commit', '-q', '-m', 'Modul')
  const config = join(temp(), 'gitconfig')
  writeFileSync(
    config,
    '[submodule]\n\trecurse = true\n[protocol]\n\tallow = always\n[protocol "file"]\n\tallow = always\n',
  )
  const target = emptyTarget()
  const clones = new Clones(projects, {
    env: { ...process.env, GIT_CONFIG_GLOBAL: config },
  })
  const list = await clones.run({ source: realpathSync(source), target })
  expect(text(join(target, 'hallo.txt'))).toBe('Inhalt\n')
  expect(existsSync(join(target, '.gitmodules'))).toBe(true)
  expect(readdirSync(join(target, 'mod'))).toEqual([])
  expect(existsSync(join(target, '.git', 'modules'))).toBe(false)
  expect(list[0].root).toBe(realpathSync(target))
})

it('meldet fehlendes Git', async () => {
  const projects = open()
  const target = emptyTarget()
  const clones = new Clones(projects, { executable: 'nexus-git-fehlt' })
  await expect(clones.run({ source: realpathSync(sourceRepo()), target })).rejects.toThrow(
    /nicht gefunden/,
  )
  expect(readdirSync(target)).toEqual([])
  expect(clones.active).toBe(false)
})

it('bricht einen laufenden Klon ab', async () => {
  const projects = open()
  const script = join(temp(), 'langsam.cjs')
  writeFileSync(script, 'setTimeout(() => {}, 30000)\n')
  const clones = new Clones(projects, { executable: process.execPath, prefix: [script] })
  const target = emptyTarget()
  const pending = clones.run({ source: 'https://example.invalid/org/repo.git', target })
  expect(clones.active).toBe(true)
  await expect(
    clones.run({ source: 'https://example.invalid/org/zwei.git', target: emptyTarget() }),
  ).rejects.toThrow(/bereits ein Klon/)
  await new Promise((done) => setTimeout(done, 150))
  clones.cancel()
  await expect(pending).rejects.toThrow(/abgebrochen/)
  expect(clones.active).toBe(false)
  expect(readdirSync(target)).toEqual([])
})

it.runIf(process.platform === 'win32')(
  'bricht den Klon auch ab, wenn Windows den Aufruf von taskkill verweigert',
  async () => {
    const script = join(temp(), 'langsam.cjs')
    writeFileSync(script, 'setTimeout(() => {}, 30000)\n')
    const clones = new Clones(open(), { executable: process.execPath, prefix: [script] })
    const pending = clones.run({
      source: 'https://example.invalid/org/repo.git',
      target: emptyTarget(),
    })
    const system = process.env.SystemRoot
    // No taskkill.exe there, so the call fails like a refused one.
    process.env.SystemRoot = temp()
    try {
      clones.cancel()
    } finally {
      process.env.SystemRoot = system
    }
    await expect(pending).rejects.toThrow(/abgebrochen/)
    expect(clones.active).toBe(false)
  },
)

it('beendet einen hängenden Klon nach Zeitlimit', async () => {
  const projects = open()
  const script = join(temp(), 'langsam.cjs')
  writeFileSync(script, 'setTimeout(() => {}, 30000)\n')
  const clones = new Clones(projects, {
    executable: process.execPath,
    prefix: [script],
    timeout: 250,
  })
  const target = emptyTarget()
  await expect(
    clones.run({ source: 'https://example.invalid/org/repo.git', target }),
  ).rejects.toThrow(/dauert zu lange/)
  expect(clones.active).toBe(false)
  expect(readdirSync(target)).toEqual([])
})

it('R3: klont trotz globalem autocrlf mit passenden Zeilenenden und sauberem Status', async () => {
  const projects = open()
  const source = realpathSync(sourceRepo())
  const config = join(temp(), 'gitconfig-global')
  const settings = '[core]\n  autocrlf = true\n  eol = crlf\n'
  writeFileSync(config, settings)
  const target = emptyTarget()
  const clones = new Clones(projects, {
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: config },
  })
  const list = await clones.run({ source, target })
  expect(readFileSync(join(target, 'hallo.txt')).equals(Buffer.from('Inhalt\n'))).toBe(true)
  expect(readFileSync(join(target, 'ordner', 'teil.txt')).equals(Buffer.from('Teil\n'))).toBe(true)
  expect(readFileSync(config, 'utf8')).toBe(settings)
  expect(readFileSync(join(target, '.git', 'config'), 'utf8')).not.toMatch(/autocrlf|^\s*eol\s*=/m)
  const gitModule = new Git(projects)
  const id = list[0].id
  expect(await gitModule.status(id)).toMatchObject({ branch: 'main', changes: [] })
  writeFileSync(join(target, 'hallo.txt'), 'geändert\n')
  const changed = await gitModule.status(id)
  expect(changed.changes).toEqual([
    { kind: 'changed', path: 'hallo.txt', index: '.', worktree: 'M' },
  ])
  const diff = await gitModule.diff({ id, path: 'hallo.txt', side: 'worktree' })
  expect(diff.text).toContain('-Inhalt')
  expect(diff.text).toContain('+geändert')
  expect(diff.text).not.toContain('\r')
  // Die geänderte Datei bleibt normal vormerkbar und wird ohne CRLF gespeichert.
  const staged = await gitModule.stage({ id, paths: ['hallo.txt'] })
  expect(staged.index.after).toEqual(['hallo.txt'])
  expect(readFileSync(join(target, 'hallo.txt')).equals(Buffer.from('geändert\n'))).toBe(true)
})

it('R3: beachtet LF, CRLF und .gitattributes beim Klon und bei echten Änderungen', async () => {
  const projects = open()
  const source = temp('nexus-clone-src-')
  git(source, 'init', '-q', '-b', 'main')
  writeFileSync(
    join(source, '.gitattributes'),
    '*.crlf text eol=crlf\n*.lf text eol=lf\n*.raw -text\n',
  )
  writeFileSync(join(source, 'windows.crlf'), 'a\nb\n')
  writeFileSync(join(source, 'unix.lf'), 'a\nb\n')
  writeFileSync(join(source, 'roh.raw'), Buffer.from('a\r\nb\r\n'))
  writeFileSync(join(source, 'offen.txt'), 'a\nb\n')
  git(source, 'add', '-A')
  git(source, 'commit', '-q', '-m', 'Basis')
  const config = join(temp(), 'gitconfig-global')
  writeFileSync(config, '[core]\n  autocrlf = true\n  eol = crlf\n')
  const target = emptyTarget()
  const clones = new Clones(projects, {
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: config },
  })
  const list = await clones.run({ source: realpathSync(source), target })
  expect(readFileSync(join(target, 'windows.crlf')).equals(Buffer.from('a\r\nb\r\n'))).toBe(true)
  expect(readFileSync(join(target, 'unix.lf')).equals(Buffer.from('a\nb\n'))).toBe(true)
  expect(readFileSync(join(target, 'roh.raw')).equals(Buffer.from('a\r\nb\r\n'))).toBe(true)
  expect(readFileSync(join(target, 'offen.txt')).equals(Buffer.from('a\nb\n'))).toBe(true)
  expect(
    readFileSync(join(target, '.gitattributes')).equals(
      Buffer.from('*.crlf text eol=crlf\n*.lf text eol=lf\n*.raw -text\n'),
    ),
  ).toBe(true)
  const gitModule = new Git(projects)
  const id = list[0].id
  expect(await gitModule.status(id)).toMatchObject({ branch: 'main', changes: [] })
  writeFileSync(join(target, 'windows.crlf'), 'a\r\nc\r\n')
  writeFileSync(join(target, 'unix.lf'), 'a\nc\n')
  const changed = await gitModule.status(id)
  expect(changed.changes).toEqual([
    { kind: 'changed', path: 'unix.lf', index: '.', worktree: 'M' },
    { kind: 'changed', path: 'windows.crlf', index: '.', worktree: 'M' },
  ])
  const crlfDiff = await gitModule.diff({ id, path: 'windows.crlf', side: 'worktree' })
  expect(crlfDiff.text).toContain('-b')
  expect(crlfDiff.text).toContain('+c')
  const lfDiff = await gitModule.diff({ id, path: 'unix.lf', side: 'worktree' })
  expect(lfDiff.text).toContain('-b')
  expect(lfDiff.text).toContain('+c')
  const staged = await gitModule.stage({ id, paths: ['windows.crlf', 'unix.lf'] })
  expect(staged.index.after).toEqual(['unix.lf', 'windows.crlf'])
})

it('R5: bindet das Klonziel an die Auswahl und prüft Identität und Leerstand erneut', async () => {
  const projects = open()
  const source = realpathSync(sourceRepo())
  const target = emptyTarget()
  const other = emptyTarget()
  const bound = bindCloneTarget(target)
  expect(bound.path).toBe(realpathSync(target))
  await expect(new Clones(projects).run({ source, target: other }, bound)).rejects.toThrow(
    /ausgewechselt|Auswahl|Zielordner/,
  )
  expect(readdirSync(other)).toEqual([])
  expect(projects.list()).toEqual([])
  renameSync(target, target + '-alt')
  mkdirSync(target)
  await expect(new Clones(projects).run({ source, target }, bound)).rejects.toThrow(/ausgewechselt/)
  expect(readdirSync(target)).toEqual([])
  expect(projects.list()).toEqual([])
  const occupied = emptyTarget()
  const boundOccupied = bindCloneTarget(occupied)
  writeFileSync(join(occupied, 'fremd.txt'), 'bleibt\n')
  await expect(
    new Clones(projects).run({ source, target: occupied }, boundOccupied),
  ).rejects.toThrow(/nicht leer/)
  expect(readdirSync(occupied)).toEqual(['fremd.txt'])
  expect(projects.list()).toEqual([])
  const fresh = emptyTarget()
  const boundFresh = bindCloneTarget(fresh)
  const list = await new Clones(projects).run({ source, target: fresh }, boundFresh)
  expect(list[0].root).toBe(realpathSync(fresh))
  expect(text(join(fresh, 'hallo.txt'))).toBe('Inhalt\n')
})

it('J06: zeigt Remote und Branch ohne Netzwerk', async () => {
  const projects = open()
  const { base, first } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const before = await module.syncInfo(id)
  expect(before.branch).toBe('main')
  expect(before.detached).toBe(false)
  expect(before.remote).toBe('origin')
  expect(before.url).toBeTruthy()
  expect(before.remoteError).toBeNull()
  expect(before.upstream).toBe('origin/main')
  expect(before.upstreamBranch).toBe('main')
  expect(before.hasUpstream).toBe(true)
  expect(before.ahead).toBe(0)
  expect(before.behind).toBe(0)
  expect(before.clean).toBe(true)
  expect(before.fastForward).toBe(false)
  git(first, 'remote', 'set-url', 'origin', join(base, 'fehlt.git'))
  const offline = await module.syncInfo(id)
  expect(offline.remote).toBe('origin')
  expect(offline.url).toMatch(/fehlt\.git$/)
  await expect(module.fetch(id)).rejects.toThrow(/nicht gefunden/)
})

it('J06: zeigt Abweichungen erst nach dem Abrufen und übernimmt sie nicht', async () => {
  const projects = open()
  const { first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const head = state(first).head
  writeFileSync(join(second, 'neu.txt'), 'vom Remote\n')
  git(second, 'add', '-A')
  git(second, 'commit', '-q', '-m', 'Remote-Änderung')
  git(second, 'push', '-q', 'origin', 'main')
  const still = await module.syncInfo(id)
  expect(still.behind).toBe(0)
  expect(still.fastForward).toBe(false)
  const fetched = await module.fetch(id)
  expect(fetched.status.behind).toBe(1)
  expect(fetched.status.ahead).toBe(0)
  expect(fetched.info.behind).toBe(1)
  expect(fetched.info.ahead).toBe(0)
  expect(fetched.info.fastForward).toBe(true)
  expect(commitOf(first, 'HEAD')).toBe(head)
  expect(existsSync(join(first, 'neu.txt'))).toBe(false)
  expect((await module.syncInfo(id)).behind).toBe(1)
})

it('J06: übernimmt einen sauberen Fast-forward ohne Merge-Commit und ohne Ablage', async () => {
  const projects = open()
  const { first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  writeFileSync(join(second, 'neu.txt'), 'vom Remote\n')
  writeFileSync(join(second, 'basis.txt'), 'Basis geändert\n')
  git(second, 'add', '-A')
  git(second, 'commit', '-q', '-m', 'Remote-Änderung')
  git(second, 'push', '-q', 'origin', 'main')
  const target = state(second).head
  const previous = state(first).head
  const pulled = await module.pull(id)
  expect(pulled.updated).toBe(true)
  expect(pulled.previous).toBe(previous)
  expect(pulled.commit).toBe(target)
  expect(pulled.status.ahead).toBe(0)
  expect(pulled.status.behind).toBe(0)
  expect(pulled.status.changes).toEqual([])
  expect(pulled.info.behind).toBe(0)
  expect(pulled.info.fastForward).toBe(false)
  expect(state(first)).toEqual({ head: target, branch: 'main', stash: 0, changes: [] })
  expect(readFileSync(join(first, 'neu.txt'), 'utf8')).toBe('vom Remote\n')
  expect(readFileSync(join(first, 'basis.txt'), 'utf8')).toBe('Basis geändert\n')
  // Two commits, the newer one with a single parent.
  expect(git(first, 'log', '--format=%H %P').trim().split('\n')).toEqual([
    target + ' ' + previous,
    previous,
  ])
  expect(existsSync(join(first, '.git', 'MERGE_HEAD'))).toBe(false)
})

it('J06: meldet nach einem Fast-forward keinen neuen Stand', async () => {
  const projects = open()
  const { first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  writeFileSync(join(second, 'neu.txt'), 'vom Remote\n')
  git(second, 'add', '-A')
  git(second, 'commit', '-q', '-m', 'Remote-Änderung')
  git(second, 'push', '-q', 'origin', 'main')
  git(first, 'pull', '-q', '--ff-only')
  const target = state(first).head
  const again = await module.pull(id)
  expect(again.updated).toBe(false)
  expect(again.previous).toBe(target)
  expect(again.commit).toBe(target)
  expect(state(first).head).toBe(target)
})

it('J06: stoppt bei divergierten Branches ohne Verlust', async () => {
  const projects = open()
  const { first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  writeFileSync(join(first, 'lokal.txt'), 'lokal\n')
  git(first, 'add', '-A')
  git(first, 'commit', '-q', '-m', 'Lokal')
  const localHead = commitOf(first)
  writeFileSync(join(second, 'basis.txt'), 'Remote\n')
  git(second, 'commit', '-q', '-am', 'Remote')
  git(second, 'push', '-q', 'origin', 'main')
  const remoteHead = commitOf(second)
  const fetched = await module.fetch(id)
  expect(fetched.status.ahead).toBe(1)
  expect(fetched.status.behind).toBe(1)
  expect(fetched.info.fastForward).toBe(false)
  expect(fetched.info.clean).toBe(true)
  const before = worktreeHashes(first)
  const index = readFileSync(join(first, '.git', 'index'))
  await expect(module.pull(id)).rejects.toThrow(/auseinandergelaufen|Zusammenführung/)
  expect(worktreeHashes(first)).toEqual(before)
  expect(readFileSync(join(first, 'lokal.txt'), 'utf8')).toBe('lokal\n')
  expect(readFileSync(join(first, 'basis.txt'), 'utf8')).toBe('Basis\n')
  expect(readFileSync(join(first, '.git', 'index')).equals(index)).toBe(true)
  expect(state(first)).toEqual({ head: localHead, branch: 'main', stash: 0, changes: [] })
  expect(existsSync(join(first, '.git', 'MERGE_HEAD'))).toBe(false)
  expect(existsSync(join(first, '.git', 'rebase-merge'))).toBe(false)
  expect(existsSync(join(first, '.git', 'rebase-apply'))).toBe(false)
  expect(git(first, 'rev-list', '--count', 'HEAD').trim()).toBe('2')
  expect(commitOf(second)).toBe(remoteHead)
  expect((await module.syncInfo(id)).behind).toBe(1)
})

it('J06: blockiert Fast-forward bei ungesicherten Änderungen ohne Verlust', async () => {
  const projects = open()
  const { first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  writeFileSync(join(second, 'neu.txt'), 'vom Remote\n')
  git(second, 'add', '-A')
  git(second, 'commit', '-q', '-m', 'Remote-Änderung')
  git(second, 'push', '-q', 'origin', 'main')
  const head = commitOf(first, 'HEAD')
  writeFileSync(join(first, 'basis.txt'), 'Entwurf\n')
  writeFileSync(join(first, 'lokal-neu.txt'), 'neu\n')
  const fetched = await module.fetch(id)
  expect(fetched.status.behind).toBe(1)
  expect(fetched.info.fastForward).toBe(false)
  expect(fetched.status.changes).toHaveLength(2)
  await expect(module.pull(id)).rejects.toThrow(/Ungesicherte Änderungen/)
  expect(commitOf(first, 'HEAD')).toBe(head)
  expect(readFileSync(join(first, 'basis.txt'), 'utf8')).toBe('Entwurf\n')
  expect(readFileSync(join(first, 'lokal-neu.txt'), 'utf8')).toBe('neu\n')
  expect(existsSync(join(first, 'neu.txt'))).toBe(false)
  expect(git(first, 'stash', 'list').trim()).toBe('')
  expect(existsSync(join(first, '.git', 'MERGE_HEAD'))).toBe(false)
})

it('J06: überschreibt ignorierte lokale Dateien beim Fast-forward nicht', async () => {
  const projects = open()
  const { first } = remoteFixture(ignoring)
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  writeFileSync(join(first, 'lokal.txt'), 'lokal\n')
  const head = commitOf(first, 'HEAD')
  const fetched = await module.fetch(id)
  expect(fetched.status.behind).toBe(1)
  expect(fetched.info.clean).toBe(true)
  expect(fetched.info.fastForward).toBe(true)
  await expect(module.pull(id)).rejects.toThrow(/überschreiben|Fast-forward/)
  expect(commitOf(first, 'HEAD')).toBe(head)
  expect(readFileSync(join(first, 'lokal.txt'), 'utf8')).toBe('lokal\n')
  expect(state(first)).toMatchObject({ stash: 0, changes: [] })
})

it('J06: verweigert Pull ohne Upstream', async () => {
  const projects = open()
  const { remote, first } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  git(first, 'switch', '-q', '-c', 'nebenzweig')
  const local = await module.syncInfo(id)
  expect(local.branch).toBe('nebenzweig')
  expect(local.remote).toBe('origin')
  expect(local.upstream).toBeNull()
  expect(local.upstreamBranch).toBeNull()
  expect(local.hasUpstream).toBe(false)
  expect(local.fastForward).toBe(false)
  await expect(module.pull(id)).rejects.toThrow(/Upstream/)
  const fetched = await module.fetch(id)
  expect(fetched.info.branch).toBe('nebenzweig')
  expect(fetched.info.hasUpstream).toBe(false)
  expect(commitOf(first, 'refs/remotes/origin/main')).toBe(commitOf(remote, 'refs/heads/main'))
})

it('J06: verweigert Pull im losgelösten Stand', async () => {
  const projects = open()
  const { first } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  git(first, 'switch', '--detach', '-q', 'HEAD')
  const detached = await module.syncInfo(id)
  expect(detached.detached).toBe(true)
  expect(detached.branch).toBeNull()
  expect(detached.hasUpstream).toBe(false)
  expect(detached.fastForward).toBe(false)
  await expect(module.pull(id)).rejects.toThrow(/Losgelöster Stand/)
})

it('J06: verweigert Abrufen und Pull bei ungültigem oder fehlendem Remote', async () => {
  const projects = open()
  const { first } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  git(first, 'remote', 'set-url', 'origin', 'https://nutzer:geheim@example.invalid/repo.git')
  const invalid = await module.syncInfo(id)
  expect(invalid.remote).toBe('origin')
  expect(invalid.url).toBeNull()
  expect(invalid.remoteError).toMatch(/Zugangsdaten/)
  expect(JSON.stringify(invalid)).not.toContain('geheim')
  await expect(module.fetch(id)).rejects.toThrow(/Zugangsdaten/)
  await expect(module.pull(id)).rejects.toThrow(/Zugangsdaten/)
  git(first, 'remote', 'remove', 'origin')
  const none = await module.syncInfo(id)
  expect(none.remote).toBeNull()
  expect(none.url).toBeNull()
  expect(none.hasUpstream).toBe(false)
  expect(none.fastForward).toBe(false)
  await expect(module.fetch(id)).rejects.toThrow(/Kein Remote/)
  await expect(module.pull(id)).rejects.toThrow(/Upstream|Remote/)
})

it('J07: zeigt Ziel, Branch und ausgehende Commits und pusht bis zur bestätigten Commit-ID', async () => {
  const projects = open()
  const { remote, first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const baseHead = commitOf(remote, 'refs/heads/main')
  writeFileSync(join(first, 'eins.txt'), 'Eins\n')
  git(first, 'add', '-A')
  git(first, 'commit', '-q', '-m', 'Erster lokaler Commit')
  const firstCommit = commitOf(first, 'HEAD')
  writeFileSync(join(first, 'zwei.txt'), 'Zwei\n')
  git(first, 'add', '-A')
  git(first, 'commit', '-q', '-m', 'Zweiter lokaler Commit')
  const head = commitOf(first, 'HEAD')
  git(first, 'tag', 'lokal-tag')
  mkdirSync(join(first, '.git', 'hooks'), { recursive: true })
  writeFileSync(
    join(first, '.git', 'hooks', 'pre-push'),
    '#!/bin/sh\necho ran > "' + join(first, 'push-hook.txt').replace(/\\/g, '/') + '"\n',
    { mode: 0o755 },
  )
  const preview = await module.previewPush(id)
  expect(preview.remote).toBe('origin')
  expect(preview.url).toMatch(/remote\.git$/)
  expect(preview.branch).toBe('main')
  expect(preview.remoteBranch).toBe('main')
  expect(preview.upstream).toBe('origin/main')
  expect(preview.setUpstream).toBe(false)
  expect(preview.ahead).toBe(2)
  expect(preview.behind).toBe(0)
  expect(preview.commits.map((item) => item.commit)).toEqual([head, firstCommit])
  expect(preview.commits.map((item) => item.subject)).toEqual([
    'Zweiter lokaler Commit',
    'Erster lokaler Commit',
  ])
  expect(commitOf(remote, 'refs/heads/main')).toBe(baseHead)
  const result = await module.push({ id, reference: preview.reference })
  expect(result.remote).toBe('origin')
  expect(result.branch).toBe('main')
  expect(result.remoteBranch).toBe('main')
  expect(result.previous).toBe(baseHead)
  expect(result.commit).toBe(head)
  expect(result.status.ahead).toBe(0)
  expect(result.status.behind).toBe(0)
  expect(result.status.changes).toEqual([])
  expect(result.info.upstream).toBe('origin/main')
  expect(result.info.hasUpstream).toBe(true)
  expect(result.info.ahead).toBe(0)
  expect(result.info.behind).toBe(0)
  expect(commitOf(remote, 'refs/heads/main')).toBe(head)
  expect(commitOf(first, 'HEAD')).toBe(head)
  expect(commitOf(first, 'refs/remotes/origin/main')).toBe(head)
  expect(git(remote, 'tag').trim()).toBe('')
  expect(existsSync(join(first, 'push-hook.txt'))).toBe(false)
  git(second, 'pull', '-q', '--ff-only')
  expect(readFileSync(join(second, 'eins.txt'), 'utf8')).toBe('Eins\n')
  expect(readFileSync(join(second, 'zwei.txt'), 'utf8')).toBe('Zwei\n')
  await expect(module.push({ id, reference: preview.reference })).rejects.toThrow(
    /Bestätigung fehlt/,
  )
})

it('J07: verweigert die Vorschau ohne ausgehende Commits', async () => {
  const projects = open()
  const { first } = remoteFixture()
  const id = projects.add(first)[0].id
  await expect(new Git(projects).previewPush(id)).rejects.toThrow(/Keine ausgehenden Commits/)
})

/** One local commit, a newer one in the remote that is not fetched yet, and an unsaved draft. */
function outdated() {
  const { remote, first, second } = remoteFixture()
  const baseHead = commitOf(first, 'refs/remotes/origin/main')
  writeFileSync(join(first, 'lokal.txt'), 'lokal\n')
  git(first, 'add', '-A')
  git(first, 'commit', '-q', '-m', 'Lokal')
  const localHead = commitOf(first, 'HEAD')
  writeFileSync(join(second, 'remote.txt'), 'Remote\n')
  git(second, 'add', '-A')
  git(second, 'commit', '-q', '-m', 'Remote')
  git(second, 'push', '-q', 'origin', 'main')
  const remoteHead = commitOf(remote, 'refs/heads/main')
  expect(remoteHead).not.toBe(baseHead)
  writeFileSync(join(first, 'entwurf.txt'), 'Entwurf\n')
  const files = worktreeHashes(first)
  const unchanged = () => {
    expect(commitOf(first, 'HEAD')).toBe(localHead)
    expect(commitOf(remote, 'refs/heads/main')).toBe(remoteHead)
    expect(readFileSync(join(first, 'lokal.txt'), 'utf8')).toBe('lokal\n')
    expect(readFileSync(join(first, 'entwurf.txt'), 'utf8')).toBe('Entwurf\n')
    expect(existsSync(join(first, 'remote.txt'))).toBe(false)
    expect(worktreeHashes(first)).toEqual(files)
    expect(state(first)).toEqual({
      head: localHead,
      branch: 'main',
      stash: 0,
      changes: ['? entwurf.txt'],
    })
    expect(existsSync(join(first, '.git', 'MERGE_HEAD'))).toBe(false)
    expect(existsSync(join(first, '.git', 'rebase-merge'))).toBe(false)
  }
  return { first, baseHead, localHead, unchanged }
}

it('J07: weist Push bei neueren Remote-Commits ab und behält den lokalen Commit', async () => {
  const projects = open()
  const { first, baseHead, localHead, unchanged } = outdated()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const index = readFileSync(join(first, '.git', 'index'))
  const preview = await module.previewPush(id)
  expect(preview.ahead).toBe(1)
  expect(preview.behind).toBe(0)
  expect(preview.commits.map((item) => item.commit)).toEqual([localHead])
  await expect(module.push({ id, reference: preview.reference })).rejects.toThrow(
    /abgewiesen: Remote hat neuere Commits/,
  )
  expect(commitOf(first, 'refs/remotes/origin/main')).toBe(baseHead)
  expect(readFileSync(join(first, '.git', 'index')).equals(index)).toBe(true)
  unchanged()
})

it('J07: weist Push auch nach dem Abrufen neuerer Remote-Commits ab', async () => {
  const projects = open()
  const { first, localHead, unchanged } = outdated()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const fetched = await module.fetch(id)
  expect(fetched.status.ahead).toBe(1)
  expect(fetched.status.behind).toBe(1)
  const diverged = await module.previewPush(id)
  expect(diverged.ahead).toBe(1)
  expect(diverged.behind).toBe(1)
  expect(diverged.commits.map((item) => item.commit)).toEqual([localHead])
  await expect(module.push({ id, reference: diverged.reference })).rejects.toThrow(/abgewiesen/)
  unchanged()
})

// A rejected confirmation is discarded. Every reason therefore needs a new one.
it('J07: bindet die Push-Bestätigung an das Projekt', async () => {
  const projects = open()
  const { remote, first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const other = projects.add(second)[0].id
  const module = new Git(projects)
  const baseHead = commitOf(remote, 'refs/heads/main')
  writeFileSync(join(first, 'eins.txt'), 'Eins\n')
  git(first, 'add', '-A')
  git(first, 'commit', '-q', '-m', 'Eins')
  const { reference } = await module.previewPush(id)
  await expect(module.push({ id: other, reference })).rejects.toThrow(/passt nicht zum Projekt/)
  await expect(module.push({ id, reference })).rejects.toThrow(/Bestätigung fehlt/)
  expect(commitOf(remote, 'refs/heads/main')).toBe(baseHead)
})

it('J07: bindet die Push-Bestätigung an HEAD', async () => {
  const projects = open()
  const { remote, first } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const baseHead = commitOf(remote, 'refs/heads/main')
  git(first, 'commit', '-q', '--allow-empty', '-m', 'Eins')
  const { reference } = await module.previewPush(id)
  git(first, 'commit', '-q', '--allow-empty', '-m', 'Zwei')
  const head = commitOf(first, 'HEAD')
  await expect(module.push({ id, reference })).rejects.toThrow(/HEAD hat sich geändert/)
  expect(commitOf(remote, 'refs/heads/main')).toBe(baseHead)
  expect(commitOf(first, 'HEAD')).toBe(head)
  const next = await module.previewPush(id)
  expect(next.ahead).toBe(2)
  expect(next.commits[0].subject).toBe('Zwei')
  await expect(module.push({ id, reference })).rejects.toThrow(/Bestätigung fehlt/)
  const result = await module.push({ id, reference: next.reference })
  expect(result.commit).toBe(head)
  expect(commitOf(remote, 'refs/heads/main')).toBe(head)
})

it('J07: bindet die Push-Bestätigung an den Branch', async () => {
  const projects = open()
  const { remote, first } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const baseHead = commitOf(remote, 'refs/heads/main')
  git(first, 'commit', '-q', '--allow-empty', '-m', 'Eins')
  const { reference } = await module.previewPush(id)
  git(first, 'switch', '-q', '-c', 'anderer')
  await expect(module.push({ id, reference })).rejects.toThrow(/Branch oder HEAD hat sich geändert/)
  expect(commitOf(remote, 'refs/heads/main')).toBe(baseHead)
  expect(existsSync(join(remote, 'refs', 'heads', 'anderer'))).toBe(false)
})

it('J07: pusht einen neuen Branch mit Upstream und verweigert Push ohne ausgehende Commits', async () => {
  const projects = open()
  const { remote, first, second } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const baseHead = commitOf(remote, 'refs/heads/main')
  git(first, 'switch', '-q', '-c', 'thema')
  writeFileSync(join(first, 'thema.txt'), 'Thema\n')
  git(first, 'add', '-A')
  git(first, 'commit', '-q', '-m', 'Thema')
  const head = commitOf(first, 'HEAD')
  const preview = await module.previewPush(id)
  expect(preview.branch).toBe('thema')
  expect(preview.remote).toBe('origin')
  expect(preview.remoteBranch).toBe('thema')
  expect(preview.upstream).toBeNull()
  expect(preview.setUpstream).toBe(true)
  expect(preview.ahead).toBe(2)
  expect(preview.behind).toBe(0)
  expect(preview.commits.map((item) => item.subject)).toEqual(['Thema', 'Basis'])
  const result = await module.push({ id, reference: preview.reference })
  expect(result.previous).toBeNull()
  expect(result.commit).toBe(head)
  expect(result.remoteBranch).toBe('thema')
  expect(result.status.upstream).toBe('origin/thema')
  expect(result.status.ahead).toBe(0)
  expect(result.status.behind).toBe(0)
  expect(result.info.upstream).toBe('origin/thema')
  expect(result.info.upstreamBranch).toBe('thema')
  expect(result.info.hasUpstream).toBe(true)
  expect(commitOf(remote, 'refs/heads/thema')).toBe(head)
  expect(commitOf(remote, 'refs/heads/main')).toBe(baseHead)
  expect(commitOf(first, 'refs/remotes/origin/thema')).toBe(head)
  git(second, 'fetch', '-q', 'origin')
  expect(commitOf(second, 'refs/remotes/origin/thema')).toBe(head)
  await expect(module.previewPush(id)).rejects.toThrow(/Keine ausgehenden Commits/)
  expect(commitOf(first, 'HEAD')).toBe(head)
  expect(commitOf(remote, 'refs/heads/thema')).toBe(head)
})

it('J07: verweigert Push im losgelösten Stand, ohne Remote und bei ungültiger Adresse', async () => {
  const projects = open()
  const { base, remote, first } = remoteFixture()
  const id = projects.add(first)[0].id
  const module = new Git(projects)
  const baseHead = commitOf(remote, 'refs/heads/main')
  git(first, 'remote', 'set-url', 'origin', 'https://nutzer:geheim@example.invalid/repo.git')
  let message = ''
  try {
    await module.previewPush(id)
  } catch (e) {
    message = (e as Error).message
  }
  expect(message).toMatch(/Zugangsdaten/)
  expect(message).not.toContain('geheim')
  git(first, 'remote', 'remove', 'origin')
  await expect(module.previewPush(id)).rejects.toThrow(/Kein Remote/)
  git(first, 'remote', 'add', 'origin', remote)
  git(first, 'switch', '--detach', '-q', 'HEAD')
  await expect(module.previewPush(id)).rejects.toThrow(/Losgelöster Stand/)
  git(first, 'switch', '-q', 'main')
  git(first, 'switch', '-q', '-c', 'neben')
  writeFileSync(join(first, 'basis.txt'), 'Neben\n')
  git(first, 'commit', '-q', '-am', 'Neben')
  git(first, 'switch', '-q', 'main')
  writeFileSync(join(first, 'basis.txt'), 'Haupt\n')
  git(first, 'commit', '-q', '-am', 'Haupt')
  try {
    git(first, 'merge', 'neben')
  } catch {}
  await expect(module.previewPush(id)).rejects.toThrow(/Konflikte/)
  const empty = temp('nexus-j07-leer-')
  git(empty, 'init', '-q', '-b', 'main')
  const emptyId = projects.add(empty)[0].id
  await expect(module.previewPush(emptyId)).rejects.toThrow(/Zuerst einen Commit/)
  expect(commitOf(remote, 'refs/heads/main')).toBe(baseHead)
})

it('J07: prüft die Push-Anfrage streng', () => {
  const id = '00000000-0000-4000-8000-000000000000'
  const reference = '11111111-1111-4111-8111-111111111111'
  expect(gitPushRequest.safeParse({ id, reference }).success).toBe(true)
  expect(gitPushRequest.safeParse({ id, reference, force: true }).success).toBe(false)
  expect(gitPushRequest.safeParse({ id, reference: 'kein-uuid' }).success).toBe(false)
})
