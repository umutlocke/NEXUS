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
} from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { Git, parseStatus } from '../core/git'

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
