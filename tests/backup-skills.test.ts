import { afterEach, beforeEach, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { History } from '../core/history'
import { Exchange } from '../core/exchange'
import { SkillLibrary } from '../core/skill-library'
import { backupBeforeUpgrade, restoreProfile, saveProfile, verifyProfile } from '../core/backup'
import { schema } from '../core/schema'
import { buildSkillText, type SkillData } from '../shared/skills'
import { oldProfile } from './fixtures/old-profile'

let root: string
let active: string
let file: string
let saved: string
let copy: string
let bundledRoot: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-skill-sicherung-'))
  active = join(root, 'aktiv')
  mkdirSync(active)
  bundledRoot = join(root, 'gebündelt')
  mkdirSync(join(bundledRoot, 'review'), { recursive: true })
  writeFileSync(
    join(bundledRoot, 'review', 'SKILL.md'),
    readFileSync(join(process.cwd(), 'skills', 'review', 'SKILL.md')),
  )
  file = join(active, 'nexus.sqlite')
  new History(file).close()
  saved = join(root, 'sicherung')
  copy = join(root, 'kopie')
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))

function draft(extra: Partial<SkillData> = {}): SkillData {
  return {
    id: 'eigener-skill',
    name: 'Eigener Skill',
    description: 'Beschreibung für die Sicherung',
    version: '1.0.0',
    keywords: ['prüfung', 'sicherung'],
    category: 'Prüfung',
    purpose: 'Ein harmloser Testzweck.',
    body: 'Prüfe den Text ruhig.\n\n- Schritt eins\n- Schritt zwei',
    ...extra,
  }
}

function sha(data: Buffer | string) {
  return createHash('sha256').update(data).digest('hex')
}

function walk(dir: string, base: string, out: Record<string, Buffer>) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name)
    const rel = base + '/' + name
    if (lstatSync(path).isDirectory()) walk(path, rel, out)
    else out[rel] = readFileSync(path)
  }
}

function sideSnapshot(profile: string) {
  const out: Record<string, Buffer> = {}
  for (const name of ['exchange-state.json', 'skill-state.json']) {
    const path = join(profile, name)
    if (existsSync(path)) out[name] = readFileSync(path)
  }
  for (const name of ['skills', 'skill-archive', 'skill-history']) {
    const path = join(profile, name)
    if (existsSync(path)) walk(path, name, out)
  }
  return out
}

function expectSameSides(actual: Record<string, Buffer>, expected: Record<string, Buffer>) {
  expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort())
  for (const name of Object.keys(expected)) expect(actual[name].equals(expected[name]), name).toBe(true)
}

const manifestOf = (dir = saved): Record<string, unknown> =>
  JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))

function importExchange(history: History) {
  const sourceDir = join(root, 'quelle')
  mkdirSync(sourceDir)
  const sourceHistory = new History(join(sourceDir, 'nexus.sqlite'))
  let sourceText: string
  let sourceInstallation: string
  let noteId: string
  try {
    const source = new Exchange(sourceHistory.memory, sourceDir, () => [
      {
        id: 'review',
        name: 'Codeprüfung',
        description: 'Änderungen und Risiken prüfen',
        version: '1.0.0',
        keywords: ['review', 'code'],
        body: 'Prüfe Fehlerfälle und Seiteneffekte.',
        updated: 1767000000000,
      },
    ])
    const note = sourceHistory.memory.edit({
      type: 'save',
      form: {
        title: 'Geteilt',
        body: 'Inhalt der ersten Fassung',
        summary: 'Kurzfassung',
        source: 'Teambericht',
        tags: ['planung'],
      },
    })!
    noteId = note.id
    sourceText = source.exportText({
      notes: [{ id: note.id, version: note.version }],
      skills: ['review'],
      projectStable: null,
    })
    sourceInstallation = source.inventory().installation
  } finally {
    sourceHistory.close()
  }
  const exchange = new Exchange(history.memory, active, () => [])
  const preview = exchange.importPreview(sourceText, { projectStable: null, projectContext: false })
  const result = exchange.importApply({
    reference: preview.reference,
    decisions: preview.items.map((item) => ({
      kind: item.kind,
      id: item.id,
      revision: item.revision,
      action: 'import' as const,
    })),
    target: { projectStable: null, projectContext: false },
  })
  expect(result).toMatchObject({ knowledgeImported: 1, skillsImported: 1 })
  return {
    installation: exchange.inventory().installation,
    sourceInstallation,
    noteId,
    sourceText,
  }
}

/** Artificial profile with all skill states and exchange data. */
function fullProfile() {
  const history = new History(file)
  try {
    const imported = importExchange(history)
    const lib = new SkillLibrary(active, bundledRoot)
    const bundled = lib.read('review')
    lib.status({ id: 'review', action: 'disable', expectedRevision: bundled.revision })
    lib.save({
      mode: 'create',
      id: 'aktiv-skill',
      draft: draft({
        id: 'aktiv-skill',
        name: 'Aktiver Skill',
        scope: 'project',
        project: 'projekt-a',
        compatibility: { providers: ['ollama', 'codex'], rights: ['filesRead', 'review'] },
      }),
    })
    const first = lib.save({
      mode: 'create',
      id: 'verlauf-skill',
      draft: draft({ id: 'verlauf-skill', name: 'Verlaufsskill' }),
    })
    lib.save({
      mode: 'update',
      id: 'verlauf-skill',
      expectedRevision: first.revision,
      draft: draft({
        id: 'verlauf-skill',
        name: 'Verlaufsskill',
        version: '1.1.0',
        body: 'Neue Fassung mit Verlauf.',
      }),
    })
    lib.save({
      mode: 'create',
      id: 'archiv-skill',
      draft: draft({ id: 'archiv-skill', name: 'Archivskill' }),
    })
    const archived = lib.read('archiv-skill')
    lib.status({ id: 'archiv-skill', action: 'archive', expectedRevision: archived.revision })
    const disabled = lib.save({
      mode: 'create',
      id: 'deaktiviert-skill',
      draft: draft({ id: 'deaktiviert-skill', name: 'Deaktivierter Skill' }),
    })
    lib.status({ id: 'deaktiviert-skill', action: 'disable', expectedRevision: disabled.revision })
    const preview = lib.importPreview({
      text: buildSkillText(draft({ id: 'importiert-skill', name: 'Importierter Skill' })),
    })
    lib.importApply({
      reference: preview.reference,
      decisions: [
        { id: 'importiert-skill', revision: preview.items[0].revision, action: 'import' },
      ],
    })
    return { imported, lib }
  } finally {
    history.close()
  }
}

function simpleProfile() {
  const lib = new SkillLibrary(active, bundledRoot)
  lib.save({ mode: 'create', id: 'aktiv-skill', draft: draft({ id: 'aktiv-skill' }) })
  return lib
}

function resealFile(
  name: string,
  data: Buffer | string,
  patch?: (manifest: Record<string, unknown>) => void,
) {
  const buffer = typeof data === 'string' ? Buffer.from(data) : data
  const target = join(saved, ...name.split('/'))
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, buffer)
  const manifest = manifestOf() as {
    files: Array<{ name: string; bytes: number; sha256: string }>
  }
  const entry = manifest.files.find((item) => item.name === name)
  if (entry) {
    entry.bytes = buffer.length
    entry.sha256 = sha(buffer)
  } else {
    manifest.files.push({ name, bytes: buffer.length, sha256: sha(buffer) })
    manifest.files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  }
  patch?.(manifest)
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(manifest))
}

it('sichert und stellt aktive, deaktivierte, archivierte, importierte und selbst erstellte Skills vollständig wieder her', async () => {
  const { imported, lib } = fullProfile()
  const activeSides = sideSnapshot(active)
  const originalHistory = lib.history('verlauf-skill')
  const manifest = await saveProfile(file, saved, 'Test')
  expect(manifest).toMatchObject({ format: 2, kind: 'nexus-profile', schema, app: 'Test' })
  const files = (manifest as { files: Array<{ name: string; bytes: number; sha256: string }> }).files
  const names = files.map((item) => item.name).sort()
  expect(names).toEqual(
    [
      'exchange-state.json',
      'skill-archive/archiv-skill/SKILL.md',
      'skill-history/verlauf-skill/' + originalHistoryFile(lib),
      'skill-state.json',
      'skills/aktiv-skill/SKILL.md',
      'skills/deaktiviert-skill/SKILL.md',
      'skills/importiert-skill/SKILL.md',
      'skills/verlauf-skill/SKILL.md',
    ].sort(),
  )
  for (const entry of files) {
    const disk = readFileSync(join(saved, ...entry.name.split('/')))
    expect(entry.bytes).toBe(disk.length)
    expect(entry.sha256).toBe(sha(disk))
    expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain(root)
    if (process.platform !== 'win32') {
      expect(lstatSync(join(saved, ...entry.name.split('/'))).mode & 0o777).toBe(0o600)
    }
  }
  expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain('Aktiver Skill')
  expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain(imported.sourceText.slice(0, 20))
  await expect(verifyProfile(saved)).resolves.toMatchObject({ format: 2 })

  await restoreProfile(saved, copy)
  expectSameSides(sideSnapshot(copy), activeSides)
  expectSameSides(sideSnapshot(active), activeSides)
  for (const name of Object.keys(sideSnapshot(copy))) {
    if (process.platform !== 'win32')
      expect(lstatSync(join(copy, ...name.split('/'))).mode & 0o777).toBe(0o600)
  }

  const restored = new SkillLibrary(copy, bundledRoot)
  const inventory = restored.inventory()
  const statusOf = (id: string) => inventory.skills.find((skill) => skill.id === id)?.status
  expect(statusOf('review')).toBe('disabled')
  expect(statusOf('aktiv-skill')).toBe('active')
  expect(statusOf('verlauf-skill')).toBe('active')
  expect(statusOf('archiv-skill')).toBe('archived')
  expect(statusOf('deaktiviert-skill')).toBe('disabled')
  expect(statusOf('importiert-skill')).toBe('disabled')
  const activeSkill = restored.read('aktiv-skill')
  expect(activeSkill).toMatchObject({
    origin: 'own',
    version: '1.0.0',
    scope: 'project',
    project: 'projekt-a',
    compatibility: { providers: ['ollama', 'codex'], rights: ['filesRead', 'review'] },
  })
  expect(restored.read('verlauf-skill').version).toBe('1.1.0')
  expect(restored.history('verlauf-skill')).toEqual(originalHistory)
  expect(restored.runtime().skills.map((skill) => skill.id).sort()).toEqual([
    'aktiv-skill',
    'verlauf-skill',
  ])
  // Earlier version can still be restored from the restored history.
  const historyEntry = restored.history('verlauf-skill')[0]
  const current = restored.read('verlauf-skill')
  const reverted = restored.restore({
    id: 'verlauf-skill',
    revision: historyEntry.revision,
    expectedRevision: current.revision,
  })
  expect(reverted.version).toBe('1.0.0')

  const db = new History(join(copy, 'nexus.sqlite'))
  try {
    const exchange = new Exchange(db.memory, copy, () => [])
    expect(exchange.inventory().installation).toBe(imported.installation)
    expect(exchange.inventory().installation).not.toBe(imported.sourceInstallation)
    const note = db.memory.read(imported.noteId)
    expect(note).toMatchObject({
      title: 'Geteilt',
      body: 'Inhalt der ersten Fassung',
      grants: [],
    })
    expect(exchange.inventory().skills).toContainEqual(
      expect.objectContaining({ id: 'review', source: 'imported', versions: 1 }),
    )
  } finally {
    db.close()
  }
})

function originalHistoryFile(lib: SkillLibrary) {
  const dir = join(active, 'skill-history', 'verlauf-skill')
  const entries = readdirSync(dir)
  expect(entries).toHaveLength(1)
  expect(lib.history('verlauf-skill')).toHaveLength(1)
  return entries[0]
}

it('sichert nur den Skill-Zustand mit deaktivierten mitgelieferten Skills', async () => {
  const lib = new SkillLibrary(active, bundledRoot)
  const review = lib.read('review')
  lib.status({ id: 'review', action: 'disable', expectedRevision: review.revision })
  const state = readFileSync(join(active, 'skill-state.json'))
  const manifest = await saveProfile(file, saved, 'Test')
  expect(manifest).toMatchObject({
    format: 2,
    files: [
      {
        name: 'skill-state.json',
        bytes: state.length,
        sha256: sha(state),
      },
    ],
  })
  await restoreProfile(saved, copy)
  expect(readFileSync(join(copy, 'skill-state.json')).equals(state)).toBe(true)
  expect(new SkillLibrary(copy, bundledRoot).read('review').status).toBe('disabled')
})

it('sichert Profile ohne Skill-Dateien mit leerer Dateiliste', async () => {
  const manifest = await saveProfile(file, saved, 'Test')
  expect(manifest).toMatchObject({ format: 2, files: [] })
  expect(readdirSync(saved).sort()).toEqual(['manifest.json', 'nexus.sqlite'])
  await restoreProfile(saved, copy)
  expect(readdirSync(copy)).toEqual(['nexus.sqlite'])
})

it('liest ältere Format-1-Sicherungen weiter und übernimmt keine Skill-Dateien', async () => {
  simpleProfile()
  await saveProfile(file, saved, 'Test')
  const manifest = manifestOf() as Record<string, unknown>
  delete manifest.files
  manifest.format = 1
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(manifest))
  expect(existsSync(join(saved, 'skill-state.json'))).toBe(true)
  expect(existsSync(join(saved, 'skills', 'aktiv-skill', 'SKILL.md'))).toBe(true)
  await expect(verifyProfile(saved)).resolves.toMatchObject({ format: 1 })
  await restoreProfile(saved, copy)
  expect(readdirSync(copy)).toEqual(['nexus.sqlite'])
  const restored = new SkillLibrary(copy, bundledRoot)
  expect(restored.inventory().skills.map((skill) => skill.id)).toEqual(['review'])
})

const damage: [string, () => void, RegExp][] = [
  ['fehlende Skill-Datei', () => rmSync(join(saved, 'skills', 'aktiv-skill', 'SKILL.md')), /unvollständig/],
  [
    'fehlende Archivdatei',
    () => rmSync(join(saved, 'skill-archive', 'archiv-skill', 'SKILL.md')),
    /unvollständig/,
  ],
  [
    'fehlende Verlaufsdatei',
    () => rmSync(join(saved, 'skill-history', 'verlauf-skill'), { recursive: true }),
    /unvollständig/,
  ],
  ['fehlender Skill-Zustand', () => rmSync(join(saved, 'skill-state.json')), /unvollständig/],
  [
    'nachträglich veränderte Skill-Datei',
    () => appendFileSync(join(saved, 'skills', 'aktiv-skill', 'SKILL.md'), '\n'),
    /Prüfsumme/,
  ],
  [
    'veraltete Skill-Datei',
    () =>
      writeFileSync(
        join(saved, 'skills', 'aktiv-skill', 'SKILL.md'),
        buildSkillText(draft({ id: 'aktiv-skill', version: '1.0.1', body: 'Alte Fassung.' })),
      ),
    /Prüfsumme/,
  ],
  [
    'beschädigter Zustand mit passendem Manifest',
    () => resealFile('skill-state.json', '{'),
    /beschädigt|ungültig/,
  ],
  [
    'Zustand mit doppelter Kennung und passendem Manifest',
    () =>
      resealFile(
        'skill-state.json',
        JSON.stringify({
          format: 'nexus-skills-state',
          version: 1,
          installation: '00000000-0000-4000-8000-000000000000',
          disabled: ['aktiv-skill', 'aktiv-skill'],
        }) + '\n',
      ),
    /beschädigt|ungültig/,
  ],
  [
    'Skill mit ungültigem Kopf und passendem Manifest',
    () => resealFile('skills/aktiv-skill/SKILL.md', 'kein Kopf'),
    /beschädigt|ungültig/,
  ],
  [
    'Skill mit fremder Kennung und passendem Manifest',
    () =>
      resealFile(
        'skills/aktiv-skill/SKILL.md',
        buildSkillText(draft({ id: 'fremd-skill' })),
      ),
    /beschädigt|ungültig/,
  ],
  [
    'Verlauf mit falscher Prüfsumme und passendem Manifest',
    () => {
      const dir = join(saved, 'skill-history', 'verlauf-skill')
      const name = readdirSync(dir)[0]
      const raw = JSON.parse(readFileSync(join(dir, name), 'utf8'))
      raw.text = raw.text.replace('Schritt zwei', 'Schritt geändert')
      resealFile('skill-history/verlauf-skill/' + name, JSON.stringify(raw) + '\n')
    },
    /beschädigt|ungültig/,
  ],
  [
    'nicht aufgeführte Datei im Skill-Ordner',
    () => writeFileSync(join(saved, 'skills', 'aktiv-skill', 'notiz.txt'), 'fremd'),
    /nicht aufgeführte/,
  ],
  [
    'nicht aufgeführter Skill-Ordner',
    () => {
      const dir = join(saved, 'skills', 'fremd-skill')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'SKILL.md'), buildSkillText(draft({ id: 'fremd-skill' })))
    },
    /nicht aufgeführte/,
  ],
  [
    'nicht aufgeführte Verlaufsdatei',
    () =>
      writeFileSync(
        join(saved, 'skill-history', 'verlauf-skill', '20270101000000-aaaaaaaaaaaa.json'),
        '{}',
      ),
    /nicht aufgeführte/,
  ],
  [
    'Zugangsschlüssel in der Skill-Datei mit passendem Manifest',
    () =>
      resealFile(
        'skills/aktiv-skill/SKILL.md',
        buildSkillText(draft({ id: 'aktiv-skill', body: 'sk-proj-' + 'Test0'.repeat(8) })),
      ),
    /Zugangsschlüssel/,
  ],
  [
    'Zugangsschlüssel im Zustand mit passendem Manifest',
    () =>
      resealFile(
        'skill-state.json',
        JSON.stringify({
          format: 'nexus-skills-state',
          version: 1,
          installation: '00000000-0000-4000-8000-000000000000',
          disabled: ['sk-proj-' + 'Test0'.repeat(8)],
        }) + '\n',
      ),
    /Zugangsschlüssel/,
  ],
]
it.each(damage)('weist bei der Wiederherstellung ab: %s', async (_name, apply, message) => {
  fullProfile()
  const activeBefore = sideSnapshot(active)
  const dbBefore = readFileSync(file)
  await saveProfile(file, saved, 'Test')
  apply()
  await expect(verifyProfile(saved)).rejects.toThrow(message)
  await expect(restoreProfile(saved, copy)).rejects.toThrow(message)
  expect(existsSync(copy)).toBe(false)
  expectSameSides(sideSnapshot(active), activeBefore)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
})

it('weist Skill-Einträge ohne skill-state.json als unvollständig ab', async () => {
  fullProfile()
  await saveProfile(file, saved, 'Test')
  rmSync(join(saved, 'skill-state.json'))
  const manifest = manifestOf() as { files: Array<{ name: string }> }
  manifest.files = manifest.files.filter((entry) => entry.name !== 'skill-state.json')
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(manifest))
  await expect(verifyProfile(saved)).rejects.toThrow(/unvollständig/)
  await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig/)
  expect(existsSync(copy)).toBe(false)
})

const badManifest: [string, (manifest: Record<string, unknown>) => void, RegExp][] = [
  [
    'Pfadausbruch mit zwei Punkten',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      files.push({ name: '../opfer.txt', bytes: 1, sha256: 'a'.repeat(64) })
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'absoluter Pfad',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      files.push({ name: '/tmp/aussen', bytes: 1, sha256: 'a'.repeat(64) })
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'Pfad mit zwei Punkten in der Kennung',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      files.push({ name: 'skills/../aktiv-skill/SKILL.md', bytes: 1, sha256: 'a'.repeat(64) })
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'Pfad mit Backslash',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      files.push({
        name: 'skills\\aktiv-skill\\SKILL.md',
        bytes: 1,
        sha256: 'a'.repeat(64),
      })
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'falsche Endung',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      files.push({ name: 'skills/aktiv-skill/notiz.txt', bytes: 1, sha256: 'a'.repeat(64) })
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'doppelter Eintrag',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      files.push({ ...files[0] })
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'Zustand über 64 KiB',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      const entry = files.find((item) => item.name === 'skill-state.json')!
      entry.bytes = 64 * 1024 + 1
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'Skill über 8192 Bytes',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      const entry = files.find((item) => item.name === 'skills/aktiv-skill/SKILL.md')!
      entry.bytes = 8193
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'Verlauf über 16 KiB',
    (manifest) => {
      const files = manifest.files as Array<Record<string, unknown>>
      const entry = files.find((item) => String(item.name).startsWith('skill-history/'))!
      entry.bytes = 16 * 1024 + 1
    },
    /Ungültiges Sicherungsmanifest/,
  ],
]
it.each(badManifest)('weist ungültige Manifestdaten ab: %s', async (_name, patch, message) => {
  fullProfile()
  await saveProfile(file, saved, 'Test')
  const manifest = manifestOf() as Record<string, unknown>
  patch(manifest)
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(manifest))
  await expect(verifyProfile(saved)).rejects.toThrow(message)
  await expect(restoreProfile(saved, copy)).rejects.toThrow(message)
  expect(existsSync(copy)).toBe(false)
  expect(existsSync(join(root, 'opfer.txt'))).toBe(false)
})

it('weist zu viele Verlaufsdateien je Skill und eine Überschreitung der Gesamtgrenze ab', async () => {
  simpleProfile()
  await saveProfile(file, saved, 'Test')
  const manifest = manifestOf() as {
    files: Array<{ name: string; bytes: number; sha256: string }>
  }
  // More than 20 versions for one skill.
  const many = { ...manifest, files: [...manifest.files] }
  for (let n = 0; n < 21; n++)
    many.files.push({
      name: `skill-history/aktiv-skill/20270101000000-aaaaaaaaaaaa-${n}.json`,
      bytes: 1,
      sha256: 'a'.repeat(64),
    })
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(many))
  await expect(verifyProfile(saved)).rejects.toThrow(/Ungültiges Sicherungsmanifest/)

  const huge = {
    ...manifest,
    files: [
      { name: 'exchange-state.json', bytes: 5 * 1024 * 1024, sha256: 'a'.repeat(64) },
      { name: 'skill-state.json', bytes: 64 * 1024, sha256: 'a'.repeat(64) },
    ] as Array<{ name: string; bytes: number; sha256: string }>,
  }
  for (let s = 0; s < 100; s++) {
    const id = 'skill-' + String(s).padStart(3, '0')
    huge.files.push({ name: `skills/${id}/SKILL.md`, bytes: 8192, sha256: 'a'.repeat(64) })
    for (let n = 0; n < 20; n++)
      huge.files.push({
        name: `skill-history/${id}/20270101000000-aaaaaaaaaaaa-${n}.json`,
        bytes: 16384,
        sha256: 'a'.repeat(64),
      })
  }
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(huge))
  await expect(verifyProfile(saved)).rejects.toThrow(/Ungültiges Sicherungsmanifest/)
})

const badSource: [string, () => void, RegExp][] = [
  [
    'beschädigte Skill-Datei',
    () => writeFileSync(join(active, 'skills', 'aktiv-skill', 'SKILL.md'), 'kein Kopf'),
    /beschädigt|ungültig/,
  ],
  [
    'fremde Datei im Skill-Ordner',
    () => writeFileSync(join(active, 'skills', 'aktiv-skill', 'notiz.txt'), 'fremd'),
    /unzulässige Datei/,
  ],
  [
    'fremder Eintrag im Skill-Wurzelordner',
    () => writeFileSync(join(active, 'skills', 'notiz.txt'), 'fremd'),
    /unzulässige Datei/,
  ],
  [
    'beschädigter Skill-Zustand',
    () => writeFileSync(join(active, 'skill-state.json'), '{'),
    /beschädigt|ungültig/,
  ],
  [
    'Zugangsschlüssel in der Skill-Datei',
    () =>
      writeFileSync(
        join(active, 'skills', 'aktiv-skill', 'SKILL.md'),
        buildSkillText(draft({ id: 'aktiv-skill', body: 'sk-proj-' + 'Test0'.repeat(8) })),
      ),
    /Zugangsschlüssel/,
  ],
  [
    'zu große Skill-Datei',
    () => writeFileSync(join(active, 'skills', 'aktiv-skill', 'SKILL.md'), 'x'.repeat(9000)),
    /zu groß/,
  ],
  [
    'fehlender Zustand bei vorhandenem Skill',
    () => rmSync(join(active, 'skill-state.json')),
    /unvollständig/,
  ],
  [
    'doppelte Kennung in Skill und Archiv',
    () => {
      const dir = join(active, 'skill-archive', 'aktiv-skill')
      mkdirSync(dir, { recursive: true })
      copyFileSync(
        join(active, 'skills', 'aktiv-skill', 'SKILL.md'),
        join(dir, 'SKILL.md'),
      )
    },
    /doppelt|ungültig/,
  ],
  [
    'beschädigte Verlaufsdatei',
    () => {
      const dir = join(active, 'skill-history', 'aktiv-skill')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, '20270101000000-aaaaaaaaaaaa.json'), '{')
    },
    /beschädigt|ungültig/,
  ],
  [
    'fremder Verlaufsdateiname',
    () => {
      const dir = join(active, 'skill-history', 'aktiv-skill')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'fremd.json'), '{}')
    },
    /unzulässige Datei/,
  ],
]
it.each(badSource)('verweigert die Sicherung bei: %s', async (_name, apply, message) => {
  simpleProfile()
  const dbBefore = readFileSync(file)
  apply()
  await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(message)
  expect(existsSync(saved)).toBe(false)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
})

const changes: [string, () => void][] = [
  [
    'Skill-Datei',
    () =>
      writeFileSync(
        join(active, 'skills', 'aktiv-skill', 'SKILL.md'),
        buildSkillText(draft({ id: 'aktiv-skill', version: '1.0.1', body: 'Während der Sicherung.' })),
      ),
  ],
  [
    'Skill-Zustand',
    () => {
      const path = join(active, 'skill-state.json')
      const state = JSON.parse(readFileSync(path, 'utf8'))
      state.disabled.push('weiterer-skill')
      writeFileSync(path, JSON.stringify(state) + '\n')
    },
  ],
  [
    'Skill-Verlauf',
    () => {
      const dir = join(active, 'skill-history', 'verlauf-skill')
      const name = readdirSync(dir)[0]
      const raw = JSON.parse(readFileSync(join(dir, name), 'utf8'))
      raw.savedAt += 1
      writeFileSync(join(dir, '20270101000001-' + raw.revision.slice(0, 12) + '.json'), JSON.stringify(raw) + '\n')
    },
  ],
]
it.each(changes)('bricht ab, wenn sich der Skill-Bestandteil während der Sicherung ändert: %s', async (_name, change) => {
  fullProfile()
  const dbBefore = readFileSync(file)
  const pending = saveProfile(file, saved, 'Test')
  change()
  await expect(pending).rejects.toThrow(/während der Sicherung geändert/)
  expect(existsSync(saved)).toBe(false)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
})

it('behält bei fehlgeschlagener Sicherung vor dem Upgrade die vorige Sicherung', async () => {
  rmSync(file)
  oldProfile(file)
  const lib = new SkillLibrary(active, bundledRoot)
  lib.save({ mode: 'create', id: 'aktiv-skill', draft: draft({ id: 'aktiv-skill' }) })
  const target = (await backupBeforeUpgrade(active, 'Test'))!
  expect(target).toBe(join(active, 'backups', 'vor-schema-' + schema))
  expect(readdirSync(target).sort()).toContain('skills')
  const kept = readFileSync(join(target, 'manifest.json'), 'utf8')
  writeFileSync(join(active, 'skills', 'aktiv-skill', 'SKILL.md'), 'kaputt')
  await expect(backupBeforeUpgrade(active, 'Test')).rejects.toThrow(/beschädigt|ungültig/)
  expect(readFileSync(join(target, 'manifest.json'), 'utf8')).toBe(kept)
  expect(readdirSync(join(active, 'backups'))).toEqual(['vor-schema-' + schema])
})

it('hält Schlüssel aus secrets/ aus Sicherung und Wiederherstellung heraus', async () => {
  fullProfile()
  const key = 'sk-proj-' + 'Test0'.repeat(8)
  mkdirSync(join(active, 'secrets'))
  writeFileSync(join(active, 'secrets', 'openai.bin'), key)
  const activeBefore = sideSnapshot(active)
  await saveProfile(file, saved, 'Test')
  expect(readdirSync(saved)).not.toContain('secrets')
  for (const name of ['manifest.json', 'nexus.sqlite']) {
    expect(readFileSync(join(saved, name)).includes('Test0')).toBe(false)
  }
  await restoreProfile(saved, copy)
  expect(existsSync(join(copy, 'secrets'))).toBe(false)
  expectSameSides(sideSnapshot(active), activeBefore)
})

it.skipIf(process.platform === 'win32')(
  'weist symbolische Links und mehrfach verlinkte Dateien ab, ohne nach außen zu folgen',
  async () => {
    simpleProfile()
    const skillPath = join(active, 'skills', 'aktiv-skill', 'SKILL.md')
    const original = readFileSync(skillPath)
    const outside = join(root, 'aussen.md')
    writeFileSync(outside, original)
    rmSync(skillPath)
    symlinkSync(outside, skillPath)
    await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Verknüpfung|Sonderdatei/)
    expect(existsSync(saved)).toBe(false)
    expect(readFileSync(outside).equals(original)).toBe(true)

    rmSync(skillPath)
    writeFileSync(skillPath, original)
    linkSync(skillPath, join(root, 'zweiter-name.md'))
    await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Verknüpfung|Sonderdatei/)
    expect(existsSync(saved)).toBe(false)
  },
)

it.skipIf(process.platform === 'win32')(
  'weist einen verknüpften Skill-Ordner beim Sichern und einen verknüpften Eintrag in der Sicherung ab',
  async () => {
    simpleProfile()
    const outside = join(root, 'aussen-skill')
    mkdirSync(outside)
    writeFileSync(
      join(outside, 'SKILL.md'),
      readFileSync(join(active, 'skills', 'aktiv-skill', 'SKILL.md')),
    )
    rmSync(join(active, 'skills', 'aktiv-skill'), { recursive: true })
    symlinkSync(outside, join(active, 'skills', 'aktiv-skill'), 'junction')
    await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Verknüpfung|Sonderdatei/)
    expect(existsSync(saved)).toBe(false)

    rmSync(join(active, 'skills', 'aktiv-skill'))
    mkdirSync(join(active, 'skills', 'aktiv-skill'))
    copyFileSync(join(outside, 'SKILL.md'), join(active, 'skills', 'aktiv-skill', 'SKILL.md'))
    await saveProfile(file, saved, 'Test')
    const savedSkill = join(saved, 'skills', 'aktiv-skill', 'SKILL.md')
    rmSync(savedSkill)
    symlinkSync(join(outside, 'SKILL.md'), savedSkill)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig|Verknüpfung|Sonderdatei/)
    expect(existsSync(copy)).toBe(false)
    rmSync(savedSkill)
    copyFileSync(join(outside, 'SKILL.md'), savedSkill)

    const extra = join(saved, 'skills', 'fremd-skill')
    mkdirSync(extra, { recursive: true })
    symlinkSync(outside, join(extra, 'SKILL.md'))
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/nicht aufgeführt|Verknüpfung|Sonderdatei/)
    expect(existsSync(copy)).toBe(false)
  },
)

it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
  'weist gesperrte Skill-Dateien ab, ohne halbe Sicherung oder Wiederherstellung zu hinterlassen',
  async () => {
    simpleProfile()
    const state = join(active, 'skill-state.json')
    chmodSync(state, 0o000)
    try {
      await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Kein Zugriff/)
      expect(existsSync(saved)).toBe(false)
    } finally {
      chmodSync(state, 0o600)
    }
    await saveProfile(file, saved, 'Test')
    const savedSkill = join(saved, 'skills', 'aktiv-skill', 'SKILL.md')
    chmodSync(savedSkill, 0o000)
    try {
      await expect(verifyProfile(saved)).rejects.toThrow(/Kein Zugriff/)
      await expect(restoreProfile(saved, copy)).rejects.toThrow(/Kein Zugriff/)
      expect(existsSync(copy)).toBe(false)
    } finally {
      chmodSync(savedSkill, 0o600)
    }
    await expect(restoreProfile(saved, copy)).resolves.toMatchObject({ format: 2 })
    expect(existsSync(join(copy, 'skills', 'aktiv-skill', 'SKILL.md'))).toBe(true)
  },
)
