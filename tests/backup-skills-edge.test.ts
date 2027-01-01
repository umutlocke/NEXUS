import { afterEach, beforeEach, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { History } from '../core/history'
import { SkillLibrary } from '../core/skill-library'
import { restoreProfile, saveProfile, verifyProfile } from '../core/backup'
import { buildSkillText, type SkillData } from '../shared/skills'

let root: string
let active: string
let file: string
let saved: string
let copy: string
let bundledRoot: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-skill-n05-'))
  active = join(root, 'über', 'prüfungen', 'profil-ä')
  mkdirSync(active, { recursive: true })
  bundledRoot = join(root, 'gebündelt-ü')
  mkdirSync(join(bundledRoot, 'review'), { recursive: true })
  writeFileSync(
    join(bundledRoot, 'review', 'SKILL.md'),
    readFileSync(join(process.cwd(), 'skills', 'review', 'SKILL.md')),
  )
  file = join(active, 'nexus.sqlite')
  new History(file).close()
  saved = join(root, 'sicherungen', 'tief', 'sicherung-ü')
  mkdirSync(dirname(saved), { recursive: true })
  copy = join(root, 'wiederherstellungen', 'tief', 'kopie-ö')
  mkdirSync(dirname(copy), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))

function draft(extra: Partial<SkillData> = {}): SkillData {
  return {
    id: 'umlaut-skill',
    name: 'Prüf-Skill Äöüß',
    description: 'Beschreibung mit Umlauten: äöüß',
    version: '1.0.0',
    keywords: ['prüfung', 'über'],
    category: 'Prüfung',
    purpose: 'Überprüft Änderungen mit Umlauten.',
    body: 'Prüfe Änderungen gründlich.\n\n- Überblick\n- Größe',
    ...extra,
  }
}

function sha(data: Buffer | string) {
  return createHash('sha256').update(data).digest('hex')
}

type ManagedFile = { name: string; bytes: number; sha256: string }

function walk(dir: string, base: string, out: ManagedFile[]) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name)
    const rel = base + '/' + name
    if (lstatSync(path).isDirectory()) walk(path, rel, out)
    else {
      const data = readFileSync(path)
      out.push({ name: rel, bytes: data.length, sha256: sha(data) })
    }
  }
}

function managedFiles(profile: string) {
  const out: ManagedFile[] = []
  for (const top of ['exchange-state.json', 'skill-state.json']) {
    const path = join(profile, top)
    if (existsSync(path)) {
      const data = readFileSync(path)
      out.push({ name: top, bytes: data.length, sha256: sha(data) })
    }
  }
  for (const top of ['skills', 'skill-archive', 'skill-history']) {
    const path = join(profile, top)
    if (existsSync(path)) walk(path, top, out)
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

const manifestOf = (dir = saved): Record<string, unknown> =>
  JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))

function createProfile() {
  const lib = new SkillLibrary(active, bundledRoot)
  const first = lib.save({
    mode: 'create',
    id: 'umlaut-skill',
    draft: draft(),
  })
  lib.save({
    mode: 'update',
    id: 'umlaut-skill',
    expectedRevision: first.revision,
    draft: draft({
      version: '1.1.0',
      body: 'Neue Fassung mit Umlauten: ÄÖÜ äöü ß.\n\n- Überblick',
    }),
  })
  const archived = lib.save({
    mode: 'create',
    id: 'archiv-skill',
    draft: draft({
      id: 'archiv-skill',
      name: 'Archivprüfung Öäü',
      body: 'Archivierter Inhalt mit Umlauten: äöüß.',
    }),
  })
  lib.status({ id: 'archiv-skill', action: 'archive', expectedRevision: archived.revision })
  return lib
}

it('sichert und stellt verschachtelte Pfade mit Umlauten wieder her und vergleicht Dateilisten und Prüfsummen', async () => {
  createProfile()
  // Unmanaged empty files and folders in the profile root are not part of the backup.
  writeFileSync(join(active, 'leer.txt'), '')
  mkdirSync(join(active, 'notizen', 'leer'), { recursive: true })
  writeFileSync(join(active, 'notizen', 'leer', 'leer.txt'), '')
  const activeBefore = managedFiles(active)
  const manifest = await saveProfile(file, saved, 'Test')
  const files = (manifest as { files: ManagedFile[] }).files
  expect(files.map((entry) => entry.name)).toEqual(activeBefore.map((entry) => entry.name))
  expect(files.some((entry) => entry.name.includes('umlaut-skill'))).toBe(true)
  expect(files.some((entry) => entry.name.startsWith('skill-archive/archiv-skill/'))).toBe(true)
  for (const entry of files) {
    const disk = readFileSync(join(saved, ...entry.name.split('/')))
    expect(entry.bytes, entry.name).toBe(disk.length)
    expect(entry.sha256, entry.name).toBe(sha(disk))
  }
  expect(existsSync(join(saved, 'leer.txt'))).toBe(false)
  expect(existsSync(join(saved, 'notizen'))).toBe(false)
  expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain('leer.txt')
  await expect(verifyProfile(saved)).resolves.toMatchObject({ format: 2 })

  await restoreProfile(saved, copy)
  expect(managedFiles(copy)).toEqual(activeBefore)
  expect(managedFiles(active)).toEqual(activeBefore)
  expect(existsSync(join(copy, 'leer.txt'))).toBe(false)
  expect(existsSync(join(copy, 'notizen'))).toBe(false)
  for (const entry of files) {
    const restored = readFileSync(join(copy, ...entry.name.split('/')))
    expect(restored.length, entry.name).toBe(entry.bytes)
    expect(sha(restored), entry.name).toBe(entry.sha256)
  }
  const restored = new SkillLibrary(copy, bundledRoot)
  expect(restored.read('umlaut-skill')).toMatchObject({
    name: 'Prüf-Skill Äöüß',
    version: '1.1.0',
  })
  expect(restored.read('archiv-skill').status).toBe('archived')
  expect(restored.history('umlaut-skill')).toHaveLength(1)
})

const badSourceNested: [string, () => void, RegExp][] = [
  [
    'verschachtelter Ordner im aktiven Skill',
    () => {
      mkdirSync(join(active, 'skills', 'umlaut-skill', 'unterordner'), { recursive: true })
      writeFileSync(join(active, 'skills', 'umlaut-skill', 'unterordner', 'leer.txt'), '')
    },
    /unzulässige Datei/,
  ],
  [
    'verschachtelte Skill-Datei im aktiven Skill',
    () => {
      mkdirSync(join(active, 'skills', 'umlaut-skill', 'unterordner'), { recursive: true })
      writeFileSync(
        join(active, 'skills', 'umlaut-skill', 'unterordner', 'SKILL.md'),
        buildSkillText(draft()),
      )
    },
    /unzulässige Datei/,
  ],
  [
    'verschachtelter Ordner im archivierten Skill',
    () => {
      mkdirSync(join(active, 'skill-archive', 'archiv-skill', 'unterordner'), { recursive: true })
      writeFileSync(join(active, 'skill-archive', 'archiv-skill', 'unterordner', 'leer.txt'), '')
    },
    /unzulässige Datei/,
  ],
  [
    'Umlaut-Ordner im Skill-Bereich',
    () => {
      const dir = join(active, 'skills', 'prüf-skill')
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        join(dir, 'SKILL.md'),
        buildSkillText(draft({ id: 'pruef-skill', name: 'Prüf-Skill' })),
      )
    },
    /unzulässige Datei/,
  ],
  [
    'Umlaut-Ordner im Archivbereich',
    () => {
      const dir = join(active, 'skill-archive', 'prüf-skill')
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        join(dir, 'SKILL.md'),
        buildSkillText(draft({ id: 'pruef-skill', name: 'Prüf-Skill' })),
      )
    },
    /unzulässige Datei/,
  ],
  [
    'Umlaut-Ordner im Verlauf',
    () => {
      const dir = join(active, 'skill-history', 'prüf-skill')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, '20270101000000-aaaaaaaaaaaa.json'), '{}')
    },
    /unzulässige Datei/,
  ],
  [
    'verschachtelter Ordner im Verlauf',
    () => {
      mkdirSync(join(active, 'skill-history', 'umlaut-skill', 'unterordner'), {
        recursive: true,
      })
      writeFileSync(
        join(active, 'skill-history', 'umlaut-skill', 'unterordner', 'leer.txt'),
        '',
      )
    },
    /unzulässige Datei/,
  ],
]
it.each(badSourceNested)(
  'verweigert die Sicherung bei verschachtelten oder Umlaut-Pfaden: %s',
  async (_name, apply, message) => {
    createProfile()
    const dbBefore = readFileSync(file)
    apply()
    await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(message)
    expect(existsSync(saved)).toBe(false)
    expect(readFileSync(file).equals(dbBefore)).toBe(true)
  },
)

const emptySource: [string, () => void, RegExp][] = [
  [
    'leere aktive Skill-Datei',
    () => writeFileSync(join(active, 'skills', 'umlaut-skill', 'SKILL.md'), ''),
    /beschädigt|ungültig/,
  ],
  [
    'leere Archivdatei',
    () => writeFileSync(join(active, 'skill-archive', 'archiv-skill', 'SKILL.md'), ''),
    /beschädigt|ungültig/,
  ],
  [
    'leerer Skill-Zustand',
    () => writeFileSync(join(active, 'skill-state.json'), ''),
    /beschädigt|ungültig/,
  ],
  [
    'leere Verlaufsdatei',
    () => {
      const dir = join(active, 'skill-history', 'umlaut-skill')
      const name = readdirSync(dir)[0]
      writeFileSync(join(dir, name), '')
    },
    /beschädigt|ungültig/,
  ],
]
it.each(emptySource)('verweigert die Sicherung bei leeren geschützten Dateien: %s', async (_name, apply, message) => {
  createProfile()
  const dbBefore = readFileSync(file)
  apply()
  await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(message)
  expect(existsSync(saved)).toBe(false)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
})

const badBackup: [string, () => void, RegExp][] = [
  [
    'leere aktive Skill-Datei in der Sicherung',
    () => writeFileSync(join(saved, 'skills', 'umlaut-skill', 'SKILL.md'), ''),
    /Prüfsumme/,
  ],
  [
    'leere Archivdatei in der Sicherung',
    () => writeFileSync(join(saved, 'skill-archive', 'archiv-skill', 'SKILL.md'), ''),
    /Prüfsumme/,
  ],
  [
    'leere Verlaufsdatei in der Sicherung',
    () => {
      const dir = join(saved, 'skill-history', 'umlaut-skill')
      const name = readdirSync(dir)[0]
      writeFileSync(join(dir, name), '')
    },
    /Prüfsumme/,
  ],
  [
    'verschachtelter leerer Ordner in der Sicherung',
    () => {
      mkdirSync(join(saved, 'skills', 'umlaut-skill', 'unterordner'), { recursive: true })
      writeFileSync(join(saved, 'skills', 'umlaut-skill', 'unterordner', 'leer.txt'), '')
    },
    /nicht aufgeführte/,
  ],
  [
    'Umlaut-Ordner in der Sicherung',
    () => {
      const dir = join(saved, 'skills', 'prüf-skill')
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        join(dir, 'SKILL.md'),
        buildSkillText(draft({ id: 'pruef-skill', name: 'Prüf-Skill' })),
      )
    },
    /nicht aufgeführte/,
  ],
  [
    'verschachtelter Ordner im Verlauf der Sicherung',
    () => {
      mkdirSync(join(saved, 'skill-history', 'umlaut-skill', 'unterordner'), {
        recursive: true,
      })
      writeFileSync(join(saved, 'skill-history', 'umlaut-skill', 'unterordner', 'leer.txt'), '')
    },
    /nicht aufgeführte/,
  ],
]
it.each(badBackup)(
  'weist bei der Wiederherstellung verschachtelte, Umlaut- oder leere Einträge ab: %s',
  async (_name, apply, message) => {
    createProfile()
    await saveProfile(file, saved, 'Test')
    const activeBefore = managedFiles(active)
    const dbBefore = readFileSync(file)
    apply()
    await expect(verifyProfile(saved)).rejects.toThrow(message)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(message)
    expect(existsSync(copy)).toBe(false)
    expect(managedFiles(active)).toEqual(activeBefore)
    expect(readFileSync(file).equals(dbBefore)).toBe(true)
  },
)

const badManifestNames: [string, string][] = [
  ['Umlaut im Manifestpfad', 'skills/prüf-skill/SKILL.md'],
  ['verschachtelter Manifestpfad', 'skills/umlaut-skill/unterordner/SKILL.md'],
  ['verschachtelter Verlaufspfad', 'skill-history/umlaut-skill/unterordner/datei.json'],
]
it.each(badManifestNames)('weist unzulässige Manifestpfade ab: %s', async (_name, path) => {
  createProfile()
  await saveProfile(file, saved, 'Test')
  const activeBefore = managedFiles(active)
  const manifest = manifestOf() as { files: ManagedFile[] }
  manifest.files.push({ name: path, bytes: 1, sha256: 'a'.repeat(64) })
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(manifest))
  await expect(verifyProfile(saved)).rejects.toThrow(/Ungültiges Sicherungsmanifest/)
  await expect(restoreProfile(saved, copy)).rejects.toThrow(/Ungültiges Sicherungsmanifest/)
  expect(existsSync(copy)).toBe(false)
  expect(managedFiles(active)).toEqual(activeBefore)
})
