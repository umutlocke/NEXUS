import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { Projects } from '../core/projects'
import { Roster } from '../core/roster'
import { Git } from '../core/git'
import { Worktrees } from '../core/worktrees'
import { WorktreeGit } from '../core/worktree-git'
import { initialPolicy } from '../shared/api'
import { schema, readSchema } from '../core/schema'
import { commitOf } from './commit-of'

let base: string
let root: string
let db: DatabaseSync
let projects: Projects
let roster: Roster
let git: Git
let worktrees: Worktrees
let project: string
let ada: string
let beta: string

const raw = (cwd: string, ...args: string[]) =>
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
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
        GIT_TERMINAL_PROMPT: '0',
      },
    },
  ).trim()
const posix = (path: string) => path.replaceAll('\\', '/')
const commitAll = (cwd: string, message: string) => {
  raw(cwd, 'add', '-A')
  raw(cwd, 'commit', '-q', '-m', message)
}
const attempt = (work: Promise<unknown>) =>
  work.then(
    () => '',
    (error: Error) => error.message,
  )
// Built once and copied, as every Git call starts a process.
let template = ''
beforeAll(() => {
  template = mkdtempSync(join(tmpdir(), 'nexus-worktrees-vorlage-'))
  mkdirSync(join(template, 'src'))
  raw(template, 'init', '-q', '-b', 'main')
  raw(template, 'config', 'user.name', 'Test')
  raw(template, 'config', 'user.email', 'test@example.invalid')
  raw(template, 'config', 'core.autocrlf', 'false')
  writeFileSync(join(template, 'src', 'gemeinsam.txt'), 'Zeile eins\nZeile zwei\n')
  commitAll(template, 'Basis')
}, 30000)
afterAll(() => {
  if (template) rmSync(template, { recursive: true, force: true, maxRetries: 5 })
})
beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-worktrees-')))
  root = join(base, 'projekt')
  cpSync(template, root, { recursive: true, preserveTimestamps: true })
  db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  projects = new Projects(db)
  project = projects.add(root)[0].id
  roster = new Roster(db)
  const position = roster.save({
    type: 'position',
    name: 'Entwicklung',
    unit: null,
    policy: initialPolicy,
  }) as string
  ada = roster.save({
    type: 'agent',
    name: 'Ada',
    provider: 'codex',
    position,
    model: '',
    instructions: '',
  }) as string
  beta = roster.save({
    type: 'agent',
    name: 'Beta',
    provider: 'claude',
    position,
    model: '',
    instructions: '',
  }) as string
  git = new Git(projects)
  worktrees = new Worktrees(db, projects, roster, git.locked.bind(git))
})
afterEach(() => {
  db.close()
  rmSync(base, { recursive: true, force: true, maxRetries: 5 })
})

async function create(agent: string, branch: string, task = 'Gemeinsame Datei bearbeiten') {
  const list = await worktrees.create({ project, agent, branch, task })
  return list.find((item) => item.branch === branch)!
}

it('zwei Agenten bearbeiten dieselbe Datei in getrennten Worktrees isoliert', async () => {
  const first = await create(ada, 'agent/ada')
  const second = await create(beta, 'agent/beta')
  expect(first.path).not.toBe(second.path)
  expect(first.path.startsWith(join(base, 'projekt-nexus-worktrees'))).toBe(true)
  expect(first.state).toBe('active')
  expect(first.agentName).toBe('Ada')
  expect(second.agentName).toBe('Beta')
  expect(first.branch).toBe('agent/ada')
  expect(existsSync(first.path)).toBe(true)
  expect(existsSync(second.path)).toBe(true)
  const file = join('src', 'gemeinsam.txt')
  writeFileSync(join(first.path, file), 'Ada arbeitet hier\nZeile zwei\n')
  writeFileSync(join(second.path, file), 'Beta arbeitet hier\nZeile zwei\n')
  expect(readFileSync(join(first.path, file), 'utf8')).toContain('Ada arbeitet hier')
  expect(readFileSync(join(second.path, file), 'utf8')).toContain('Beta arbeitet hier')
  expect(readFileSync(join(root, file), 'utf8')).toBe('Zeile eins\nZeile zwei\n')
  const list = await worktrees.list(project)
  expect(list.map((item) => [item.agentName, item.branch])).toEqual([
    ['Ada', 'agent/ada'],
    ['Beta', 'agent/beta'],
  ])
  for (const item of list) {
    expect(item.state).toBe('active')
    expect(item.files).toEqual([
      expect.objectContaining({ path: 'src/gemeinsam.txt', kind: 'changed' }),
    ])
  }
  const mainStatus = await git.status(project)
  expect(mainStatus.changes).toEqual([])
  expect(mainStatus.branch).toBe('main')
})

it('lehnt belegte Branches und vorhandene Branches ohne Nebenwirkungen ab', async () => {
  raw(root, 'branch', 'schon/da')
  const error = await attempt(
    worktrees.create({ project, agent: ada, branch: 'schon/da', task: 'Aufgabe' }),
  )
  expect(error).toContain('Branch existiert bereits')
  expect(await worktrees.list(project)).toEqual([])

  const first = await create(ada, 'agent/ada')
  const duplicate = await attempt(
    worktrees.create({ project, agent: beta, branch: 'agent/ada', task: 'Zweiter Auftrag' }),
  )
  expect(duplicate).toContain('bereits einem Worktree zugeordnet')
  expect((await worktrees.list(project)).length).toBe(1)

  const foreign = join(base, 'fremd')
  raw(root, 'worktree', 'add', '-q', '-b', 'fremd/zweig', foreign, 'main')
  const occupied = await attempt(
    worktrees.create({ project, agent: beta, branch: 'fremd/zweig', task: 'Fremder Branch' }),
  )
  expect(occupied).toMatch(/Branch existiert bereits|anderen Arbeitsverzeichnis/)
  expect((await worktrees.list(project)).map((item) => item.id)).toEqual([first.id])
  expect(existsSync(foreign)).toBe(true)
  expect(raw(root, 'worktree', 'list', '--porcelain')).toContain(posix(foreign))
})

it('lässt fremde Worktrees unberührt und löscht beim Vergessen keine Ordner', async () => {
  const foreign = join(base, 'fremd')
  raw(root, 'worktree', 'add', '-q', '-b', 'fremd/arbeit', foreign, 'main')
  writeFileSync(join(foreign, 'src', 'fremd.txt'), 'Fremde Arbeit\n')
  expect(await worktrees.list(project)).toEqual([])
  expect(await attempt(new WorktreeGit(projects).projectStatus(foreign))).toMatch(
    /Git-Verweis|Kein Git-Repository/,
  )
  const unknown = randomUUID()
  expect(await attempt(worktrees.compare({ project, from: unknown, to: null }))).toContain(
    'nicht gefunden',
  )
  expect(await attempt(worktrees.previewRemove({ project, id: unknown }))).toContain(
    'nicht gefunden',
  )
  expect(
    await attempt(worktrees.remove({ project, id: unknown, reference: randomUUID() })),
  ).toContain('Bestätigung fehlt')

  const own = await create(ada, 'agent/ada')
  writeFileSync(join(own.path, 'src', 'offen.txt'), 'Nicht gesichert\n')
  worktrees.forget(project)
  projects.forget(project)
  expect(readFileSync(join(own.path, 'src', 'offen.txt'), 'utf8')).toBe('Nicht gesichert\n')
  expect(readFileSync(join(foreign, 'src', 'fremd.txt'), 'utf8')).toBe('Fremde Arbeit\n')
})

it('erkennt eine manipulierte .git-Datei und entfernt nichts automatisch', async () => {
  const own = await create(ada, 'agent/ada')
  writeFileSync(join(own.path, 'src', 'arbeit.txt'), 'Erhalten\n')
  const dotGit = join(own.path, '.git')
  const original = readFileSync(dotGit, 'utf8')
  expect(original).toMatch(/^gitdir: /)
  // Windows hides this file and refuses to overwrite it in place.
  rmSync(dotGit)
  writeFileSync(dotGit, 'gitdir: ' + posix(join(root, '.git')) + '\n')
  const [changed] = await worktrees.list(project)
  expect(changed.state).toBe('changed')
  expect(changed.error).toMatch(/verändert/)
  expect(await attempt(worktrees.compare({ project, from: own.id, to: null }))).toMatch(
    /verändert|ungültig/,
  )
  expect(await attempt(worktrees.previewRemove({ project, id: own.id }))).toMatch(
    /verändert|ungültig/,
  )
  expect(readFileSync(join(own.path, 'src', 'arbeit.txt'), 'utf8')).toBe('Erhalten\n')
  rmSync(dotGit)
  writeFileSync(dotGit, original)
  expect((await worktrees.list(project))[0].state).toBe('active')

  const gitdir = readFileSync(dotGit, 'utf8')
    .replace(/^gitdir: /, '')
    .trim()
  const common = join(gitdir, 'commondir')
  const commonOriginal = readFileSync(common, 'utf8')
  writeFileSync(common, '..\n')
  expect((await worktrees.list(project))[0].state).toBe('changed')
  expect(existsSync(own.path)).toBe(true)
  writeFileSync(common, commonOriginal)
  expect((await worktrees.list(project))[0].state).toBe('active')
})

it('zeigt abgebrochene Vorgänge nach einem Absturz und löscht nichts', async () => {
  const crossPath = join(base, 'projekt-nexus-worktrees', 'absturz-12345678')
  mkdirSync(crossPath, { recursive: true })
  writeFileSync(join(crossPath, 'rest.txt'), 'Rest einer Arbeit\n')
  const insert = db.prepare(
    'INSERT INTO worktrees(id,project,agent,agent_name,task,branch,path,gitdir,common_dir,state,files,error,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  )
  insert.run(
    randomUUID(),
    project,
    ada,
    'Ada',
    'Abgebrochener Auftrag',
    'agent/absturz',
    crossPath,
    '',
    '',
    'creating',
    '[]',
    '',
    Date.now(),
    Date.now(),
  )
  const removingPath = join(base, 'projekt-nexus-worktrees', 'entfernen-12345678')
  mkdirSync(removingPath, { recursive: true })
  insert.run(
    randomUUID(),
    project,
    ada,
    'Ada',
    'Unterbrochenes Entfernen',
    'agent/entfernen',
    removingPath,
    '',
    '',
    'removing',
    '[]',
    '',
    Date.now(),
    Date.now(),
  )
  const missingPath = join(base, 'projekt-nexus-worktrees', 'weg-12345678')
  insert.run(
    randomUUID(),
    project,
    ada,
    'Ada',
    'Bereits entfernt',
    'agent/weg',
    missingPath,
    '',
    '',
    'removing',
    '[]',
    '',
    Date.now(),
    Date.now(),
  )
  const restarted = new Worktrees(db, projects, roster, git.locked.bind(git))
  const list = await restarted.list(project)
  const crash = list.find((item) => item.branch === 'agent/absturz')!
  expect(crash.state).toBe('aborted')
  expect(crash.error).toMatch(/unterbrochen/)
  expect(readFileSync(join(crossPath, 'rest.txt'), 'utf8')).toBe('Rest einer Arbeit\n')
  const interrupted = list.find((item) => item.branch === 'agent/entfernen')!
  expect(interrupted.state).toBe('aborted')
  expect(existsSync(removingPath)).toBe(true)
  expect(list.find((item) => item.branch === 'agent/weg')).toBeUndefined()
  expect(await attempt(restarted.previewRemove({ project, id: crash.id }))).toMatch(
    /nicht aktiv|abgebrochen|nicht automatisch/i,
  )
  expect(existsSync(crossPath)).toBe(true)

  raw(root, 'branch', 'belegt')
  const failed = await attempt(
    restarted.create({ project, agent: ada, branch: 'belegt', task: 'Fehlversuch' }),
  )
  expect(failed).toContain('Branch existiert bereits')
  expect((await restarted.list(project)).some((item) => item.branch === 'belegt')).toBe(false)
  expect(db.prepare("SELECT COUNT(*) AS n FROM worktrees WHERE branch='belegt'").get()?.n).toBe(0)
})

it('entfernt keinen Worktree mit offenen oder neuen Dateien', async () => {
  const own = await create(ada, 'agent/ada')
  const file = join(own.path, 'src', 'gemeinsam.txt')
  writeFileSync(file, 'Geändert\n')
  expect(await attempt(worktrees.previewRemove({ project, id: own.id }))).toContain(
    'offene Änderung',
  )
  writeFileSync(file, 'Zeile eins\nZeile zwei\n')
  const first = await worktrees.previewRemove({ project, id: own.id })
  expect(first.path).toBe(own.path)
  expect(first.branch).toBe('agent/ada')
  writeFileSync(join(own.path, 'src', 'neu.txt'), 'Noch offen\n')
  expect(
    await attempt(worktrees.remove({ project, id: own.id, reference: first.reference })),
  ).toMatch(/offene Änderung|Stand hat sich geändert/)
  expect(existsSync(join(own.path, 'src', 'neu.txt'))).toBe(true)
})

it('entfernt nur eigene saubere Worktrees nach Bestätigung und behält den Branch', async () => {
  const own = await create(ada, 'agent/ada')
  const file = join(own.path, 'src', 'gemeinsam.txt')
  const second = await worktrees.previewRemove({ project, id: own.id })
  writeFileSync(file, 'Sauber committet\n')
  commitAll(own.path, 'Änderung')
  expect(
    await attempt(worktrees.remove({ project, id: own.id, reference: second.reference })),
  ).toMatch(/offene Änderung|Stand hat sich geändert/)
  expect(existsSync(own.path)).toBe(true)

  const branchHead = commitOf(root, 'refs/heads/agent/ada')
  const third = await worktrees.previewRemove({ project, id: own.id })
  const result = await worktrees.remove({ project, id: own.id, reference: third.reference })
  expect(result.removed).toBe(own.id)
  expect(result.worktrees).toEqual([])
  expect(existsSync(own.path)).toBe(false)
  expect(raw(root, 'branch', '--list', 'agent/ada')).toContain('agent/ada')
  expect(raw(root, 'worktree', 'list', '--porcelain')).not.toContain(posix(own.path))
  expect(commitOf(root, 'refs/heads/agent/ada')).toBe(branchHead)
})

it('wartet auf eine laufende Git-Aktion desselben Projekts', async () => {
  let release = () => {}
  const busy = git.locked(root, () => new Promise<void>((done) => (release = done)))
  const pending = create(ada, 'agent/ada')
  await new Promise((done) => setTimeout(done, 100))
  expect(raw(root, 'branch', '--list', 'agent/ada')).toBe('')
  release()
  await busy
  expect((await pending).state).toBe('active')
})

it('nimmt Besitz, offene Dateien und Zustand nach einem Neustart wieder auf', async () => {
  const profile = join(base, 'profil.sqlite')
  const first = new History(profile)
  const firstWorktrees = new Worktrees(
    first.inspect((value) => value),
    first.projects,
    first.team,
    git.locked.bind(git),
  )
  const position = first.team.save({
    type: 'position',
    name: 'Entwicklung',
    unit: null,
    policy: initialPolicy,
  }) as string
  const agent = first.team.save({
    type: 'agent',
    name: 'Ada',
    provider: 'codex',
    position,
    model: '',
    instructions: '',
  }) as string
  const opened = first.projects.add(root)[0].id
  const list = await firstWorktrees.create({
    project: opened,
    agent,
    branch: 'agent/neustart',
    task: 'Nach Neustart fortsetzen',
  })
  const own = list[0]
  writeFileSync(join(own.path, 'src', 'gemeinsam.txt'), 'Offen nach Neustart\n')
  await firstWorktrees.list(opened)
  first.close()

  const second = new History(profile)
  try {
    expect(second.inspect((value) => readSchema(value))).toBe(schema)
    const restarted = new Worktrees(
      second.inspect((value) => value),
      second.projects,
      second.team,
      git.locked.bind(git),
    )
    const restored = await restarted.list(opened)
    expect(restored).toHaveLength(1)
    expect(restored[0]).toMatchObject({
      id: own.id,
      branch: 'agent/neustart',
      agentName: 'Ada',
      task: 'Nach Neustart fortsetzen',
      state: 'active',
      path: own.path,
    })
    expect(restored[0].files).toEqual([
      expect.objectContaining({ path: 'src/gemeinsam.txt', kind: 'changed' }),
    ])
    expect(await attempt(restarted.previewRemove({ project: opened, id: own.id }))).toContain(
      'offene Änderung',
    )
  } finally {
    second.close()
  }
})

it('übernimmt nur nach geprüftem Vergleich in den Hauptstand', async () => {
  const first = await create(ada, 'agent/ada')
  const file = join('src', 'gemeinsam.txt')
  writeFileSync(join(first.path, file), 'Ada oben\nZeile zwei\n')
  writeFileSync(join(first.path, 'src', 'neu.txt'), 'Neu von Ada\n')
  commitAll(first.path, 'Ada Arbeit')
  const comparison = await worktrees.compare({ project, from: first.id, to: null })
  expect(comparison.ready).toBe(true)
  expect(comparison.conflict).toBe(false)
  expect(comparison.reason).toBe('')
  expect(comparison.to).toMatchObject({ kind: 'project', id: null, branch: 'main' })
  expect(comparison.files.map((item) => item.path).sort()).toEqual([
    'src/gemeinsam.txt',
    'src/neu.txt',
  ])
  expect(comparison.text).toContain('+Ada oben')
  expect(comparison.text).toContain('+Neu von Ada')
  const adopted = await worktrees.adopt({ project, reference: comparison.reference })
  expect(adopted.branch).toBe('main')
  expect(adopted.commit).toMatch(/^[0-9a-f]{40,64}$/)
  expect(readFileSync(join(root, file), 'utf8')).toBe('Ada oben\nZeile zwei\n')
  expect(readFileSync(join(root, 'src', 'neu.txt'), 'utf8')).toBe('Neu von Ada\n')
  expect(raw(root, 'status', '--porcelain')).toBe('')
  expect(adopted.worktrees.find((item) => item.id === first.id)?.state).toBe('active')
  expect(await attempt(worktrees.adopt({ project, reference: comparison.reference }))).toContain(
    'Bestätigung fehlt',
  )
})

it('übernimmt nichts bei offenen Änderungen und verwirft veraltete Vergleiche', async () => {
  const own = await create(ada, 'agent/ada')
  const file = join(root, 'src', 'gemeinsam.txt')
  writeFileSync(join(own.path, 'src', 'neu.txt'), 'Neu\n')
  commitAll(own.path, 'Arbeit')
  const before = readFileSync(file, 'utf8')
  writeFileSync(file, 'Unsichere Änderung im Hauptstand\n')
  const dirtyMain = await worktrees.compare({ project, from: own.id, to: null })
  expect(dirtyMain.ready).toBe(false)
  expect(dirtyMain.reason).toContain('Hauptstand')
  writeFileSync(file, before)
  const clean = await worktrees.compare({ project, from: own.id, to: null })
  expect(clean.ready).toBe(true)
  writeFileSync(join(own.path, 'src', 'offen.txt'), 'Noch offen\n')
  expect(await attempt(worktrees.adopt({ project, reference: clean.reference }))).toContain(
    'Stand hat sich geändert',
  )
  expect(existsSync(join(root, 'src', 'neu.txt'))).toBe(false)
})

it('sperrt Worktree-Schreibaktionen bei unsicherer Projektkonfiguration', async () => {
  const own = await create(ada, 'agent/ada')
  writeFileSync(join(own.path, 'src', 'ada.txt'), 'Ada\n')
  commitAll(own.path, 'Ada')
  writeFileSync(join(root, '.gitattributes'), '* filter=x\n')
  commitAll(root, 'Attribute')
  const marker = join(base, 'ausgefuehrt')
  const trap = `echo x > '${posix(marker)}'; cat`
  appendFileSync(
    join(root, '.git', 'config'),
    `[filter "x"]\n\tclean = "${trap.replaceAll('"', '\\"')}"\n\tsmudge = "${trap.replaceAll('"', '\\"')}"\n\tprocess = "${trap.replaceAll('"', '\\"')}"\n\trequired = true\n`,
  )
  const compared = await worktrees.compare({ project, from: own.id, to: null })
  expect(compared.ready).toBe(true)
  expect(existsSync(marker)).toBe(false)
  expect(await attempt(worktrees.adopt({ project, reference: compared.reference }))).toContain(
    'eigene Programme',
  )
  expect(existsSync(marker)).toBe(false)
  expect(existsSync(join(root, 'src', 'ada.txt'))).toBe(false)
  expect(readFileSync(join(root, 'src', 'gemeinsam.txt'), 'utf8')).toBe('Zeile eins\nZeile zwei\n')
  expect(readFileSync(join(own.path, 'src', 'ada.txt'), 'utf8')).toBe('Ada\n')
  expect(
    await attempt(worktrees.create({ project, agent: beta, branch: 'agent/beta', task: 'Weiter' })),
  ).toContain('eigene Programme')
  expect(await attempt(worktrees.previewRemove({ project, id: own.id }))).toMatch(
    /eigene Programme|geändert|verändert/,
  )
  expect(
    await attempt(worktrees.remove({ project, id: own.id, reference: randomUUID() })),
  ).toContain('Bestätigung')
  expect(existsSync(marker)).toBe(false)
  expect(existsSync(own.path)).toBe(true)
})

// Creating worktrees has its own tests above. Here it is only preparation.
describe('mit zwei Worktrees', () => {
  let first: Awaited<ReturnType<typeof create>>
  let second: typeof first
  beforeEach(async () => {
    first = await create(ada, 'agent/ada')
    second = await create(beta, 'agent/beta')
  })
  it('bricht bei Konflikt ab und erhält beide Stände ohne Konfliktauflösung', async () => {
    const file = join('src', 'gemeinsam.txt')
    writeFileSync(join(first.path, file), 'Ada oben\nZeile zwei\n')
    commitAll(first.path, 'Ada ändert')
    writeFileSync(join(second.path, file), 'Beta oben\nZeile zwei\n')
    commitAll(second.path, 'Beta ändert')
    const beforeAda = commitOf(root, 'refs/heads/agent/ada')
    const beforeBeta = commitOf(root, 'refs/heads/agent/beta')
    const comparison = await worktrees.compare({ project, from: first.id, to: second.id })
    expect(comparison.conflict).toBe(true)
    expect(comparison.conflictFiles).toContain('src/gemeinsam.txt')
    expect(comparison.ready).toBe(false)
    expect(comparison.reason).toContain('Konflikt')
    expect(comparison.text).toContain('+Ada oben')
    expect(comparison.files).toEqual([
      expect.objectContaining({ path: 'src/gemeinsam.txt', deletions: 1, insertions: 1 }),
    ])
    const error = await attempt(worktrees.adopt({ project, reference: comparison.reference }))
    expect(error).toContain('Konflikt')
    expect(readFileSync(join(first.path, file), 'utf8')).toContain('Ada oben')
    expect(readFileSync(join(second.path, file), 'utf8')).toContain('Beta oben')
    expect(commitOf(root, 'refs/heads/agent/ada')).toBe(beforeAda)
    expect(commitOf(root, 'refs/heads/agent/beta')).toBe(beforeBeta)
    expect(raw(second.path, 'status', '--porcelain')).toBe('')
    expect(raw(first.path, 'status', '--porcelain')).toBe('')
  })

  it('übernimmt in einen zweiten Worktree, der Hauptstand bleibt unverändert', async () => {
    writeFileSync(join(second.path, 'src', 'beta.txt'), 'Beta Datei\n')
    commitAll(second.path, 'Beta Arbeit')
    const toSecond = await worktrees.compare({ project, from: second.id, to: first.id })
    expect(toSecond.ready).toBe(true)
    expect(toSecond.conflict).toBe(false)
    const intoWorktree = await worktrees.adopt({ project, reference: toSecond.reference })
    expect(intoWorktree.to).toEqual({ kind: 'worktree', id: first.id })
    expect(intoWorktree.branch).toBe('agent/ada')
    expect(readFileSync(join(first.path, 'src', 'beta.txt'), 'utf8')).toBe('Beta Datei\n')
    expect(existsSync(join(root, 'src', 'beta.txt'))).toBe(false)
    expect(raw(root, 'status', '--porcelain')).toBe('')
  })
})

describe('mit ignorierten Dateien', () => {
  let own: Awaited<ReturnType<typeof create>>
  beforeEach(async () => {
    writeFileSync(join(root, '.gitignore'), '*.local\ndaten/\n')
    commitAll(root, 'Ausnahmen')
    own = await create(ada, 'agent/ada')
  })
  it('nennt ignorierte Dateien vor dem Entfernen und verlangt bei neuen eine neue Bestätigung', async () => {
    const request = { project, id: own.id }
    expect((await worktrees.previewRemove(request)).ignored).toEqual([])
    mkdirSync(join(own.path, 'daten'))
    writeFileSync(join(own.path, 'daten', 'a.txt'), 'x')
    const seen = await worktrees.previewRemove(request)
    expect(seen.ignored).toEqual(['daten/'])
    writeFileSync(join(own.path, 'zugang.local'), 'Nur hier')
    expect(await attempt(worktrees.remove({ ...request, reference: seen.reference }))).toContain(
      'geändert',
    )
    expect(readFileSync(join(own.path, 'zugang.local'), 'utf8')).toBe('Nur hier')
    const { reference, ignored } = await worktrees.previewRemove(request)
    expect(ignored.sort()).toEqual(['daten/', 'zugang.local'])
    await worktrees.remove({ ...request, reference })
    expect(existsSync(own.path)).toBe(false)
  })
})
