import { afterEach, beforeEach, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { History } from '../core/history'
import { SkillLibrary } from '../core/skill-library'
import { restoreProfile, saveProfile, verifyProfile } from '../core/backup'
import { schema } from '../core/schema'
import { initialPolicy } from '../shared/api'
import type { SkillData } from '../shared/skills'

let root: string
let active: string
let file: string
let saved: string
let copy: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-profilzustaende-'))
  active = join(root, 'aktiv')
  mkdirSync(active)
  file = join(active, 'nexus.sqlite')
  new History(file).close()
  saved = join(root, 'sicherungen', 'beta8-ä')
  copy = join(root, 'wiederherstellungen', 'beta8-ä')
  mkdirSync(dirname(saved), { recursive: true })
  mkdirSync(dirname(copy), { recursive: true })
})

afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))

function bundledProfile() {
  const bundled = join(root, 'gebündelt')
  mkdirSync(join(bundled, 'review'), { recursive: true })
  writeFileSync(
    join(bundled, 'review', 'SKILL.md'),
    readFileSync(join(process.cwd(), 'skills', 'review', 'SKILL.md')),
  )
  return bundled
}

function draft(extra: Partial<SkillData> = {}): SkillData {
  return {
    id: 'zustand-skill',
    name: 'Zustandsskill Äöü',
    description: 'Prüft Profil- und Projektzustände',
    version: '1.0.0',
    keywords: ['prüfung', 'zustand'],
    category: 'Prüfung',
    purpose: 'Harmloser Testzweck.',
    body: 'Prüfe Zustände gründlich.\n\n- Projekt\n- Rechte',
    ...extra,
  }
}

function sha(data: Buffer | string) {
  return createHash('sha256').update(data).digest('hex')
}

type Tree = Record<string, string>

function treeDigest(dir: string, base = ''): Tree {
  const out: Tree = {}
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name)
    const rel = base ? base + '/' + name : name
    if (lstatSync(path).isDirectory()) Object.assign(out, treeDigest(path, rel))
    else out[rel] = sha(readFileSync(path))
  }
  return out
}

function sideSnapshot(profile: string) {
  const out: Tree = {}
  for (const name of ['exchange-state.json', 'skill-state.json']) {
    const path = join(profile, name)
    if (existsSync(path)) out[name] = sha(readFileSync(path))
  }
  for (const name of ['skills', 'skill-archive', 'skill-history']) {
    const path = join(profile, name)
    if (existsSync(path)) Object.assign(out, treeDigest(path, name))
  }
  return out
}

type Entry = { name: string; bytes: number; sha256: string }

it('sichert und stellt verschiedene Projekt- und Profilzustände vollständig wieder her', async () => {
  const bundled = bundledProfile()
  const projectRoots = [
    join(root, 'Projekte', 'Projekt Ä mit Leerzeichen'),
    join(root, 'Projekte', 'Projekt Zwei'),
    join(root, 'Projekte', 'Projekt Drei'),
  ]
  mkdirSync(join(projectRoots[0], 'unterordner'), { recursive: true })
  writeFileSync(
    join(projectRoots[0], 'unterordner', 'übersicht.md'),
    'Nur im Projekt: äöüß 🚀',
  )
  mkdirSync(projectRoots[1], { recursive: true })
  writeFileSync(join(projectRoots[1], 'datei.txt'), 'Projekt zwei Inhalt')
  mkdirSync(projectRoots[2], { recursive: true })
  const realRoots = projectRoots.map((path) => realpathSync.native(path))

  const history = new History(file)
  let position: string
  let aId: string
  let bId: string
  let noteA: string
  let noteB: string
  let projectsBefore: Array<{ id: string; root: string }>
  let teamBefore: ReturnType<History['team']['list']>
  let rightsBefore: ReturnType<History['rights']['list']>
  try {
    for (const path of projectRoots) history.projects.add(path)
    const projects = history.projects.list()
    aId = projects.find((project) => project.root === realRoots[0])!.id
    bId = projects.find((project) => project.root === realRoots[1])!.id
    position = String(
      history.team.save({
        type: 'position',
        name: 'Entwicklung',
        unit: null,
        policy: { ...initialPolicy, filesRead: 'allow', filesEdit: 'allow' },
      }),
    )
    String(
      history.team.save({
        type: 'agent',
        name: 'Ada',
        provider: 'codex',
        position,
        model: 'mini',
        instructions: '',
      }),
    )
    history.rights.set(aId, position, 'filesEdit', 'allow')
    history.rights.set(bId, position, 'filesEdit', 'deny')
    // Session-only write permission must not leak into the backup or restore.
    history.projects.permit(aId, () => true)
    noteA = history.memory.edit({
      type: 'save',
      form: {
        title: 'Notiz Ä',
        body: 'Inhalt mit Umlauten äöüß 🚀',
        summary: 'Kurzfassung',
        source: 'Team',
        tags: ['beta8', 'profil'],
      },
    })!.id
    noteB = history.memory.edit({
      type: 'save',
      form: { title: 'Zweite Notiz', body: 'Weiterer Inhalt' },
    })!.id
    projectsBefore = projects.map(({ id, root: projectRoot }) => ({ id, root: projectRoot }))
    teamBefore = history.team.list()
    rightsBefore = history.rights.list()
  } finally {
    history.close()
  }

  const lib = new SkillLibrary(active, bundled)
  lib.save({
    mode: 'create',
    id: 'zustand-skill',
    draft: draft({
      id: 'zustand-skill',
      name: 'Projekt-Skill Ä',
      scope: 'project',
      project: aId,
      compatibility: { providers: ['ollama', 'codex'], rights: ['filesRead', 'review'] },
    }),
  })
  const projectSnapshots = projectRoots.map((path) => treeDigest(path))
  const activeSidesBefore = sideSnapshot(active)

  const manifest = (await saveProfile(file, saved, 'Beta 8')) as {
    format: number
    kind: string
    schema: number
    app: string
    bytes: number
    sha256: string
    files: Entry[]
  }
  expect(manifest).toMatchObject({ format: 2, kind: 'nexus-profile', schema, app: 'Beta 8' })
  const savedDb = readFileSync(join(saved, 'nexus.sqlite'))
  expect(manifest.bytes).toBe(savedDb.length)
  expect(manifest.sha256).toBe(sha(savedDb))
  expect(manifest.files.map((entry) => entry.name)).toContain('skills/zustand-skill/SKILL.md')
  for (const entry of manifest.files) {
    const data = readFileSync(join(saved, ...entry.name.split('/')))
    expect(entry.bytes, entry.name).toBe(data.length)
    expect(entry.sha256, entry.name).toBe(sha(data))
  }
  const savedTree = treeDigest(saved)
  expect(
    Object.keys(savedTree).some(
      (name) => name.endsWith('übersicht.md') || name.endsWith('datei.txt'),
    ),
  ).toBe(false)
  expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain(root)
  expect(savedDb.includes('Nur im Projekt')).toBe(false)
  await expect(verifyProfile(saved)).resolves.toMatchObject({ format: 2, schema })

  const live = new History(file)
  try {
    live.memory.edit({
      type: 'save',
      form: { title: 'Nach der Sicherung', body: 'Nur im aktiven Profil' },
    })
  } finally {
    live.close()
  }
  const liveDbBefore = readFileSync(file)
  await restoreProfile(saved, copy)

  expect(readFileSync(file).equals(liveDbBefore)).toBe(true)
  expect(sideSnapshot(active)).toEqual(activeSidesBefore)
  expect(sideSnapshot(copy)).toEqual(activeSidesBefore)
  for (const [index, path] of projectRoots.entries())
    expect(treeDigest(path), path).toEqual(projectSnapshots[index])

  const restored = new History(join(copy, 'nexus.sqlite'))
  try {
    const restoredProjects = restored.projects.list()
    expect(
      restoredProjects.map(({ id, root: projectRoot }) => ({ id, root: projectRoot })),
    ).toEqual(projectsBefore)
    expect(restoredProjects.every((project) => project.writable === false)).toBe(true)
    expect(restored.team.list()).toEqual(teamBefore)
    expect(restored.rights.list()).toEqual(rightsBefore)
    expect(restored.memory.read(noteA)).toMatchObject({
      title: 'Notiz Ä',
      body: 'Inhalt mit Umlauten äöüß 🚀',
      grants: [],
    })
    expect(restored.memory.read(noteB)).toMatchObject({
      title: 'Zweite Notiz',
      body: 'Weiterer Inhalt',
    })
    expect(restored.memory.list({ query: 'Nach der Sicherung' })).toEqual([])
    expect(restored.projects.root(aId)).toBe(realRoots[0])
  } finally {
    restored.close()
  }

  const restoredLib = new SkillLibrary(copy, bundled)
  expect(restoredLib.read('zustand-skill')).toMatchObject({
    origin: 'own',
    scope: 'project',
    project: aId,
    status: 'active',
    compatibility: { providers: ['ollama', 'codex'], rights: ['filesRead', 'review'] },
  })

  const liveAgain = new History(file)
  try {
    expect(liveAgain.memory.list({ query: 'Nach der Sicherung' }).map((note) => note.title)).toEqual(
      ['Nach der Sicherung'],
    )
  } finally {
    liveAgain.close()
  }
})

it('sichert ein Profil mit fehlendem oder verschobenem Projektordner, ohne Projektdateien anzulegen', async () => {
  const gone = join(root, 'Projekte', 'Projekt weg')
  const movedFrom = join(root, 'Projekte', 'Projekt verschoben')
  const movedTo = join(root, 'Projekte', 'neuer Ort')
  mkdirSync(gone, { recursive: true })
  writeFileSync(join(gone, 'weg.txt'), 'Nur im gelöschten Projekt')
  mkdirSync(movedFrom, { recursive: true })
  writeFileSync(join(movedFrom, 'verschoben.txt'), 'Nur im verschobenen Projekt äöü')

  const history = new History(file)
  let noteId: string
  let projectsBefore: Array<{ id: string; root: string }>
  let rightsBefore: ReturnType<History['rights']['list']>
  try {
    history.projects.add(gone)
    history.projects.add(movedFrom)
    const projects = history.projects.list()
    projectsBefore = projects.map(({ id, root: projectRoot }) => ({ id, root: projectRoot }))
    const position = String(
      history.team.save({
        type: 'position',
        name: 'Entwicklung',
        unit: null,
        policy: { ...initialPolicy, filesRead: 'allow' },
      }),
    )
    for (const project of projects)
      history.rights.set(
        project.id,
        position,
        'filesRead',
        project.root === realpathSync.native(gone) ? 'deny' : 'allow',
      )
    noteId = history.memory.edit({
      type: 'save',
      form: { title: 'Projektnotiz', body: 'Bleibt erhalten äöü' },
    })!.id
    rightsBefore = history.rights.list()
  } finally {
    history.close()
  }

  rmSync(gone, { recursive: true, force: true })
  renameSync(movedFrom, movedTo)
  const movedSnapshot = treeDigest(movedTo)

  const manifest = await saveProfile(file, saved, 'Beta 8')
  expect(manifest).toMatchObject({ format: 2 })
  expect(readdirSync(saved).sort()).toEqual(['manifest.json', 'nexus.sqlite'])
  const savedTree = treeDigest(saved)
  expect(
    Object.keys(savedTree).some(
      (name) => name.endsWith('weg.txt') || name.endsWith('verschoben.txt'),
    ),
  ).toBe(false)
  await expect(verifyProfile(saved)).resolves.toMatchObject({ format: 2 })

  const liveDbBefore = readFileSync(file)
  await restoreProfile(saved, copy)
  expect(existsSync(gone)).toBe(false)
  expect(existsSync(movedFrom)).toBe(false)
  expect(existsSync(join(copy, 'Projekte'))).toBe(false)
  expect(treeDigest(movedTo)).toEqual(movedSnapshot)
  expect(readFileSync(file).equals(liveDbBefore)).toBe(true)

  const restored = new History(join(copy, 'nexus.sqlite'))
  try {
    expect(
      restored.projects.list().map(({ id, root: projectRoot }) => ({ id, root: projectRoot })),
    ).toEqual(projectsBefore)
    expect(restored.rights.list()).toEqual(rightsBefore)
    expect(restored.memory.read(noteId)).toMatchObject({
      title: 'Projektnotiz',
      body: 'Bleibt erhalten äöü',
    })
  } finally {
    restored.close()
  }
})

const incomplete: [string, (dir: string) => void, RegExp][] = [
  [
    'fehlendes Manifest bei vorhandenen Seitendateien',
    (dir) => rmSync(join(dir, 'manifest.json')),
    /unvollständig/,
  ],
  [
    'fehlende Datenbank bei vorhandenen Seitendateien',
    (dir) => rmSync(join(dir, 'nexus.sqlite')),
    /unvollständig/,
  ],
  [
    'abgeschnittenes Manifest',
    (dir) => writeFileSync(join(dir, 'manifest.json'), '{"format":2'),
    /Sicherungsmanifest/,
  ],
]
it.each(incomplete)(
  'weist unvollständige oder beschädigte Sicherungen mit Seitendateien ab und erhält vorhandene Ziele: %s',
  async (_name, damage, message) => {
    const bundled = bundledProfile()
    const lib = new SkillLibrary(active, bundled)
    lib.save({
      mode: 'create',
      id: 'zustand-skill',
      draft: draft({ id: 'zustand-skill', name: 'Zustandsskill' }),
    })
    await saveProfile(file, saved, 'Beta 8')
    expect(existsSync(join(saved, 'skills', 'zustand-skill', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(saved, 'skill-state.json'))).toBe(true)
    damage(saved)

    const target = join(root, 'vorhandenes-ziel')
    mkdirSync(target)
    const sentinel = join(target, 'bestand.txt')
    writeFileSync(sentinel, 'vorhandene Daten')
    const dbBefore = readFileSync(file)
    const sidesBefore = sideSnapshot(active)

    await expect(verifyProfile(saved)).rejects.toThrow(message)
    await expect(restoreProfile(saved, target)).rejects.toThrow(message)
    expect(readFileSync(sentinel, 'utf8')).toBe('vorhandene Daten')
    expect(readdirSync(target).sort()).toEqual(['bestand.txt'])
    expect(readFileSync(file).equals(dbBefore)).toBe(true)
    expect(sideSnapshot(active)).toEqual(sidesBefore)
  },
)
