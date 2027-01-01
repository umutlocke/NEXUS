import { afterEach, beforeEach, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import {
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
  root = mkdtempSync(join(tmpdir(), 'nexus-skill-n05-robust-'))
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
    id: 'aktiv-skill',
    name: 'Aktiver Skill',
    description: 'Beschreibung für die Prüfung',
    version: '1.0.0',
    keywords: ['prüfung', 'konflikt'],
    category: 'Prüfung',
    purpose: 'Prüft Archive, Links und Abbruch.',
    body: 'Prüfe Änderungen gründlich.\n\n- Schritt eins\n- Schritt zwei',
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
  const first = lib.save({ mode: 'create', id: 'aktiv-skill', draft: draft() })
  lib.save({
    mode: 'update',
    id: 'aktiv-skill',
    expectedRevision: first.revision,
    draft: draft({ version: '1.1.0', body: 'Neue Fassung für die Prüfung.' }),
  })
  const archived = lib.save({
    mode: 'create',
    id: 'archiv-skill',
    draft: draft({ id: 'archiv-skill', name: 'Archivskill', body: 'Archivierter Inhalt.' }),
  })
  lib.status({ id: 'archiv-skill', action: 'archive', expectedRevision: archived.revision })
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

const badArchiveSource: [string, () => void, RegExp][] = [
  [
    'beschädigte Archivdatei',
    () => writeFileSync(join(active, 'skill-archive', 'archiv-skill', 'SKILL.md'), 'kein Kopf'),
    /beschädigt|ungültig/,
  ],
  [
    'fremde Datei im Archivordner',
    () => writeFileSync(join(active, 'skill-archive', 'archiv-skill', 'notiz.txt'), 'fremd'),
    /unzulässige Datei/,
  ],
  [
    'verschachtelter Ordner im Archivordner',
    () => {
      mkdirSync(join(active, 'skill-archive', 'archiv-skill', 'unterordner'), {
        recursive: true,
      })
      writeFileSync(join(active, 'skill-archive', 'archiv-skill', 'unterordner', 'leer.txt'), '')
    },
    /unzulässige Datei/,
  ],
  [
    'fehlende Archivdatei bei leerem Archivordner',
    () => rmSync(join(active, 'skill-archive', 'archiv-skill', 'SKILL.md')),
    /unzulässige Datei/,
  ],
]
it.each(badArchiveSource)(
  'verweigert die Sicherung bei fehlerhaftem Archiv: %s',
  async (_name, apply, message) => {
    createProfile()
    const dbBefore = readFileSync(file)
    apply()
    await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(message)
    expect(existsSync(saved)).toBe(false)
    expect(readFileSync(file).equals(dbBefore)).toBe(true)
  },
)

const badArchive: [string, () => void, RegExp][] = [
  [
    'fehlende Archivdatei',
    () => rmSync(join(saved, 'skill-archive', 'archiv-skill', 'SKILL.md')),
    /unvollständig/,
  ],
  [
    'leere Archivdatei',
    () => writeFileSync(join(saved, 'skill-archive', 'archiv-skill', 'SKILL.md'), ''),
    /Prüfsumme/,
  ],
  [
    'beschädigte Archivdatei mit passendem Manifest',
    () => resealFile('skill-archive/archiv-skill/SKILL.md', 'kein Kopf'),
    /beschädigt|ungültig/,
  ],
  [
    'Archivdatei mit fremder Kennung und passendem Manifest',
    () =>
      resealFile(
        'skill-archive/archiv-skill/SKILL.md',
        buildSkillText(draft({ id: 'fremd-skill', name: 'Fremd' })),
      ),
    /beschädigt|ungültig/,
  ],
  [
    'nicht aufgeführte Datei im Archivordner',
    () => writeFileSync(join(saved, 'skill-archive', 'archiv-skill', 'notiz.txt'), 'fremd'),
    /nicht aufgeführte/,
  ],
  [
    'verschachtelter Ordner im Archivordner',
    () => {
      mkdirSync(join(saved, 'skill-archive', 'archiv-skill', 'unterordner'), {
        recursive: true,
      })
      writeFileSync(join(saved, 'skill-archive', 'archiv-skill', 'unterordner', 'leer.txt'), '')
    },
    /nicht aufgeführte/,
  ],
  [
    'doppelte Kennung zwischen Skill und Archiv im Manifest',
    () => {
      const manifest = manifestOf() as {
        files: Array<{ name: string; bytes: number; sha256: string }>
      }
      manifest.files.find((entry) => entry.name === 'skill-archive/archiv-skill/SKILL.md')!.name =
        'skill-archive/aktiv-skill/SKILL.md'
      writeFileSync(join(saved, 'manifest.json'), JSON.stringify(manifest))
    },
    /Ungültiges Sicherungsmanifest/,
  ],
  [
    'Archivdatei mit Größe 0 im Manifest',
    () => {
      const manifest = manifestOf() as {
        files: Array<{ name: string; bytes: number; sha256: string }>
      }
      manifest.files.find((entry) => entry.name === 'skill-archive/archiv-skill/SKILL.md')!.bytes =
        0
      writeFileSync(join(saved, 'manifest.json'), JSON.stringify(manifest))
    },
    /Ungültiges Sicherungsmanifest/,
  ],
]
it.each(badArchive)('weist fehlerhafte Archive in der Sicherung ab: %s', async (_name, apply, message) => {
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
})

const linkSource: [string, () => void, RegExp][] = [
  [
    'symbolischer Link auf die Archivdatei',
    () => {
      const target = join(active, 'skill-archive', 'archiv-skill', 'SKILL.md')
      const outside = join(root, 'aussen-archiv.md')
      copyFileSync(target, outside)
      rmSync(target)
      symlinkSync(outside, target)
    },
    /Verknüpfung|Sonderdatei/,
  ],
  [
    'symbolischer Link auf den Archivordner',
    () => {
      const target = join(active, 'skill-archive')
      const outside = join(root, 'aussen-archiv')
      mkdirSync(outside)
      copyFileSync(
        join(target, 'archiv-skill', 'SKILL.md'),
        join(outside, 'SKILL.md'),
      )
      rmSync(target, { recursive: true })
      symlinkSync(outside, target, 'junction')
    },
    /Verknüpfung|Sonderdatei/,
  ],
  [
    'mehrfach verlinkte Archivdatei',
    () =>
      linkSync(
        join(active, 'skill-archive', 'archiv-skill', 'SKILL.md'),
        join(root, 'zweiter-archivname.md'),
      ),
    /Verknüpfung|Sonderdatei/,
  ],
  [
    'symbolischer Link auf den Verlaufsordner',
    () => {
      const target = join(active, 'skill-history')
      const outside = join(root, 'aussen-verlauf')
      mkdirSync(outside)
      rmSync(target, { recursive: true })
      symlinkSync(outside, target)
    },
    /Verknüpfung|Sonderdatei/,
  ],
  [
    'symbolischer Link auf den Skill-Zustand',
    () => {
      const target = join(active, 'skill-state.json')
      const outside = join(root, 'aussen-zustand.json')
      copyFileSync(target, outside)
      rmSync(target)
      symlinkSync(outside, target)
    },
    /Verknüpfung|Sonderdatei/,
  ],
]
it.skipIf(process.platform === 'win32').each(linkSource)(
  'weist Links in der Quelle ab, ohne nach außen zu folgen: %s',
  async (_name, apply, message) => {
    createProfile()
    const outsideFile = join(root, 'aussen-datei.txt')
    writeFileSync(outsideFile, 'unverändert')
    const dbBefore = readFileSync(file)
    apply()
    await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(message)
    expect(existsSync(saved)).toBe(false)
    expect(readFileSync(outsideFile, 'utf8')).toBe('unverändert')
    expect(readFileSync(file).equals(dbBefore)).toBe(true)
  },
)

it.skipIf(process.platform === 'win32')(
  'weist Links in der Sicherung ab und lässt das isolierte Ziel sowie die Quelle unberührt',
  async () => {
    createProfile()
    await saveProfile(file, saved, 'Test')
    const activeBefore = managedFiles(active)
    const dbBefore = readFileSync(file)
    const outsideFile = join(root, 'aussen-datei.txt')
    writeFileSync(outsideFile, 'unverändert')
    const original = readFileSync(join(saved, 'skill-archive', 'archiv-skill', 'SKILL.md'))

    const archive = join(saved, 'skill-archive', 'archiv-skill', 'SKILL.md')
    rmSync(archive)
    symlinkSync(outsideFile, archive)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig|Verknüpfung|Sonderdatei/)
    expect(existsSync(copy)).toBe(false)
    rmSync(archive)
    writeFileSync(archive, original)

    const historyDir = join(saved, 'skill-history', 'aktiv-skill')
    const historyFile = join(historyDir, readdirSync(historyDir)[0])
    const originalHistory = readFileSync(historyFile)
    rmSync(historyFile)
    symlinkSync(outsideFile, historyFile)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig|Verknüpfung|Sonderdatei/)
    expect(existsSync(copy)).toBe(false)
    rmSync(historyFile)
    writeFileSync(historyFile, originalHistory)

    const stateFile = join(saved, 'skill-state.json')
    const originalState = readFileSync(stateFile)
    rmSync(stateFile)
    symlinkSync(outsideFile, stateFile)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig|Verknüpfung|Sonderdatei/)
    expect(existsSync(copy)).toBe(false)
    rmSync(stateFile)
    writeFileSync(stateFile, originalState)

    const archiveRoot = join(saved, 'skill-archive')
    const outsideArchive = join(root, 'aussen-sicherung-archiv')
    mkdirSync(outsideArchive)
    copyFileSync(
      join(archiveRoot, 'archiv-skill', 'SKILL.md'),
      join(outsideArchive, 'SKILL.md'),
    )
    const archiveSkillFile = join(archiveRoot, 'archiv-skill', 'SKILL.md')
    rmSync(archiveRoot, { recursive: true })
    mkdirSync(archiveRoot)
    symlinkSync(outsideArchive, join(archiveRoot, 'archiv-skill'))
    expect(existsSync(archiveSkillFile)).toBe(true)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/Verknüpfung|Sonderdatei|unvollständig/)
    expect(existsSync(copy)).toBe(false)
    rmSync(archiveRoot, { recursive: true })
    mkdirSync(join(archiveRoot, 'archiv-skill'), { recursive: true })
    copyFileSync(join(outsideArchive, 'SKILL.md'), archiveSkillFile)

    const nested = join(archiveRoot, 'archiv-skill', 'unterordner')
    symlinkSync(outsideArchive, nested)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/Verknüpfung|Sonderdatei/)
    expect(existsSync(copy)).toBe(false)
    rmSync(nested)

    const hard = join(root, 'harter-link')
    linkSync(archiveSkillFile, hard)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig|Verknüpfung/)
    expect(existsSync(copy)).toBe(false)
    rmSync(hard)

    expect(readFileSync(outsideFile, 'utf8')).toBe('unverändert')
    expect(managedFiles(active)).toEqual(activeBefore)
    expect(readFileSync(file).equals(dbBefore)).toBe(true)
    await expect(restoreProfile(saved, copy)).resolves.toMatchObject({ format: 2 })
  },
)

it('bricht die Wiederherstellung in einem bestehenden isolierten Ziel ab und erhält dessen Daten', async () => {
  createProfile()
  await saveProfile(file, saved, 'Test')
  const activeBefore = managedFiles(active)
  const dbBefore = readFileSync(file)
  const target = join(root, 'isolierter-bereich')
  mkdirSync(target)
  const sentinel = join(target, 'bestand.txt')
  writeFileSync(sentinel, 'vorhandene Daten')
  await expect(restoreProfile(saved, target)).rejects.toThrow()
  expect(readFileSync(sentinel, 'utf8')).toBe('vorhandene Daten')
  expect(readdirSync(target).sort()).toEqual(['bestand.txt'])
  expect(existsSync(join(target, 'nexus.sqlite'))).toBe(false)
  expect(managedFiles(active)).toEqual(activeBefore)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
})

it('bricht die Sicherung ab, wenn sich die Archivdatei während der Sicherung ändert', async () => {
  createProfile()
  const dbBefore = readFileSync(file)
  const pending = saveProfile(file, saved, 'Test')
  writeFileSync(
    join(active, 'skill-archive', 'archiv-skill', 'SKILL.md'),
    buildSkillText(draft({ id: 'archiv-skill', name: 'Archiv geändert', version: '1.0.1' })),
  )
  await expect(pending).rejects.toThrow(/während der Sicherung geändert/)
  expect(existsSync(saved)).toBe(false)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
})
