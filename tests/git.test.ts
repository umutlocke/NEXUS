import { it, expect, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'
import {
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
} from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { Git, parseStatus } from '../core/git'
import { gitCommitRequest, gitStageRequest } from '../shared/project'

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
function init() {
  const folder = temp()
  git(folder, 'init', '-q', '-b', 'main')
  git(folder, 'config', 'user.name', 'Test')
  git(folder, 'config', 'user.email', 'test@example.invalid')
  return folder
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
afterEach(() => {
  db?.close()
  db = undefined
  while (roots.length) rmSync(roots.pop()!, { recursive: true, force: true })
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

it('meldet fremde Vormerkungen und sensible Namen vor dem Commit', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'fremd.txt'), 'fremd\n')
  git(folder, 'add', 'fremd.txt')
  writeFileSync(join(folder, 'eigen.txt'), 'eigen\n')
  writeFileSync(join(folder, 'privat.key'), 'geheim\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const staged = await module.stage({ id, paths: ['eigen.txt', 'privat.key'] })
  expect(staged.index.before).toEqual(['fremd.txt'])
  expect(staged.index.foreign).toEqual(['fremd.txt'])
  expect(staged.index.sensitive).toEqual(['privat.key'])
  const paths = staged.index.after
  expect(paths).toEqual(['eigen.txt', 'fremd.txt', 'privat.key'])
  await expect(
    module.commit({ id, message: 'Test', paths, foreign: false, sensitive: true }),
  ).rejects.toThrow(/Fremde vorgemerkte Dateien/)
  await expect(
    module.commit({ id, message: 'Test', paths, foreign: true, sensitive: false }),
  ).rejects.toThrow(/Sensible Namen/)
  await expect(
    module.commit({ id, message: 'Test', paths: ['eigen.txt'], foreign: true, sensitive: true }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect((await module.status(id)).commit).toBeNull()
  const done = await module.commit({
    id,
    message: 'Gemeinsam',
    paths,
    foreign: true,
    sensitive: true,
  })
  expect(done.commit).toMatch(/^[0-9a-f]{40}$/)
  expect(done.paths).toEqual(['eigen.txt', 'fremd.txt', 'privat.key'])
  expect(done.status.changes).toEqual([])
  expect(git(folder, 'log', '-1', '--format=%s').trim()).toBe('Gemeinsam')
})

it('committet nur die bestätigte Indexliste und verliert keine Vormerkung', async () => {
  const projects = open()
  const folder = init()
  writeFileSync(join(folder, 'basis.txt'), 'basis\n')
  git(folder, 'add', '-A')
  git(folder, 'commit', '-q', '-m', 'Basis')
  writeFileSync(join(folder, 'alt.txt'), 'alt\n')
  writeFileSync(join(folder, 'eigen.txt'), 'eigen\n')
  git(folder, 'add', 'alt.txt')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const base = git(folder, 'rev-parse', 'HEAD').trim()
  const staged = await module.stage({ id, paths: ['eigen.txt'] })
  expect(staged.index.foreign).toEqual(['alt.txt'])
  // Zweiter Entwickler merkt während der Bestätigung eine weitere Datei vor.
  writeFileSync(join(folder, 'dazu.txt'), 'dazu\n')
  git(folder, 'add', 'dazu.txt')
  const indexChanged = readFileSync(join(folder, '.git', 'index'))
  await expect(
    module.commit({
      id,
      message: 'Nur eigen',
      paths: ['eigen.txt', 'alt.txt'],
      foreign: true,
      sensitive: false,
    }),
  ).rejects.toThrow(/Index hat sich geändert/)
  expect(git(folder, 'rev-parse', 'HEAD').trim()).toBe(base)
  expect(readFileSync(join(folder, '.git', 'index')).equals(indexChanged)).toBe(true)
  expect(git(folder, 'diff', '--cached', '--name-only').trim().split('\n').sort()).toEqual([
    'alt.txt',
    'dazu.txt',
    'eigen.txt',
  ])
  // Ein Abbruch im Bestätigungsdialog ruft kein Git auf und lässt den Index unverändert.
  expect(readFileSync(join(folder, '.git', 'index')).equals(indexChanged)).toBe(true)
  const current = await module.status(id)
  const all = ['alt.txt', 'dazu.txt', 'eigen.txt']
  expect(
    current.changes
      .filter((change) => change.index !== '.')
      .map((change) => change.path)
      .sort(),
  ).toEqual(all)
  const done = await module.commit({
    id,
    message: 'Alle bestätigt',
    paths: all,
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

it('führt keine Hooks beim Vormerken und Committen aus', async () => {
  const projects = open()
  const folder = init()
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
  install(join(folder, '.git', 'hooks'))
  writeFileSync(join(folder, 'eins.txt'), 'eins\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects)
  const first = await module.stage({ id, paths: ['eins.txt'] })
  const done = await module.commit({
    id,
    message: 'Ohne Hooks',
    paths: first.index.after,
    foreign: false,
    sensitive: false,
  })
  expect(done.status.changes).toEqual([])
  expect(existsSync(marker)).toBe(false)
  const custom = join(temp(), 'hooks-fremd')
  install(custom)
  git(folder, 'config', 'core.hooksPath', custom)
  writeFileSync(join(folder, 'zwei.txt'), 'zwei\n')
  const second = await module.stage({ id, paths: ['zwei.txt'] })
  await module.commit({
    id,
    message: 'Weiter ohne Hooks',
    paths: second.index.after,
    foreign: false,
    sensitive: false,
  })
  expect(existsSync(marker)).toBe(false)
  expect(git(folder, 'log', '-1', '--format=%s').trim()).toBe('Weiter ohne Hooks')
})

it('meldet fehlende Git-Identität beim Commit', async () => {
  const projects = open()
  const folder = init()
  git(folder, 'config', '--unset', 'user.name')
  git(folder, 'config', '--unset', 'user.email')
  writeFileSync(join(folder, 'datei.txt'), 'x\n')
  const id = projects.add(folder)[0].id
  const module = new Git(projects, {
    env: { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: nullDevice, HOME: temp() },
  })
  const staged = await module.stage({ id, paths: ['datei.txt'] })
  await expect(
    module.commit({
      id,
      message: 'Test',
      paths: staged.index.after,
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/Git-Benutzername oder E-Mail fehlt/)
  expect((await module.status(id)).commit).toBeNull()
  git(folder, 'config', 'user.name', 'Test')
  git(folder, 'config', 'user.email', 'test@example.invalid')
  const done = await module.commit({
    id,
    message: 'Test',
    paths: staged.index.after,
    foreign: false,
    sensitive: false,
  })
  expect(done.status.commit).toMatch(/^[0-9a-f]{40}$/)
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
  await expect(
    module.commit({
      id: emptyId,
      message: 'Leer',
      paths: ['x.txt'],
      foreign: false,
      sensitive: false,
    }),
  ).rejects.toThrow(/Keine vorgemerkten Änderungen/)
  expect(gitStageRequest.safeParse({ id, paths: ['a.txt', 'a.txt'] }).success).toBe(false)
  expect(gitStageRequest.safeParse({ id, paths: [] }).success).toBe(false)
  expect(gitStageRequest.safeParse({ id: 'kein-uuid', paths: ['a.txt'] }).success).toBe(false)
  expect(
    gitCommitRequest.safeParse({
      id,
      message: '  ',
      paths: ['a.txt'],
      foreign: false,
      sensitive: false,
    }).success,
  ).toBe(false)
  expect(
    gitCommitRequest.safeParse({
      id,
      message: 'ok',
      paths: ['a.txt'],
      foreign: false,
      sensitive: false,
      extra: 1,
    }).success,
  ).toBe(false)
})
