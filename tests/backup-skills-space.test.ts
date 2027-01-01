import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { SkillLibrary } from '../core/skill-library'
import { restoreProfile, saveProfile } from '../core/backup'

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

function draft() {
  return {
    id: 'raum-skill',
    name: 'Raumskill',
    description: 'Testet Speichermangel',
    version: '1.0.0',
    keywords: ['speicher', 'test'],
    body: 'Inhalt für den Speichertest.',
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
