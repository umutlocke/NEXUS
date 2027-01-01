import { it, expect, afterAll, afterEach, beforeAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  readFileSync,
  readdirSync,
  lstatSync,
  existsSync,
  renameSync,
  realpathSync,
  symlinkSync,
  chmodSync,
  unlinkSync,
} from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { History } from '../core/history'
import { Git, parseBranches, parseStatus } from '../core/git'
import {
  gitBranchRequest,
  gitCommitRequest,
  gitStageRequest,
  sensitivePath,
  validBranchName,
} from '../shared/project'
import { commitOf } from './commit-of'

const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const roots: string[] = []
let db: History | undefined

function temp() {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-git-'))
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
function open() {
  db = new History(':memory:')
  return db.projects
}
/** Builds a repository once and copies it for each test, as every Git call starts a process. */
const templates = new Map<string, string>()
function copyOf(name: string, build: (folder: string) => void) {
  let source = templates.get(name)
  if (!source) {
    source = mkdtempSync(join(tmpdir(), 'nexus-git-'))
    templates.set(name, source)
    build(source)
  }
  const folder = temp()
  cpSync(source, folder, { recursive: true, preserveTimestamps: true })
  return folder
}
afterAll(async () => {
  for (const folder of templates.values()) await removeOwnTemp(folder)
})
function init() {
  return copyOf('leer', (folder) => {
    git(folder, 'init', '-q', '-b', 'main')
    git(folder, 'config', 'user.name', 'Test')
    git(folder, 'config', 'user.email', 'test@example.invalid')
  })
}
/** One commit with basis.txt. */
function based() {
  return copyOf('basis', (folder) => {
    cpSync(init(), folder, { recursive: true, preserveTimestamps: true })
    writeFileSync(join(folder, 'basis.txt'), 'basis\n')
    git(folder, 'add', '-A')
    git(folder, 'commit', '-q', '-m', 'Basis')
  })
}
// Built before the tests, so that no single test pays for it.
beforeAll(() => {
  based()
  branched()
}, 30000)
/** Branches main and zweig with different content, main checked out. */
function branched() {
  return copyOf('zweig', (folder) => {
    cpSync(init(), folder, { recursive: true, preserveTimestamps: true })
    writeFileSync(join(folder, 'gemeinsam.txt'), 'main\n')
    git(folder, 'add', '-A')
    git(folder, 'commit', '-q', '-m', 'Basis')
    git(folder, 'checkout', '-q', '-b', 'zweig')
    writeFileSync(join(folder, 'gemeinsam.txt'), 'zweig\n')
    writeFileSync(join(folder, 'nur-zweig.txt'), 'zweig\n')
    git(folder, 'add', '-A')
    git(folder, 'commit', '-q', '-m', 'Zweig')
    git(folder, 'checkout', '-q', 'main')
  })
}
function snapshot(folder: string) {
  const files: Record<string, string> = {}
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const rel = prefix ? prefix + '/' + name : name
      if (lstatSync(full).isDirectory()) walk(full, rel)
      else files[rel] = createHash('sha256').update(readFileSync(full)).digest('hex')
    }
  }
  walk(folder, '')
  return files
}
async function removeOwnTemp(dir: string) {
  const target = resolve(dir)
  const parent = realpathSync.native(dirname(target))
  const base = realpathSync.native(tmpdir())
  const same =
    process.platform === 'win32' ? parent.toLowerCase() === base.toLowerCase() : parent === base
  const entry = lstatSync(target, { throwIfNoEntry: false })
  if (
    !same ||
    !basename(target).startsWith('nexus-git-') ||
    entry?.isSymbolicLink() ||
    (entry && !entry.isDirectory())
  )
    throw Error('Aufräumen nur im eigenen temporären Verzeichnis möglich: ' + target)
  let last: unknown
  for (let attempt = 1; attempt <= 8; attempt++) {
    try {
      rmSync(target, { recursive: true, force: true })
      return
    } catch (error) {
      last = error
      const code = (error as NodeJS.ErrnoException).code
      if (!['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(code ?? '') || attempt === 8) break
      await new Promise((done) => setTimeout(done, 50 * attempt))
    }
  }
  throw Error(
    'Temporärer Ordner konnte nicht entfernt werden: ' +
      target +
      ' (' +
      (last instanceof Error ? last.message : String(last)) +
      ')',
  )
}
afterEach(async () => {
  db?.close()
  db = undefined
  const errors: string[] = []
  while (roots.length) {
    try {
      await removeOwnTemp(roots.pop()!)
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }
  }
  if (errors.length) throw Error(errors.join('\n'))
})

it('meldet fehlendes Git und unbekannte Projekt-IDs', async () => {
  const projects = open()
  const folder = init()
  const id = projects.add(folder)[0].id
  await expect(new Git(projects, { executable: 'nexus-git-fehlt' }).status(id)).rejects.toThrow(
    /nicht gefunden/,
  )
  const module = new Git(projects)
  await expect(module.status(randomUUID())).rejects.toThrow(/entfernt oder ersetzt/)
  projects.forget(id)
  await expect(module.status(id)).rejects.toThrow(/entfernt oder ersetzt/)
})

it('verweigert Ordner ohne eigenes Repository', async () => {
  const projects = open()
  const plain = temp()
  const repo = init()
  const nested = join(repo, 'unterordner')
  mkdirSync(nested)
  const module = new Git(projects)
  const plainId = projects.add(plain)[0].id
  const nestedId = projects.add(nested)[0].id
  await expect(module.status(plainId)).rejects.toThrow(/Kein Git-Repository/)
  await expect(module.status(nestedId)).rejects.toThrow(/Kein Git-Repository/)
})

it('liest ein leeres Repository mit Branch', async () => {
  const projects = open()
  const folder = init()
  const id = projects.add(folder)[0].id
  expect(await new Git(projects).status(id)).toEqual({
    branch: 'main',
    detached: false,
    commit: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    changes: [],
  })
})

it('unterscheidet Index, Arbeitsbaum, Löschung und neue Dateien', async () => {
  const projects = open()
  const folder = init()
  for (const name of ['geaendert.txt', 'staged.txt', 'beides.txt', 'geloescht.txt'])
    writeFileSync(join(folder, name), 'alt\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  writeFileSync(join(folder, 'geaendert.txt'), 'neu\n')
  writeFileSync(join(folder, 'staged.txt'), 'neu\n')
  git(folder, 'add', 'staged.txt')
  writeFileSync(join(folder, 'beides.txt'), 'neu\n')
  git(folder, 'add', 'beides.txt')
  writeFileSync(join(folder, 'beides.txt'), 'noch neuer\n')
  rmSync(join(folder, 'geloescht.txt'))
  writeFileSync(join(folder, 'neu.txt'), 'neu\n')
  const id = projects.add(folder)[0].id
  const status = await new Git(projects).status(id)
  expect(status.branch).toBe('main')
  expect(status.commit).toMatch(/^[0-9a-f]{40}$/)
  expect(status.changes).toEqual([
    { kind: 'changed', path: 'beides.txt', index: 'M', worktree: 'M' },
    { kind: 'changed', path: 'geaendert.txt', index: '.', worktree: 'M' },
    { kind: 'changed', path: 'geloescht.txt', index: '.', worktree: 'D' },
    { kind: 'changed', path: 'staged.txt', index: 'M', worktree: '.' },
    { kind: 'untracked', path: 'neu.txt', index: '?', worktree: '?' },
  ])
})

it('erhält Umbenennung, Leerzeichen und Unicode', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'alter Name.txt'), 'Inhalt\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'checkout', '-q', '-b', 'zweig/übung')
  git(folder, 'mv', 'alter Name.txt', 'neuer Name Ümlaut 日本.txt')
  mkdirSync(join(folder, 'Ordner mit Leerzeichen'))
  writeFileSync(join(folder, 'Ordner mit Leerzeichen', 'neue Datei äöü.txt'), 'x\n')
  const id = projects.add(folder)[0].id
  const status = await new Git(projects).status(id)
  expect(status.branch).toBe('zweig/übung')
  expect(status.changes).toEqual([
    {
      kind: 'renamed',
      path: 'neuer Name Ümlaut 日本.txt',
      original: 'alter Name.txt',
      index: 'R',
      worktree: '.',
    },
    {
      kind: 'untracked',
      path: 'Ordner mit Leerzeichen/neue Datei äöü.txt',
      index: '?',
      worktree: '?',
    },
  ])
})

it('meldet ungelöste Konflikte mit beiden Seiten', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'streit.txt'), 'Basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'checkout', '-q', '-b', 'fremd')
  writeFileSync(join(folder, 'streit.txt'), 'fremd\n')
  git(folder, 'commit', '-q', '-am', 'Fremd')
  git(folder, 'checkout', '-q', 'main')
  writeFileSync(join(folder, 'streit.txt'), 'lokal\n')
  git(folder, 'commit', '-q', '-am', 'Lokal')
  let merged = true
  try {
    git(folder, 'merge', 'fremd', '--no-edit')
  } catch {
    merged = false
  }
  expect(merged).toBe(false)
  const id = projects.add(folder)[0].id
  const status = await new Git(projects).status(id)
  expect(status.branch).toBe('main')
  expect(status.changes).toEqual([
    { kind: 'unmerged', path: 'streit.txt', index: 'U', worktree: 'U' },
  ])
})

it('lässt Dateien und Index unverändert', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'datei.txt'), 'Basis\n')
  writeFileSync(join(folder, 'staged.txt'), 'Basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  writeFileSync(join(folder, 'datei.txt'), 'geändert\n')
  writeFileSync(join(folder, 'staged.txt'), 'geändert\n')
  git(folder, 'add', 'staged.txt')
  writeFileSync(join(folder, 'neu.txt'), 'neu\n')
  mkdirSync(join(folder, 'leer'))
  const id = projects.add(folder)[0].id
  const before = snapshot(folder)
  const index = readFileSync(join(folder, '.git', 'index'))
  const module = new Git(projects)
  await module.status(id)
  await module.status(id)
  expect((await module.diff({ id, path: 'datei.txt', side: 'worktree' })).text).toContain(
    '+geändert',
  )
  await module.diff({ id, path: 'staged.txt', side: 'index' })
  expect((await module.diff({ id, path: 'neu.txt', side: 'new' })).text).toContain('+neu')
  expect(snapshot(folder)).toEqual(before)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
})

it('wertet Porcelain-v2-Datensätze mit NUL-Trennung aus', () => {
  const output = [
    '# branch.oid 0123456789abcdef0123456789abcdef01234567',
    '# branch.head feature/ü',
    '# branch.upstream origin/feature/ü',
    '# branch.ab +2 -1',
    '1 M. N... 100644 100644 100644 1111111111111111111111111111111111111111 2222222222222222222222222222222222222222 zwei Wörter.txt',
    '2 R. N... 100644 100644 100644 1111111111111111111111111111111111111111 1111111111111111111111111111111111111111 R100 neu.txt',
    'alt.txt',
    'u UU N... 100644 100644 100644 100644 1111111111111111111111111111111111111111 2222222222222222222222222222222222222222 3333333333333333333333333333333333333333 konflikt.txt',
    '? leer zeichen.txt',
    '! ignoriert.txt',
    '',
  ].join('\0')
  expect(parseStatus(output)).toEqual({
    branch: 'feature/ü',
    detached: false,
    commit: '0123456789abcdef0123456789abcdef01234567',
    upstream: 'origin/feature/ü',
    ahead: 2,
    behind: 1,
    changes: [
      { kind: 'changed', path: 'zwei Wörter.txt', index: 'M', worktree: '.' },
      { kind: 'renamed', path: 'neu.txt', original: 'alt.txt', index: 'R', worktree: '.' },
      { kind: 'unmerged', path: 'konflikt.txt', index: 'U', worktree: 'U' },
      { kind: 'untracked', path: 'leer zeichen.txt', index: '?', worktree: '?' },
    ],
  })
  expect(parseStatus('# branch.oid abc\0# branch.head (detached)\0')).toMatchObject({
    branch: null,
    detached: true,
    commit: 'abc',
    changes: [],
  })
  expect(() => parseStatus('x\0')).toThrow(/unverständlich/)
})

it('trennt Diffs für Index, Arbeitsbaum und neue Dateien', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'beides.txt'), 'alt\n')
  writeFileSync(join(folder, 'staged.txt'), 'alt\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  writeFileSync(join(folder, 'beides.txt'), 'stufe eins\n')
  git(folder, 'add', 'beides.txt')
  writeFileSync(join(folder, 'beides.txt'), 'stufe zwei\n')
  writeFileSync(join(folder, 'staged.txt'), 'neu\n')
  git(folder, 'add', 'staged.txt')
  writeFileSync(join(folder, 'neu.txt'), 'frisch\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const index = await module.diff({ id, path: 'beides.txt', side: 'index' })
  expect(index).toMatchObject({
    path: 'beides.txt',
    side: 'index',
    binary: false,
    truncated: false,
  })
  expect(index.text).toContain('-alt')
  expect(index.text).toContain('+stufe eins')
  expect(index.text).not.toContain('stufe zwei')
  const work = await module.diff({ id, path: 'beides.txt', side: 'worktree' })
  expect(work.text).toContain('-stufe eins')
  expect(work.text).toContain('+stufe zwei')
  const fresh = await module.diff({ id, path: 'neu.txt', side: 'new' })
  expect(fresh.text).toContain('+frisch')
  await expect(module.diff({ id, path: 'staged.txt', side: 'worktree' })).rejects.toThrow(
    /Änderungsart/,
  )
  await expect(module.diff({ id, path: 'beides.txt', side: 'new' })).rejects.toThrow(/Änderungsart/)
  await expect(module.diff({ id, path: 'neu.txt', side: 'worktree' })).rejects.toThrow(
    /Änderungsart/,
  )
  await expect(module.diff({ id, path: 'fehlt.txt', side: 'worktree' })).rejects.toThrow(
    /nicht mehr geändert/,
  )
  await expect(module.diff({ id, path: '../aussen.txt', side: 'new' })).rejects.toThrow(
    /nicht mehr geändert/,
  )
  await expect(
    module.diff({ id: randomUUID(), path: 'beides.txt', side: 'index' }),
  ).rejects.toThrow(/entfernt oder ersetzt/)
})

it('zeigt Umbenennungen und Konflikte verständlich im Diff', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'alter Name.txt'), 'Zeile eins\nZeile zwei\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'mv', 'alter Name.txt', 'neuer Name ü.txt')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const renamed = await module.diff({ id, path: 'neuer Name ü.txt', side: 'index' })
  expect(renamed.binary).toBe(false)
  expect(renamed.text).toContain('rename from alter Name.txt')
  expect(renamed.text).toContain('rename to neuer Name ü.txt')
  await expect(module.diff({ id, path: 'neuer Name ü.txt', side: 'worktree' })).rejects.toThrow(
    /Änderungsart/,
  )
  const second = init()
  writeFileSync(join(second, 'streit.txt'), 'Basis\n')
  git(second, 'add', '-A')
  git(second, 'commit', '-q', '-m', 'Basis')
  git(second, 'checkout', '-q', '-b', 'fremd')
  writeFileSync(join(second, 'streit.txt'), 'fremd\n')
  git(second, 'commit', '-q', '-am', 'Fremd')
  git(second, 'checkout', '-q', 'main')
  writeFileSync(join(second, 'streit.txt'), 'lokal\n')
  git(second, 'commit', '-q', '-am', 'Lokal')
  try {
    git(second, 'merge', 'fremd', '--no-edit')
  } catch {}
  const other = projects.add(second)[0].id
  const conflict = await module.diff({ id: other, path: 'streit.txt', side: 'worktree' })
  expect(conflict.text).toContain('<<<<<<<')
  expect(conflict.text).toContain('>>>>>>>')
  await expect(module.diff({ id: other, path: 'streit.txt', side: 'index' })).rejects.toThrow(
    /Änderungsart/,
  )
})

it('startet keine externen Diff-Helfer und Textkonverter', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'datei.txt'), 'alt\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const marker = join(folder, '.git', 'nexus-helfer-lief')
  const helper = join(folder, '.git', 'nexus-helfer.cjs')
  writeFileSync(
    helper,
    `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'x')\nprocess.stdout.write('HELFER\\n')\n`,
  )
  const command = '"' + process.execPath + '" "' + helper + '"'
  git(folder, 'config', 'diff.external', command)
  git(folder, 'config', 'diff.evil.textconv', command)
  git(folder, 'config', 'diff.evil.command', command)
  writeFileSync(join(folder, '.gitattributes'), '*.txt diff=evil\n')
  git(folder, 'add', '.gitattributes')
  git(folder, 'commit', '-q', '-m', 'Attribute')
  writeFileSync(join(folder, 'datei.txt'), 'neu\n')
  const id = projects.add(folder)[0].id
  const result = await new Git(projects).diff({ id, path: 'datei.txt', side: 'worktree' })
  expect(result.text).toContain('-alt')
  expect(result.text).toContain('+neu')
  expect(result.text).not.toContain('HELFER')
  expect(existsSync(marker)).toBe(false)
})

it('weist Git-Verweise außerhalb des Projekts ab', async () => {
  const projects = open()
  const foreign = init()
  const folder = temp()
  writeFileSync(join(folder, '.git'), 'gitdir: ' + join(foreign, '.git') + '\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  await expect(module.status(id)).rejects.toThrow(/Git-Verweis/)
  writeFileSync(join(folder, '.git'), 'kein Verweis\n')
  await expect(module.status(id)).rejects.toThrow(/Git-Verweis/)
  if (process.platform !== 'win32') {
    rmSync(join(folder, '.git'))
    symlinkSync(join(foreign, '.git'), join(folder, '.git'))
    await expect(module.status(id)).rejects.toThrow(/Kein Git-Repository/)
  }
  const inside = temp()
  const real = realpathSync(inside)
  git(real, 'init', '-q', '-b', 'main', '--separate-git-dir', join(real, 'store'))
  const inner = projects.add(inside)[0].id
  expect((await module.status(inner)).branch).toBe('main')
})

it('erkennt ersetzte Projektordner', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'a\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  expect((await module.status(id)).branch).toBe('main')
  const moved = folder + '-alt'
  renameSync(folder, moved)
  roots.push(moved)
  mkdirSync(folder)
  await expect(module.status(id)).rejects.toThrow(/ersetzt/)
})

it('begrenzt Binärdateien und große Diffs', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'daten.bin'), Buffer.from([0, 1, 2, 3, 255, 0]))
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  writeFileSync(join(folder, 'daten.bin'), Buffer.from([0, 9, 9, 0]))
  writeFileSync(
    join(folder, 'riesig.txt'),
    Array.from({ length: 30000 }, (_, i) => `Zeile ${i} ------------------------------------`).join(
      '\n',
    ) + '\n',
  )
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  expect(await module.diff({ id, path: 'daten.bin', side: 'worktree' })).toEqual({
    path: 'daten.bin',
    side: 'worktree',
    text: '',
    binary: true,
    truncated: false,
  })
  const large = await module.diff({ id, path: 'riesig.txt', side: 'new' })
  expect(large.binary).toBe(false)
  expect(large.truncated).toBe(true)
  expect(Buffer.byteLength(large.text)).toBeLessThanOrEqual(512 * 1024)
  expect(large.text.endsWith('\n')).toBe(true)
  expect(large.text).toContain('+Zeile 0')
})

it('vormerkt nur ausgewählte Pfade und vergleicht den Index', async () => {
  const projects = open()
  const folder = init()
  for (const name of ['a.txt', 'b.txt', 'c.txt', 'd.txt'])
    writeFileSync(join(folder, name), 'alt\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  writeFileSync(join(folder, 'a.txt'), 'a neu\n')
  writeFileSync(join(folder, 'b.txt'), 'b fremd\n')
  git(folder, 'add', 'b.txt')
  rmSync(join(folder, 'c.txt'))
  writeFileSync(join(folder, 'd.txt'), 'd neu\n')
  writeFileSync(join(folder, 'neu.txt'), 'neu\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const result = await module.stage({ id, paths: ['a.txt', 'c.txt', 'neu.txt'] })
  expect(result.index).toEqual({
    before: ['b.txt'],
    after: ['a.txt', 'b.txt', 'c.txt', 'neu.txt'],
    added: ['a.txt', 'c.txt', 'neu.txt'],
    removed: [],
    foreign: ['b.txt'],
    sensitive: [],
  })
  expect(result.status.changes).toEqual([
    { kind: 'changed', path: 'a.txt', index: 'M', worktree: '.' },
    { kind: 'changed', path: 'b.txt', index: 'M', worktree: '.' },
    { kind: 'changed', path: 'c.txt', index: 'D', worktree: '.' },
    { kind: 'changed', path: 'd.txt', index: '.', worktree: 'M' },
    { kind: 'changed', path: 'neu.txt', index: 'A', worktree: '.' },
  ])
  expect(git(folder, 'diff', '--cached', '--name-only').trim().split('\n').sort()).toEqual([
    'a.txt',
    'b.txt',
    'c.txt',
    'neu.txt',
  ])
  expect(git(folder, 'show', ':a.txt')).toBe('a neu\n')
  expect(readFileSync(join(folder, 'd.txt'), 'utf8')).toBe('d neu\n')
})

/** One file staged by someone else, two own ones to stage, one of them with a sensitive name. */
function mixed() {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'fremd.txt'), 'fremd\n')
  git(folder, 'add', 'fremd.txt')
  writeFileSync(join(folder, 'eigen.txt'), 'eigen\n')
  writeFileSync(join(folder, 'privat.key'), 'geheim\n')
  const id = projects.add(folder)[0].id
  return { folder, id, module: new Git(projects) }
}
it('meldet fremde Vormerkungen und sensible Namen vor dem Commit', async () => {
  const { id, module } = mixed()
  const staged = await module.stage({ id, paths: ['eigen.txt', 'privat.key'] })
  expect(staged.index.before).toEqual(['fremd.txt'])
  expect(staged.index.foreign).toEqual(['fremd.txt'])
  expect(staged.index.sensitive).toEqual(['privat.key'])
  const paths = staged.index.after
  expect(paths).toEqual(['eigen.txt', 'fremd.txt', 'privat.key'])
  expect(staged.own).toEqual(['eigen.txt', 'privat.key'])
  const preview = await module.previewCommit(id)
  expect(preview.paths).toEqual(paths)
  expect(preview.foreign).toEqual(['fremd.txt'])
  expect(preview.sensitive).toEqual(['privat.key'])
  await expect(
    module.commit({
      id,
      message: 'Test',
      reference: preview.reference,
      foreign: false,
      sensitive: true,
    }),
  ).rejects.toThrow(/Fremde vorgemerkte Dateien/)
  await expect(
    module.commit({
      id,
      message: 'Test',
      reference: preview.reference,
      foreign: true,
      sensitive: false,
    }),
  ).rejects.toThrow(/Sensible Namen/)
  expect((await module.status(id)).commit).toBeNull()
})

it('committet fremde Vormerkungen und sensible Namen nach Bestätigung', async () => {
  const { folder, id, module } = mixed()
  await module.stage({ id, paths: ['eigen.txt', 'privat.key'] })
  const preview = await module.previewCommit(id)
  const done = await module.commit({
    id,
    message: 'Gemeinsam',
    reference: preview.reference,
    foreign: true,
    sensitive: true,
  })
  expect(done.commit).toMatch(/^[0-9a-f]{40}$/)
  expect(done.paths).toEqual(['eigen.txt', 'fremd.txt', 'privat.key'])
  expect(done.status.changes).toEqual([])
  expect(git(folder, 'log', '-1', '--format=%s').trim()).toBe('Gemeinsam')
})

it('verwirft die Bestätigung bei geändertem Index und verliert keine Vormerkung', async () => {
  const projects = open()
  const folder = based()
  writeFileSync(join(folder, 'alt.txt'), 'alt\n')
  writeFileSync(join(folder, 'eigen.txt'), 'eigen\n')
  git(folder, 'add', 'alt.txt')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const base = commitOf(folder)
  const staged = await module.stage({ id, paths: ['eigen.txt'] })
  expect(staged.index.foreign).toEqual(['alt.txt'])
  const oldPreview = await module.previewCommit(id)
  // Zweiter Entwickler merkt während der Bestätigung eine weitere Datei vor.
  writeFileSync(join(folder, 'dazu.txt'), 'dazu\n')
  git(folder, 'add', 'dazu.txt')
  const indexChanged = readFileSync(join(folder, '.git', 'index'))
  await expect(
    module.commit({
      id,
      message: 'Nur eigen',
      reference: oldPreview.reference,
      foreign: true,
      sensitive: false,
    }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect(commitOf(folder)).toBe(base)
  expect(readFileSync(join(folder, '.git', 'index')).equals(indexChanged)).toBe(true)
  expect(git(folder, 'diff', '--cached', '--name-only').trim().split('\n').sort()).toEqual([
    'alt.txt',
    'dazu.txt',
    'eigen.txt',
  ])
  // Ein Abbruch im Bestätigungsdialog ruft kein Git auf und lässt den Index unverändert.
  expect(readFileSync(join(folder, '.git', 'index')).equals(indexChanged)).toBe(true)
})

it('committet fremde und eigene Vormerkungen nur zusammen und bestätigt', async () => {
  const projects = open()
  const folder = based()
  for (const name of ['alt', 'eigen', 'dazu'])
    writeFileSync(join(folder, name + '.txt'), name + '\n')
  git(folder, 'add', 'alt.txt')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  await module.stage({ id, paths: ['eigen.txt'] })
  git(folder, 'add', 'dazu.txt')
  const current = await module.status(id)
  const all = ['alt.txt', 'dazu.txt', 'eigen.txt']
  expect(
    current.changes
      .filter((change) => change.index !== '.')
      .map((change) => change.path)
      .sort(),
  ).toEqual(all)
  const nextPreview = await module.previewCommit(id)
  expect(nextPreview.paths).toEqual(all)
  expect(nextPreview.foreign).toEqual(['alt.txt', 'dazu.txt'])
  expect(nextPreview.own).toEqual(['eigen.txt'])
  const done = await module.commit({
    id,
    message: 'Alle bestätigt',
    reference: nextPreview.reference,
    foreign: true,
    sensitive: false,
  })
  expect(done.paths).toEqual(all)
  expect(done.status.changes).toEqual([])
  expect(git(folder, 'log', '-2', '--format=%s').trim().split('\n')).toEqual([
    'Alle bestätigt',
    'Basis',
  ])
})

/** Every hook of a commit leaves a mark if it runs. */
function hooks() {
  const marker = join(temp(), 'hook-lief')
  const script = '#!/bin/sh\nprintf x >> ' + JSON.stringify(marker.replace(/\\/g, '/')) + '\n'
  const names = [
    'pre-commit',
    'prepare-commit-msg',
    'commit-msg',
    'post-commit',
    'reference-transaction',
    'post-index-change',
  ]
  const install = (dir: string) => {
    mkdirSync(dir, { recursive: true })
    for (const name of names) {
      const file = join(dir, name)
      writeFileSync(file, script)
      try {
        chmodSync(file, 0o755)
      } catch {}
    }
  }
  return { marker, install }
}
it('führt keine Hooks beim Vormerken und Committen aus', async () => {
  const projects = open()
  const folder = init()
  const { marker, install } = hooks()
  install(join(folder, '.git', 'hooks'))
  writeFileSync(join(folder, 'eins.txt'), 'eins\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const first = await module.stage({ id, paths: ['eins.txt'] })
  const firstPreview = await module.previewCommit(id)
  expect(firstPreview.paths).toEqual(first.index.after)
  const done = await module.commit({
    id,
    message: 'Ohne Hooks',
    reference: firstPreview.reference,
    foreign: false,
    sensitive: false,
  })
  expect(done.status.changes).toEqual([])
  expect(existsSync(marker)).toBe(false)
})

it('führt keine Hooks aus einem fremden Hook-Ordner aus', async () => {
  const projects = open()
  const folder = init()
  const { marker, install } = hooks()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const custom = join(temp(), 'hooks-fremd')
  install(custom)
  git(folder, 'config', 'core.hooksPath', custom)
  writeFileSync(join(folder, 'zwei.txt'), 'zwei\n')
  const second = await module.stage({ id, paths: ['zwei.txt'] })
  const secondPreview = await module.previewCommit(id)
  expect(secondPreview.paths).toEqual(second.index.after)
  await module.commit({
    id,
    message: 'Weiter ohne Hooks',
    reference: secondPreview.reference,
    foreign: false,
    sensitive: false,
  })
  expect(existsSync(marker)).toBe(false)
  expect(git(folder, 'log', '-1', '--format=%s').trim()).toBe('Weiter ohne Hooks')
})

it('meldet fehlende Git-Identität beim Commit', async () => {
  const projects = open()
  const folder = init()
  const config = join(folder, '.git', 'config')
  const complete = readFileSync(config, 'utf8')
  writeFileSync(config, complete.replace(/^\[user\]\n(?:\t.*\n)+/m, ''))
  expect(readFileSync(config, 'utf8')).not.toContain('Test')
  writeFileSync(join(folder, 'datei.txt'), 'x\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects, {
    env: { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: nullDevice, HOME: temp() },
  })
  const staged = await module.stage({ id, paths: ['datei.txt'] })
  const preview = await module.previewCommit(id)
  expect(preview.paths).toEqual(staged.index.after)
  await expect(
    module.commit({
      id,
      message: 'Test',
      reference: preview.reference,
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/Git-Benutzername oder E-Mail fehlt/)
  expect((await module.status(id)).commit).toBeNull()
  writeFileSync(config, complete)
  const done = await module.commit({
    id,
    message: 'Test',
    reference: preview.reference,
    foreign: false,
    sensitive: false,
  })
  expect(done.status.commit).toMatch(/^[0-9a-f]{40}$/)
})

it('listet lokale Branches und legt neue an, ohne zu wechseln', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'basis.txt'), 'basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'branch', 'fremd')
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const index = readFileSync(join(folder, '.git', 'index'))
  const listed = await module.branches(id)
  expect(listed).toEqual({
    current: 'main',
    detached: false,
    commit: head,
    branches: [
      { name: 'fremd', commit: head, current: false, upstream: null },
      { name: 'main', commit: head, current: true, upstream: null },
    ],
  })
  expect(
    parseBranches('a\0' + 'a'.repeat(40) + '\0origin/a\nb\0' + 'b'.repeat(40) + '\0\n', 'b'),
  ).toEqual([
    { name: 'a', commit: 'a'.repeat(40), current: false, upstream: 'origin/a' },
    { name: 'b', commit: 'b'.repeat(40), current: true, upstream: null },
  ])
  expect(() => parseBranches('x\0y\0z\n', null)).toThrow(/unverständlich/)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  const created = await module.createBranch({ id, name: 'zweig/übung' })
  expect(created.status.branch).toBe('main')
  expect(created.branches.current).toBe('main')
  expect(created.branches.branches.map((branch) => branch.name)).toEqual([
    'fremd',
    'main',
    'zweig/übung',
  ])
  expect(created.branches.branches.find((branch) => branch.name === 'zweig/übung')).toEqual({
    name: 'zweig/übung',
    commit: head,
    current: false,
    upstream: null,
  })
  expect(git(folder, 'branch', '--show-current').trim()).toBe('main')
  expect(git(folder, 'rev-parse', 'zweig/übung').trim()).toBe(head)
  expect(git(folder, 'status', '--porcelain')).toBe('')
  expect(readFileSync(join(folder, 'basis.txt'), 'utf8')).toBe('basis\n')
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  await expect(module.createBranch({ id, name: 'fremd' })).rejects.toThrow(/existiert bereits/)
  const empty = init()
  const emptyId = projects.add(empty)[0].id
  expect(await module.branches(emptyId)).toEqual({
    current: 'main',
    detached: false,
    commit: null,
    branches: [],
  })
  await expect(module.createBranch({ id: emptyId, name: 'neu' })).rejects.toThrow(
    /Zuerst einen Commit/,
  )
  git(folder, 'checkout', '-q', '--detach')
  const detached = await module.branches(id)
  expect(detached).toMatchObject({ current: null, detached: true, commit: head })
  expect(detached.branches.every((branch) => !branch.current)).toBe(true)
})

it('prüft Branchnamen vor Anlegen und Wechseln', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'a\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const invalid = [
    '',
    ' ',
    '-neu',
    '--force',
    'a..b',
    'a//b',
    'a b',
    'a~b',
    'a^b',
    'a:b',
    'a?b',
    'a*b',
    'a[b',
    'a\\b',
    'a@{b',
    '/a',
    'a/',
    '.a',
    'a/.b',
    'a.lock',
    'a.lock/b',
    'a.',
    '@',
    'HEAD',
    'a\0b',
    'a\nb',
    'a\tb',
    'a'.repeat(201),
    'ü\u202e',
  ]
  for (const name of invalid) {
    expect(validBranchName(name)).toBe(false)
    expect(gitBranchRequest.safeParse({ id, name }).success).toBe(false)
  }
  for (const name of ['feature/x', 'zweig/übung', 'v1.2', 'a-b_c', '日本', '😀']) {
    expect(validBranchName(name)).toBe(true)
    expect(gitBranchRequest.safeParse({ id, name }).success).toBe(true)
  }
  expect(gitBranchRequest.safeParse({ id, name: ' neu ' }).data?.name).toBe('neu')
  expect(gitBranchRequest.safeParse({ id, name: 'ok', extra: 1 }).success).toBe(false)
  expect(gitBranchRequest.safeParse({ id: 'kein-uuid', name: 'ok' }).success).toBe(false)
  await expect(module.createBranch({ id, name: '--orphan' })).rejects.toThrow(
    /Ungültiger Branchname/,
  )
  await expect(module.switchBranch({ id, name: 'HEAD' })).rejects.toThrow(/Ungültiger Branchname/)
  await expect(module.switchBranch({ id, name: 'fehlt' })).rejects.toThrow(/nicht gefunden/)
  await expect(module.switchBranch({ id, name: 'main' })).rejects.toThrow(/bereits aktiv/)
  await expect(module.createBranch({ id: randomUUID(), name: 'neu' })).rejects.toThrow(
    /entfernt oder ersetzt/,
  )
})

it('wechselt bei sauberem Stand und zurück', async () => {
  const projects = open()
  const folder = branched()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const switched = await module.switchBranch({ id, name: 'zweig' })
  expect(switched.status.branch).toBe('zweig')
  expect(switched.branches.current).toBe('zweig')
  expect(switched.branches.branches.find((branch) => branch.name === 'zweig')?.current).toBe(true)
  expect(readFileSync(join(folder, 'gemeinsam.txt'), 'utf8')).toBe('zweig\n')
  expect(readFileSync(join(folder, 'nur-zweig.txt'), 'utf8')).toBe('zweig\n')
  const back = await module.switchBranch({ id, name: 'main' })
  expect(back.status.branch).toBe('main')
  expect(existsSync(join(folder, 'nur-zweig.txt'))).toBe(false)
  expect(readFileSync(join(folder, 'gemeinsam.txt'), 'utf8')).toBe('main\n')
  expect(git(folder, 'stash', 'list')).toBe('')
})

it('wechselt nicht bei ungesicherten Änderungen und erhält sie ohne Ablage', async () => {
  const projects = open()
  const folder = branched()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'gemeinsam.txt'), 'lokal\n')
  const index = readFileSync(join(folder, '.git', 'index'))
  await expect(module.switchBranch({ id, name: 'zweig' })).rejects.toThrow(
    /Ungesicherte Änderungen/,
  )
  expect((await module.status(id)).branch).toBe('main')
  expect(readFileSync(join(folder, 'gemeinsam.txt'), 'utf8')).toBe('lokal\n')
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  writeFileSync(join(folder, 'gemeinsam.txt'), 'main\n')
  writeFileSync(join(folder, 'frisch.txt'), 'untracked\n')
  await expect(module.switchBranch({ id, name: 'zweig' })).rejects.toThrow(
    /Ungesicherte Änderungen/,
  )
  expect((await module.status(id)).branch).toBe('main')
  expect(readFileSync(join(folder, 'frisch.txt'), 'utf8')).toBe('untracked\n')
  rmSync(join(folder, 'frisch.txt'))
  writeFileSync(join(folder, 'gemeinsam.txt'), 'vorgemerkt\n')
  git(folder, 'add', 'gemeinsam.txt')
  await expect(module.switchBranch({ id, name: 'zweig' })).rejects.toThrow(
    /Ungesicherte Änderungen/,
  )
  expect((await module.status(id)).branch).toBe('main')
  expect(git(folder, 'show', ':gemeinsam.txt')).toBe('vorgemerkt\n')
  expect(git(folder, 'stash', 'list')).toBe('')
  expect(existsSync(join(folder, '.git', 'refs', 'stash'))).toBe(false)
  git(folder, 'reset', '-q', '--hard')
  const clean = await module.switchBranch({ id, name: 'zweig' })
  expect(clean.status.branch).toBe('zweig')
  expect(readFileSync(join(folder, 'gemeinsam.txt'), 'utf8')).toBe('zweig\n')
})

it('wechselt aus dem losgelösten Stand auf einen Branch', async () => {
  const projects = open()
  const folder = branched()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  git(folder, 'checkout', '-q', '--detach', 'zweig')
  const detached = await module.branches(id)
  expect(detached).toMatchObject({ current: null, detached: true })
  const attached = await module.switchBranch({ id, name: 'main' })
  expect(attached.status.branch).toBe('main')
  expect(attached.status.detached).toBe(false)
  expect(readFileSync(join(folder, 'gemeinsam.txt'), 'utf8')).toBe('main\n')
  expect(git(folder, 'stash', 'list')).toBe('')
})

it('verweigert Branchwechsel bei ungelösten Konflikten', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'streit.txt'), 'Basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'checkout', '-q', '-b', 'fremd')
  writeFileSync(join(folder, 'streit.txt'), 'fremd\n')
  git(folder, 'commit', '-q', '-am', 'Fremd')
  git(folder, 'checkout', '-q', 'main')
  writeFileSync(join(folder, 'streit.txt'), 'lokal\n')
  git(folder, 'commit', '-q', '-am', 'Lokal')
  try {
    git(folder, 'merge', 'fremd', '--no-edit')
  } catch {}
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  await expect(module.switchBranch({ id, name: 'fremd' })).rejects.toThrow(/Konflikte/)
  expect((await module.status(id)).branch).toBe('main')
  expect(readFileSync(join(folder, 'streit.txt'), 'utf8')).toContain('<<<<<<<')
  expect(git(folder, 'stash', 'list')).toBe('')
})

it('schützt ignorierte lokale Dateien beim Branchwechsel', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, '.gitignore'), 'privat.txt\n')
  writeFileSync(join(folder, 'basis.txt'), 'basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'checkout', '-q', '-b', 'privat')
  writeFileSync(join(folder, 'privat.txt'), 'branch\n')
  git(folder, 'add', '-f', 'privat.txt')
  git(folder, 'commit', '-q', '-m', 'Privat')
  git(folder, 'checkout', '-q', 'main')
  writeFileSync(join(folder, 'privat.txt'), 'lokal\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  const index = readFileSync(join(folder, '.git', 'index'))
  expect((await module.status(id)).changes).toEqual([])
  await expect(module.switchBranch({ id, name: 'privat' })).rejects.toThrow(/überschreiben/)
  expect((await module.status(id)).branch).toBe('main')
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  expect(readFileSync(join(folder, 'privat.txt'), 'utf8')).toBe('lokal\n')
  expect(git(folder, 'stash', 'list')).toBe('')
  expect(existsSync(join(folder, '.git', 'refs', 'stash'))).toBe(false)
  rmSync(join(folder, 'privat.txt'))
  const clean = await module.switchBranch({ id, name: 'privat' })
  expect(clean.status.branch).toBe('privat')
  expect(readFileSync(join(folder, 'privat.txt'), 'utf8')).toBe('branch\n')
  expect(git(folder, 'stash', 'list')).toBe('')
})

it('bricht sicher ab, wenn Git --no-overwrite-ignore nicht kennt', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'a\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'branch', 'ziel')
  const id = projects.add(folder)[0].id
  const wrapper = join(temp(), 'alt-git.cjs')
  writeFileSync(
    wrapper,
    `const { spawnSync } = require('node:child_process')\n` +
      `const args = process.argv.slice(2)\n` +
      `if (args.includes('--no-overwrite-ignore')) {\n` +
      `  process.stderr.write("error: unknown option \\\`no-overwrite-ignore'\\n")\n` +
      `  process.exit(129)\n` +
      `}\n` +
      `const run = spawnSync('git', args, { stdio: 'inherit', env: process.env })\n` +
      `process.exit(run.status ?? 1)\n`,
  )
  const module = new Git(projects, { executable: process.execPath, prefix: [wrapper] })
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  const index = readFileSync(join(folder, '.git', 'index'))
  await expect(module.switchBranch({ id, name: 'ziel' })).rejects.toThrow(/nicht unterstützt/)
  expect((await module.status(id)).branch).toBe('main')
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  expect(readFileSync(join(folder, 'a.txt'), 'utf8')).toBe('a\n')
  expect(git(folder, 'stash', 'list')).toBe('')
})

it('führt keine Hooks beim Branch-Anlegen und -Wechseln aus', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'a\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const marker = join(temp(), 'hook-lief')
  const script = '#!/bin/sh\nprintf x >> ' + JSON.stringify(marker.replace(/\\/g, '/')) + '\n'
  const install = (dir: string) => {
    mkdirSync(dir, { recursive: true })
    for (const name of ['reference-transaction', 'post-checkout']) {
      const file = join(dir, name)
      writeFileSync(file, script)
      try {
        chmodSync(file, 0o755)
      } catch {}
    }
  }
  install(join(folder, '.git', 'hooks'))
  const created = await module.createBranch({ id, name: 'ohne-hooks' })
  expect(created.status.branch).toBe('main')
  expect(existsSync(marker)).toBe(false)
  const switched = await module.switchBranch({ id, name: 'ohne-hooks' })
  expect(switched.status.branch).toBe('ohne-hooks')
  expect(existsSync(marker)).toBe(false)
  const custom = join(temp(), 'hooks-fremd')
  install(custom)
  git(folder, 'config', 'core.hooksPath', custom)
  const again = await module.createBranch({ id, name: 'weiter-ohne' })
  expect(again.status.branch).toBe('ohne-hooks')
  const back = await module.switchBranch({ id, name: 'main' })
  expect(back.status.branch).toBe('main')
  expect(existsSync(marker)).toBe(false)
  expect(git(folder, 'config', '--get', 'core.hooksPath').trim()).toBe(custom)
})

it('weist ungültige Auswahl, leere Commits und falsche Eingaben zurück', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'a\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  await expect(module.stage({ id, paths: ['fehlt.txt'] })).rejects.toThrow(/nicht mehr geändert/)
  await expect(module.stage({ id, paths: ['../aussen.txt'] })).rejects.toThrow(
    /nicht mehr geändert/,
  )
  const staged = await module.stage({ id, paths: ['a.txt'] })
  expect(staged.index.added).toEqual(['a.txt'])
  const empty = init()
  const emptyId = projects.add(empty)[0].id
  await expect(module.previewCommit(emptyId)).rejects.toThrow(/Keine vorgemerkten Änderungen/)
  await expect(
    module.commit({
      id: emptyId,
      message: 'Leer',
      reference: randomUUID(),
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/Bestätigung fehlt/)
  expect(gitStageRequest.safeParse({ id, paths: ['a.txt', 'a.txt'] }).success).toBe(false)
  expect(gitStageRequest.safeParse({ id, paths: [] }).success).toBe(false)
  expect(gitStageRequest.safeParse({ id: 'kein-uuid', paths: ['a.txt'] }).success).toBe(false)
  expect(
    gitCommitRequest.safeParse({
      id,
      message: '  ',
      reference: randomUUID(),
      foreign: false,
      sensitive: false,
    }).success,
  ).toBe(false)
  expect(
    gitCommitRequest.safeParse({
      id,
      message: 'ok',
      reference: 'keine-referenz',
      foreign: false,
      sensitive: false,
    }).success,
  ).toBe(false)
  expect(
    gitCommitRequest.safeParse({
      id,
      message: 'ok',
      reference: randomUUID(),
      paths: ['a.txt'],
      foreign: false,
      sensitive: false,
    }).success,
  ).toBe(false)
  expect(
    gitCommitRequest.safeParse({
      id,
      message: 'ok',
      reference: randomUUID(),
      foreign: false,
      sensitive: false,
      extra: 1,
    }).success,
  ).toBe(false)
})

it('R2: bricht bei geändertem Inhalt desselben Pfads nach der Bestätigung ab', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'Basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'a.txt'), 'A\n')
  const staged = await module.stage({ id, paths: ['a.txt'] })
  expect(staged.index.after).toEqual(['a.txt'])
  const preview = await module.previewCommit(id)
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  // Zweiter Prozess merkt unter demselben Pfad neuen Inhalt B vor.
  writeFileSync(join(folder, 'a.txt'), 'B\n')
  git(folder, 'add', 'a.txt')
  const index = readFileSync(join(folder, '.git', 'index'))
  await expect(
    module.commit({
      id,
      message: 'Alt bestätigt',
      reference: preview.reference,
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  expect(git(folder, 'show', ':a.txt')).toBe('B\n')
})

it('R2: bricht bei geändertem Dateimodus nach der Bestätigung ab', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'start.sh'), 'echo alt\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'start.sh'), 'echo neu\n')
  const staged = await module.stage({ id, paths: ['start.sh'] })
  expect(staged.index.after).toEqual(['start.sh'])
  const preview = await module.previewCommit(id)
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  git(folder, 'update-index', '--chmod=+x', 'start.sh')
  const index = readFileSync(join(folder, '.git', 'index'))
  await expect(
    module.commit({
      id,
      message: 'Falscher Modus',
      reference: preview.reference,
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  expect(git(folder, 'ls-files', '-s', 'start.sh').startsWith('100755 ')).toBe(true)
})

it('R2: überschreibt fremde Teilvormerkung nicht beim erneuten Vormerken', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'Basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'a.txt'), 'A\n')
  git(folder, 'add', 'a.txt')
  writeFileSync(join(folder, 'a.txt'), 'B\n')
  const index = readFileSync(join(folder, '.git', 'index'))
  await expect(module.stage({ id, paths: ['a.txt'] })).rejects.toThrow(/fremd|Teil|vorgemerkt/)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  expect(git(folder, 'show', ':a.txt')).toBe('A\n')
  expect(readFileSync(join(folder, 'a.txt'), 'utf8')).toBe('B\n')
})

it('R2: committet nach Branchwechsel nicht mit alter Bestätigung', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'a.txt'), 'Basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'branch', 'anderer')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'a.txt'), 'A\n')
  const staged = await module.stage({ id, paths: ['a.txt'] })
  expect(staged.index.after).toEqual(['a.txt'])
  const preview = await module.previewCommit(id)
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  git(folder, 'switch', '-q', 'anderer')
  await expect(
    module.commit({
      id,
      message: 'Alter Branch',
      reference: preview.reference,
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/Branch oder HEAD/)
  expect(git(folder, 'branch', '--show-current').trim()).toBe('anderer')
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(git(folder, 'show', ':a.txt')).toBe('A\n')
})

it('R2: bricht bei zusätzlicher Datei nach der Bestätigung ab und erhält sie', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'basis.txt'), 'basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'a.txt'), 'A\n')
  await module.stage({ id, paths: ['a.txt'] })
  const preview = await module.previewCommit(id)
  expect(preview.paths).toEqual(['a.txt'])
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  writeFileSync(join(folder, 'dazu.txt'), 'dazu\n')
  git(folder, 'add', 'dazu.txt')
  const index = readFileSync(join(folder, '.git', 'index'))
  await expect(
    module.commit({
      id,
      message: 'Nur A',
      reference: preview.reference,
      foreign: true,
      sensitive: false,
    }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  expect(git(folder, 'show', ':dazu.txt')).toBe('dazu\n')
  await expect(
    module.commit({
      id,
      message: 'Nochmals',
      reference: preview.reference,
      foreign: true,
      sensitive: false,
    }),
  ).rejects.toThrow(/Bestätigung fehlt/)
})

it('R2: bindet beide Seiten einer Umbenennung an die Bestätigung', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'alt.txt'), 'Zeile eins\nZeile zwei\nZeile drei\n')
  writeFileSync(join(folder, 'bleibt.txt'), 'bleibt\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'mv', 'alt.txt', 'neu.txt')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  const first = await module.previewCommit(id)
  expect(first.paths).toEqual(['neu.txt'])
  writeFileSync(join(folder, 'neu.txt'), 'Zeile eins\nZeile zwei\nZeile drei\nneu\n')
  git(folder, 'add', 'neu.txt')
  await expect(
    module.commit({
      id,
      message: 'Umbenannt',
      reference: first.reference,
      foreign: true,
      sensitive: false,
    }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(git(folder, 'show', ':neu.txt')).toContain('neu\n')
  const second = await module.previewCommit(id)
  writeFileSync(join(folder, 'alt.txt'), 'Zeile eins\nZeile zwei\nZeile drei\n')
  git(folder, 'add', 'alt.txt')
  const index = readFileSync(join(folder, '.git', 'index'))
  await expect(
    module.commit({
      id,
      message: 'Umbenannt 2',
      reference: second.reference,
      foreign: true,
      sensitive: false,
    }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(readFileSync(join(folder, '.git', 'index')).equals(index)).toBe(true)
  expect(git(folder, 'show', ':alt.txt')).toBe('Zeile eins\nZeile zwei\nZeile drei\n')
  expect(git(folder, 'show', ':neu.txt')).toContain('neu\n')
})

it('R2: führt gleichzeitige Commits mit derselben Bestätigung nur einmal aus', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'basis.txt'), 'basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'a.txt'), 'A\n')
  await module.stage({ id, paths: ['a.txt'] })
  const preview = await module.previewCommit(id)
  const request = {
    id,
    message: 'Einmalig',
    reference: preview.reference,
    foreign: false,
    sensitive: false,
  }
  const results = await Promise.allSettled([module.commit(request), module.commit(request)])
  expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
  const rejected = results.filter((result) => result.status === 'rejected')
  expect(rejected).toHaveLength(1)
  expect((rejected[0] as PromiseRejectedResult).reason.message).toMatch(/Bestätigung fehlt/)
  expect(git(folder, 'rev-list', '--count', 'HEAD').trim()).toBe('2')
  expect(git(folder, 'log', '-1', '--format=%s').trim()).toBe('Einmalig')
  expect(git(folder, 'status', '--porcelain')).toBe('')
})

it('R2: bindet die Vorschau an das Projekt', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'basis.txt'), 'basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const other = init()
  writeFileSync(join(other, 'ander.txt'), 'ander\n')
  git(other, 'add', '-A')
  git(other, 'commit', '-q', '-m', 'Andere Basis')
  const id = projects.add(folder)[0].id
  const otherId = projects.add(other)[0].id
  const module = new Git(projects)
  writeFileSync(join(folder, 'a.txt'), 'A\n')
  await module.stage({ id, paths: ['a.txt'] })
  const preview = await module.previewCommit(id)
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  await expect(
    module.commit({
      id: otherId,
      message: 'Falsch',
      reference: preview.reference,
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/passt nicht zum Projekt/)
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(head)
  expect(git(folder, 'show', ':a.txt')).toBe('A\n')
})

it('R4: meldet sensible Namen in Unterordnern vor dem Vormerken und Commit', async () => {
  expect(sensitivePath('.env')).toBe(true)
  expect(sensitivePath('.env.production')).toBe(true)
  expect(sensitivePath('konfig/.env')).toBe(true)
  expect(sensitivePath('konfig/.env.production')).toBe(true)
  expect(sensitivePath('paket/.npmrc')).toBe(true)
  expect(sensitivePath('.npmrc')).toBe(true)
  expect(sensitivePath('.ssh/id_rsa')).toBe(true)
  expect(sensitivePath('schlüssel/id_ed25519')).toBe(true)
  expect(sensitivePath('zertifikat/server.pem')).toBe(true)
  expect(sensitivePath('quellen/harmlos.txt')).toBe(false)
  expect(sensitivePath('env.txt')).toBe(false)
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'harmlos.txt'), 'harmlos\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const base = git(folder, 'rev-parse', 'HEAD').trim()
  mkdirSync(join(folder, 'konfig'))
  mkdirSync(join(folder, 'paket'))
  mkdirSync(join(folder, 'schlüssel'))
  mkdirSync(join(folder, 'zertifikat'))
  const geheim: Record<string, string> = {
    '.env': 'INHALT-ENV-GEHEIM\n',
    'bundle.p12': 'INHALT-P12-GEHEIM\n',
    'konfig/.env.production': 'INHALT-PROD-GEHEIM\n',
    'paket/.npmrc': 'INHALT-NPM-GEHEIM\n',
    'schlüssel/id_ed25519': 'INHALT-KEY-GEHEIM\n',
    'zertifikat/server.pem': 'INHALT-PEM-GEHEIM\n',
  }
  for (const [name, text] of Object.entries(geheim)) writeFileSync(join(folder, name), text)
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const names = Object.keys(geheim).sort()
  const staged = await module.stage({ id, paths: names })
  expect(staged.index.sensitive).toEqual(names)
  expect(staged.own).toEqual(names)
  const preview = await module.previewCommit(id)
  expect(preview.sensitive).toEqual(names)
  expect(JSON.stringify([staged, preview])).not.toMatch(
    /INHALT-(?:ENV|P12|PROD|NPM|KEY|PEM)-GEHEIM/,
  )
  let message = ''
  try {
    await module.commit({
      id,
      message: 'Geheim',
      reference: preview.reference,
      foreign: false,
      sensitive: false,
    })
  } catch (e) {
    message = (e as Error).message
  }
  expect(message).toMatch(/Sensible Namen/)
  for (const name of names) expect(message).toContain(name)
  expect(message).not.toMatch(/INHALT-(?:ENV|P12|PROD|NPM|KEY|PEM)-GEHEIM/)
  expect((await module.status(id)).commit).toBe(base)
  const done = await module.commit({
    id,
    message: 'Geheim bestätigt',
    reference: preview.reference,
    foreign: false,
    sensitive: true,
  })
  expect(done.paths).toEqual(names)
  expect(done.status.changes).toEqual([])
})

it('R4: warnt bei sensiblen Namen auf beiden Seiten einer Umbenennung', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, '.env'), 'TARNSECRET-ENV\n')
  mkdirSync(join(folder, 'ordner'))
  writeFileSync(join(folder, 'ordner', 'id_ed25519'), 'TARNSECRET-KEY\n')
  writeFileSync(join(folder, 'harmlos.txt'), 'harmlos\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  mkdirSync(join(folder, 'neu'))
  renameSync(join(folder, '.env'), join(folder, 'offen.txt'))
  renameSync(join(folder, 'ordner', 'id_ed25519'), join(folder, 'neu', 'offen.txt'))
  renameSync(join(folder, 'harmlos.txt'), join(folder, '.env.production'))
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const staged = await module.stage({
    id,
    paths: [
      '.env',
      '.env.production',
      'harmlos.txt',
      'neu/offen.txt',
      'offen.txt',
      'ordner/id_ed25519',
    ],
  })
  const sensitive = ['.env', '.env.production', 'ordner/id_ed25519']
  expect(staged.index.sensitive).toEqual(sensitive)
  const preview = await module.previewCommit(id)
  expect(preview.sensitive).toEqual(sensitive)
  expect(preview.paths).toEqual(['.env.production', 'neu/offen.txt', 'offen.txt'])
  let message = ''
  try {
    await module.commit({
      id,
      message: 'Umbenannt',
      reference: preview.reference,
      foreign: false,
      sensitive: false,
    })
  } catch (e) {
    message = (e as Error).message
  }
  expect(message).toMatch(/Sensible Namen/)
  for (const name of sensitive) expect(message).toContain(name)
  expect(message).not.toMatch(/TARNSECRET-(?:ENV|KEY)/)
  expect((await module.status(id)).commit).toBe(git(folder, 'rev-parse', 'HEAD').trim())
  const done = await module.commit({
    id,
    message: 'Umbenannt bestätigt',
    reference: preview.reference,
    foreign: false,
    sensitive: true,
  })
  expect(done.paths).toEqual(['.env.production', 'neu/offen.txt', 'offen.txt'])
  expect(done.status.changes).toEqual([])
})

it('R6: zeigt Branch und Tag mit gleichem Namen korrekt an und wechselt', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'basis.txt'), 'basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  const head = git(folder, 'rev-parse', 'HEAD').trim()
  git(folder, 'branch', 'other')
  git(folder, 'tag', 'other')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const listed = await module.branches(id)
  expect(listed.current).toBe('main')
  expect(listed.branches).toEqual([
    { name: 'main', commit: head, current: true, upstream: null },
    { name: 'other', commit: head, current: false, upstream: null },
  ])
  expect(listed.branches.map((branch) => branch.name)).not.toContain('heads/other')
  expect(
    parseBranches('refs/heads/main\0' + head + '\0\nrefs/heads/other\0' + head + '\0\n', 'other'),
  ).toEqual([
    { name: 'main', commit: head, current: false, upstream: null },
    { name: 'other', commit: head, current: true, upstream: null },
  ])
  const switched = await module.switchBranch({ id, name: 'other' })
  expect(switched.status.branch).toBe('other')
  expect(switched.branches.current).toBe('other')
  expect(switched.branches.branches).toEqual([
    { name: 'main', commit: head, current: false, upstream: null },
    { name: 'other', commit: head, current: true, upstream: null },
  ])
  const active = await module.branches(id)
  expect(active.current).toBe('other')
  expect(active.branches.find((branch) => branch.name === 'other')?.current).toBe(true)
  expect(active.branches.find((branch) => branch.name === 'main')?.current).toBe(false)
  const back = await module.switchBranch({ id, name: 'main' })
  expect(back.status.branch).toBe('main')
  expect(back.branches.current).toBe('main')
  expect(back.branches.branches.find((branch) => branch.name === 'main')?.current).toBe(true)
  expect(back.branches.branches.find((branch) => branch.name === 'other')?.current).toBe(false)
})

it('R7: beendet den Git-Prozess nach dem Ausgabelimit und wartet auf sein Ende', async () => {
  const projects = open()
  const folder = init()
  const id = projects.add(folder)[0].id
  const work = temp()
  const script = join(work, 'grosse-ausgabe.cjs')
  const marker = join(work, 'lebt.txt')
  writeFileSync(
    script,
    `const { writeFileSync } = require('node:fs')\n` +
      `const marker = process.argv[2]\n` +
      `process.on('SIGTERM', () => {})\n` +
      `process.stdout.on('error', () => {})\n` +
      `const block = Buffer.alloc(9 * 1024 * 1024, 0x78)\n` +
      `process.stdout.end(block)\n` +
      `setTimeout(() => { writeFileSync(marker, 'lebt'); setTimeout(() => process.exit(0), 4000) }, 500)\n`,
  )
  const started = Date.now()
  await expect(
    new Git(projects, { executable: process.execPath, prefix: [script, marker] }).status(id),
  ).rejects.toThrow(/zu groß/)
  expect(Date.now() - started).toBeLessThan(2500)
  await new Promise((done) => setTimeout(done, 400))
  expect(existsSync(marker)).toBe(false)
}, 10000)

function conflictRepo() {
  const folder = init()
  writeFileSync(join(folder, 'text.txt'), 'Basis\n')
  writeFileSync(join(folder, 'geloescht.txt'), 'Basis\n')
  writeFileSync(join(folder, 'bild.bin'), Buffer.from([0, 1, 2]))
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  git(folder, 'switch', '-q', '-c', 'fremd')
  writeFileSync(join(folder, 'text.txt'), 'Fremd\n')
  unlinkSync(join(folder, 'geloescht.txt'))
  writeFileSync(join(folder, 'bild.bin'), Buffer.from([0, 9, 2]))
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Fremd')
  git(folder, 'switch', '-q', 'main')
  writeFileSync(join(folder, 'text.txt'), 'Lokal\n')
  writeFileSync(join(folder, 'geloescht.txt'), 'Lokal geändert\n')
  writeFileSync(join(folder, 'bild.bin'), Buffer.from([0, 7, 2]))
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Lokal')
  let failed = false
  try {
    git(folder, 'merge', 'fremd')
  } catch {
    failed = true
  }
  expect(failed).toBe(true)
  return folder
}

it('J08: zeigt Basis, lokale und fremde Fassung für Text-, Lösch- und Binärkonflikt', async () => {
  const projects = open()
  const folder = conflictRepo()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const text = await module.conflict({ id, path: 'text.txt' })
  expect(text.code).toBe('UU')
  expect(text.base).toMatchObject({
    present: true,
    binary: false,
    text: 'Basis\n',
    size: 6,
    truncated: false,
  })
  expect(text.base.oid).toBe(git(folder, 'rev-parse', ':1:text.txt').trim())
  expect(text.local).toMatchObject({ present: true, binary: false, text: 'Lokal\n', size: 6 })
  expect(text.local.oid).toBe(git(folder, 'rev-parse', ':2:text.txt').trim())
  expect(text.remote).toMatchObject({ present: true, binary: false, text: 'Fremd\n', size: 6 })
  expect(text.remote.oid).toBe(git(folder, 'rev-parse', ':3:text.txt').trim())
  expect(text.worktree.present).toBe(true)
  expect(text.worktree.special).toBe(false)
  expect(text.worktree.text).toContain('<<<<<<<')
  expect(text.worktree.version).toMatch(/^[0-9a-f]{64}$/)
  const deleted = await module.conflict({ id, path: 'geloescht.txt' })
  expect(deleted.code).toBe('UD')
  expect(deleted.base).toMatchObject({ present: true, text: 'Basis\n' })
  expect(deleted.local).toMatchObject({ present: true, text: 'Lokal geändert\n' })
  expect(deleted.remote).toMatchObject({
    present: false,
    oid: null,
    size: 0,
    text: '',
    binary: false,
  })
  expect(deleted.worktree).toMatchObject({
    present: true,
    binary: false,
    text: 'Lokal geändert\n',
  })
  const binary = await module.conflict({ id, path: 'bild.bin' })
  expect(binary.code).toBe('UU')
  expect(binary.base).toMatchObject({ present: true, binary: true, text: '', size: 3 })
  expect(binary.local).toMatchObject({ present: true, binary: true, text: '', size: 3 })
  expect(binary.remote).toMatchObject({ present: true, binary: true, text: '', size: 3 })
  expect(binary.worktree.present).toBe(true)
  expect(binary.worktree.binary).toBe(true)
  expect(binary.worktree.text).toBe('')
  expect(binary.worktree.size).toBe(3)
  await expect(module.conflict({ id, path: 'fehlt.txt' })).rejects.toThrow(/Kein offener Konflikt/)
  await expect(module.resolve({ id, path: 'text.txt', reference: randomUUID() })).rejects.toThrow(
    /Bestätigung fehlt/,
  )
})

it('J08: löst einen Textkonflikt erst nach bestätigter Vorschau und erneuter Prüfung auf', async () => {
  const projects = open()
  const folder = conflictRepo()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const before = readFileSync(join(folder, 'text.txt'), 'utf8')
  const preview = await module.previewResolve({
    id,
    path: 'text.txt',
    resolution: { type: 'text', text: 'Manuell gelöst\n' },
  })
  expect(preview.action).toBe('write')
  expect(preview.source).toBe('text')
  expect(preview.binary).toBe(false)
  expect(preview.text).toBe('Manuell gelöst\n')
  expect(preview.size).toBe(Buffer.byteLength('Manuell gelöst\n'))
  expect(preview.version).toBe(createHash('sha256').update('Manuell gelöst\n').digest('hex'))
  expect(readFileSync(join(folder, 'text.txt'), 'utf8')).toBe(before)
  expect(git(folder, 'ls-files', '-u')).toContain('text.txt')
  const stale = await module.previewResolve({
    id,
    path: 'text.txt',
    resolution: { type: 'text', text: 'Manuell gelöst\n' },
  })
  writeFileSync(join(folder, 'text.txt'), 'extern geändert\n')
  await expect(module.resolve({ id, path: 'text.txt', reference: stale.reference })).rejects.toThrow(
    /geändert|Auflösung erneut prüfen/,
  )
  expect(readFileSync(join(folder, 'text.txt'), 'utf8')).toBe('extern geändert\n')
  expect(git(folder, 'ls-files', '-u')).toContain('text.txt')
  await expect(module.resolve({ id, path: 'text.txt', reference: stale.reference })).rejects.toThrow(
    /Bestätigung fehlt/,
  )
  const wrong = await module.previewResolve({
    id,
    path: 'text.txt',
    resolution: { type: 'text', text: 'Manuell gelöst\n' },
  })
  await expect(
    module.resolve({ id, path: 'geloescht.txt', reference: wrong.reference }),
  ).rejects.toThrow(/passt nicht zu Projekt oder Datei/)
  const confirmed = await module.previewResolve({
    id,
    path: 'text.txt',
    resolution: { type: 'text', text: 'Manuell gelöst\n' },
  })
  const resolved = await module.resolve({ id, path: 'text.txt', reference: confirmed.reference })
  expect(resolved.action).toBe('write')
  expect(resolved.path).toBe('text.txt')
  expect(readFileSync(join(folder, 'text.txt'), 'utf8')).toBe('Manuell gelöst\n')
  expect(git(folder, 'show', ':text.txt')).toBe('Manuell gelöst\n')
  expect(git(folder, 'ls-files', '-u')).not.toContain('text.txt')
  expect(git(folder, 'ls-files', '--stage', 'text.txt').trim()).toMatch(/ 0\ttext\.txt$/)
  expect(
    resolved.status.changes.some(
      (change) => change.path === 'text.txt' && change.kind === 'unmerged',
    ),
  ).toBe(false)
  await expect(module.resolve({ id, path: 'text.txt', reference: confirmed.reference })).rejects.toThrow(
    /Bestätigung fehlt/,
  )
  await expect(
    module.previewResolve({
      id,
      path: 'text.txt',
      resolution: { type: 'side', side: 'local' },
    }),
  ).rejects.toThrow(/Kein offener Konflikt/)
})

it('J08: löst Lösch- und Binärkonflikt ohne automatische Seitenwahl auf', async () => {
  const projects = open()
  const folder = conflictRepo()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const binary = await module.conflict({ id, path: 'bild.bin' })
  const localBytes = readFileSync(join(folder, 'bild.bin'))
  expect(createHash('sha256').update(localBytes).digest('hex')).toBe(binary.worktree.version)
  const remotePreview = await module.previewResolve({
    id,
    path: 'bild.bin',
    resolution: { type: 'side', side: 'remote' },
  })
  expect(remotePreview).toMatchObject({
    action: 'write',
    source: 'remote',
    binary: true,
    text: '',
    size: 3,
  })
  expect(remotePreview.version).toBe(
    createHash('sha256').update(Buffer.from([0, 9, 2])).digest('hex'),
  )
  expect(readFileSync(join(folder, 'bild.bin')).equals(localBytes)).toBe(true)
  expect(git(folder, 'ls-files', '-u', 'bild.bin').trim().split('\n')).toHaveLength(3)
  const binaryStale = await module.previewResolve({
    id,
    path: 'bild.bin',
    resolution: { type: 'side', side: 'remote' },
  })
  writeFileSync(join(folder, 'bild.bin'), Buffer.from([0, 5, 5]))
  await expect(
    module.resolve({ id, path: 'bild.bin', reference: binaryStale.reference }),
  ).rejects.toThrow(/geändert|Auflösung erneut prüfen/)
  expect(readFileSync(join(folder, 'bild.bin')).equals(Buffer.from([0, 5, 5]))).toBe(true)
  const binaryFresh = await module.previewResolve({
    id,
    path: 'bild.bin',
    resolution: { type: 'side', side: 'remote' },
  })
  const binaryResult = await module.resolve({
    id,
    path: 'bild.bin',
    reference: binaryFresh.reference,
  })
  expect(binaryResult.action).toBe('write')
  expect(readFileSync(join(folder, 'bild.bin')).equals(Buffer.from([0, 9, 2]))).toBe(true)
  expect(git(folder, 'ls-files', '-u', 'bild.bin').trim()).toBe('')
  expect(git(folder, 'ls-files', '--stage', 'bild.bin').trim()).toBe(
    `100644 ${binary.remote.oid} 0\tbild.bin`,
  )
  const deletion = await module.conflict({ id, path: 'geloescht.txt' })
  expect(deletion.remote.present).toBe(false)
  const deletePreview = await module.previewResolve({
    id,
    path: 'geloescht.txt',
    resolution: { type: 'side', side: 'remote' },
  })
  expect(deletePreview).toMatchObject({
    action: 'delete',
    source: 'remote',
    binary: false,
    text: '',
    size: 0,
    version: null,
  })
  expect(existsSync(join(folder, 'geloescht.txt'))).toBe(true)
  const deleted = await module.resolve({
    id,
    path: 'geloescht.txt',
    reference: deletePreview.reference,
  })
  expect(deleted.action).toBe('delete')
  expect(existsSync(join(folder, 'geloescht.txt'))).toBe(false)
  expect(git(folder, 'ls-files', 'geloescht.txt').trim()).toBe('')
  expect(git(folder, 'ls-files', '-u', 'geloescht.txt').trim()).toBe('')
  expect(git(folder, 'diff', '--cached', '--name-status', '--', 'geloescht.txt').trim()).toBe(
    'D\tgeloescht.txt',
  )
  const textDelete = await module.previewResolve({
    id,
    path: 'text.txt',
    resolution: { type: 'delete' },
  })
  expect(textDelete).toMatchObject({ action: 'delete', source: 'delete', version: null })
  const textResult = await module.resolve({
    id,
    path: 'text.txt',
    reference: textDelete.reference,
  })
  expect(textResult.action).toBe('delete')
  expect(existsSync(join(folder, 'text.txt'))).toBe(false)
  expect(git(folder, 'ls-files', 'text.txt').trim()).toBe('')
})

it('J08: bricht nach merge --abort sicher ab und erhält den lokalen Stand', async () => {
  const projects = open()
  const folder = conflictRepo()
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const preview = await module.previewResolve({
    id,
    path: 'text.txt',
    resolution: { type: 'text', text: 'Nicht geschrieben\n' },
  })
  git(folder, 'merge', '--abort')
  expect(git(folder, 'ls-files', '-u').trim()).toBe('')
  expect(readFileSync(join(folder, 'text.txt'), 'utf8')).toBe('Lokal\n')
  await expect(module.resolve({ id, path: 'text.txt', reference: preview.reference })).rejects.toThrow(
    /geändert|Bestätigung fehlt|Auflösung erneut prüfen/,
  )
  expect(readFileSync(join(folder, 'text.txt'), 'utf8')).toBe('Lokal\n')
  expect(git(folder, 'ls-files', '-u').trim()).toBe('')
  await expect(module.conflict({ id, path: 'text.txt' })).rejects.toThrow(/Kein offener Konflikt/)
})
