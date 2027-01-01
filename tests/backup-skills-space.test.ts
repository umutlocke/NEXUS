import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { SkillLibrary } from '../core/skill-library'
import { restoreProfile, saveProfile } from '../core/backup'
import type { SkillData } from '../shared/skills'

const space = vi.hoisted(() => ({ failSuffix: null as string | null }))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  const writeFileSync: typeof actual.writeFileSync = (...args) => {
    const target = String(args[0])
    if (space.failSuffix && target.endsWith(space.failSuffix)) {
      throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' })
    }
    return actual.writeFileSync(...args)
  }
  return { ...actual, writeFileSync }
})

let root: string
let active: string
let file: string
let saved: string
let copy: string

beforeEach(() => {
  space.failSuffix = null
  root = mkdtempSync(join(tmpdir(), 'nexus-skill-speicher-'))
  active = join(root, 'aktiv')
  mkdirSync(active)
  file = join(active, 'nexus.sqlite')
  new History(file).close()
  const lib = new SkillLibrary(active, join(root, 'gebündelt'))
  lib.save({ mode: 'create', id: 'raum-skill', draft: draft() })
  saved = join(root, 'sicherung')
  copy = join(root, 'kopie')
})
afterEach(() => {
  space.failSuffix = null
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})

function draft(extra: Partial<SkillData> = {}): SkillData {
  return {
    id: 'raum-skill',
    name: 'Raumskill',
    description: 'Testet Speichermangel',
    version: '1.0.0',
    keywords: ['speicher', 'test'],
    body: 'Inhalt für den Speichertest.',
    ...extra,
  }
}

it('entfernt bei Platzmangel beim Schreiben der Skill-Datei die unvollständige Sicherung', async () => {
  const dbBefore = readFileSync(file)
  const stateBefore = readFileSync(join(active, 'skill-state.json'))
  space.failSuffix = 'SKILL.md'
  await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Speicherplatz/)
  expect(existsSync(saved)).toBe(false)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
  expect(readFileSync(join(active, 'skill-state.json')).equals(stateBefore)).toBe(true)
  space.failSuffix = null
  await expect(saveProfile(file, saved, 'Test')).resolves.toMatchObject({ format: 2 })
})

it('entfernt bei Platzmangel beim Schreiben des Manifests die ganze Sicherung', async () => {
  space.failSuffix = 'manifest.json'
  await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Speicherplatz/)
  expect(existsSync(saved)).toBe(false)
  space.failSuffix = null
  await expect(saveProfile(file, saved, 'Test')).resolves.toMatchObject({ format: 2 })
})

it('entfernt bei Platzmangel während der Wiederherstellung den neuen Ordner und lässt das Profil unberührt', async () => {
  await saveProfile(file, saved, 'Test')
  const activeState = readFileSync(join(active, 'skill-state.json'))
  const activeSkill = readFileSync(join(active, 'skills', 'raum-skill', 'SKILL.md'))
  space.failSuffix = 'SKILL.md'
  await expect(restoreProfile(saved, copy)).rejects.toThrow(/Speicherplatz/)
  expect(existsSync(copy)).toBe(false)
  expect(readFileSync(join(active, 'skill-state.json')).equals(activeState)).toBe(true)
  expect(readFileSync(join(active, 'skills', 'raum-skill', 'SKILL.md')).equals(activeSkill)).toBe(true)
  space.failSuffix = null
  await expect(restoreProfile(saved, copy)).resolves.toMatchObject({ format: 2 })
  expect(existsSync(join(copy, 'skills', 'raum-skill', 'SKILL.md'))).toBe(true)
})

it('entfernt bei Abbruch nach bereits geschriebenen Dateien nur das neue Ziel und erhält Nachbardaten', async () => {
  const lib = new SkillLibrary(active, join(root, 'gebündelt'))
  const archived = lib.save({
    mode: 'create',
    id: 'archiv-raum',
    draft: draft({ id: 'archiv-raum', name: 'Archivraum', body: 'Archivierter Speichertest.' }),
  })
  lib.status({ id: 'archiv-raum', action: 'archive', expectedRevision: archived.revision })
  await saveProfile(file, saved, 'Test')
  const isolated = join(root, 'isolierter-bereich')
  mkdirSync(isolated)
  const sentinel = join(isolated, 'bestand.txt')
  writeFileSync(sentinel, 'vorhandene Daten')
  const target = join(isolated, 'ziel')
  const activeState = readFileSync(join(active, 'skill-state.json'))
  const activeSkill = readFileSync(join(active, 'skills', 'raum-skill', 'SKILL.md'))
  const activeArchive = readFileSync(join(active, 'skill-archive', 'archiv-raum', 'SKILL.md'))
  space.failSuffix = join('skills', 'raum-skill', 'SKILL.md')
  await expect(restoreProfile(saved, target)).rejects.toThrow(/Speicherplatz/)
  expect(existsSync(target)).toBe(false)
  expect(readdirSync(isolated).sort()).toEqual(['bestand.txt'])
  expect(readFileSync(sentinel, 'utf8')).toBe('vorhandene Daten')
  expect(readFileSync(join(active, 'skill-state.json')).equals(activeState)).toBe(true)
  expect(readFileSync(join(active, 'skills', 'raum-skill', 'SKILL.md')).equals(activeSkill)).toBe(
    true,
  )
  expect(
    readFileSync(join(active, 'skill-archive', 'archiv-raum', 'SKILL.md')).equals(activeArchive),
  ).toBe(true)
  space.failSuffix = null
  await expect(restoreProfile(saved, target)).resolves.toMatchObject({ format: 2 })
  expect(existsSync(join(target, 'skills', 'raum-skill', 'SKILL.md'))).toBe(true)
  expect(readFileSync(sentinel, 'utf8')).toBe('vorhandene Daten')
})
