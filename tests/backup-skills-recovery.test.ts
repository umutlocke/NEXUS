// J11d on a real computer: leftovers of a crash, files of the system, links and locks on Windows.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { openProfile } from '../core/profile'
import { SkillLibrary } from '../core/skill-library'
import { restoreProfile, saveProfile, verifyProfile } from '../core/backup'
import { schema } from '../core/schema'
import type { SkillData } from '../shared/skills'
import { seize } from './fixtures/seize'

let root: string, active: string, file: string, saved: string, copy: string, bundled: string
let library: SkillLibrary
const draft = (id: string, version = '1.0.0'): SkillData => ({
  id,
  name: id,
  description: 'Erfundener Skill',
  version,
  keywords: ['test'],
  body: 'Inhalt der Fassung ' + version,
})
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-skill-rest-'))
  active = join(root, 'aktiv')
  bundled = join(root, 'paket')
  saved = join(root, 'sicherung')
  copy = join(root, 'kopie')
  mkdirSync(active)
  mkdirSync(bundled)
  file = join(active, 'nexus.sqlite')
  new History(file).close()
  library = new SkillLibrary(active, bundled)
  library.save({ mode: 'create', id: 'aktiv', draft: draft('aktiv') })
  const old = library.save({ mode: 'create', id: 'alt', draft: draft('alt') })
  library.status({ id: 'alt', action: 'archive', expectedRevision: old.revision })
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
const names = async () => {
  const data = await verifyProfile(saved)
  return data.format === 2 ? data.files.map((item) => item.name) : []
}
const expected = ['skill-archive/alt/SKILL.md', 'skill-state.json', 'skills/aktiv/SKILL.md']

it('übergeht Systemdateien und eigene Zwischendateien, auch in einer kopierten Sicherung', async () => {
  const rest = '.nexus-00000000-0000-4000-8000-000000000000'
  for (const dir of ['skills', 'skills/aktiv', 'skill-archive', 'skill-archive/alt'])
    for (const name of ['.DS_Store', '._SKILL.md', 'desktop.ini', 'Thumbs.db', rest])
      writeFileSync(join(active, dir, name), 'x')
  await saveProfile(file, saved, 'Test')
  expect(await names()).toEqual(expected)
  expect(readdirSync(join(saved, 'skills', 'aktiv'))).toEqual(['SKILL.md'])
  writeFileSync(join(saved, 'skills', '.DS_Store'), 'x')
  writeFileSync(join(saved, 'skills', 'aktiv', 'desktop.ini'), 'x')
  await restoreProfile(saved, copy)
  expect(readdirSync(join(copy, 'skills', 'aktiv'))).toEqual(['SKILL.md'])
  // An unfinished file never belongs into a backup.
  writeFileSync(join(saved, 'skills', 'aktiv', rest), 'x')
  await expect(verifyProfile(saved)).rejects.toThrow('nicht aufgeführte Datei')
})

it('sichert nach einem Absturz beim Archivieren, aber nicht bei einer fehlenden Datei', async () => {
  // Before the move the archive folder is empty, after it the old one.
  mkdirSync(join(active, 'skill-archive', 'aktiv'))
  mkdirSync(join(active, 'skills', 'alt'))
  await saveProfile(file, saved, 'Test')
  expect(await names()).toEqual(expected)
  renameSync(join(active, 'skills', 'aktiv', 'SKILL.md'), join(root, 'weg.md'))
  await expect(saveProfile(file, copy, 'Test')).rejects.toThrow('Betroffen: skills/aktiv')
  expect(existsSync(copy)).toBe(false)
})

it('sichert mit leerem Verlaufsordner und mit mehr Fassungen, als NEXUS behält', async () => {
  const first = library.inventory().skills.find((skill) => skill.id === 'aktiv')!
  library.save({
    mode: 'update',
    id: 'aktiv',
    expectedRevision: first.revision,
    draft: draft('aktiv', '1.0.1'),
  })
  const dir = join(active, 'skill-history', 'aktiv')
  const [only] = readdirSync(dir)
  const rest = only.slice(14)
  for (let i = 1; i <= 21; i++)
    copyFileSync(join(dir, only), join(dir, String(i).padStart(14, '0') + rest))
  mkdirSync(join(active, 'skill-history', 'alt'))
  await saveProfile(file, saved, 'Test')
  const kept = (await names()).filter((name) => name.startsWith('skill-history/'))
  expect(kept).toHaveLength(20)
  expect(kept).toContain('skill-history/aktiv/' + only)
  expect(kept).not.toContain('skill-history/aktiv/' + '1'.padStart(14, '0') + rest)
})

it('folgt weder Junctions noch harten Links', async () => {
  const outside = join(root, 'aussen')
  mkdirSync(join(outside, 'aktiv'), { recursive: true })
  const skill = join(active, 'skills', 'aktiv')
  copyFileSync(join(skill, 'SKILL.md'), join(outside, 'aktiv', 'SKILL.md'))
  await saveProfile(file, saved, 'Test')

  linkSync(join(skill, 'SKILL.md'), join(root, 'zweiter-name.md'))
  await expect(saveProfile(file, copy, 'Test')).rejects.toThrow('Verknüpfung')
  rmSync(skill, { recursive: true })
  symlinkSync(join(outside, 'aktiv'), skill, 'junction')
  await expect(saveProfile(file, copy, 'Test')).rejects.toThrow('Verknüpfung')
  rmSync(join(active, 'skills'), { recursive: true })
  symlinkSync(outside, join(active, 'skills'), 'junction')
  await expect(saveProfile(file, copy, 'Test')).rejects.toThrow('Verknüpfung')

  for (const place of ['skills/aktiv', 'skills']) {
    rmSync(join(saved, place), { recursive: true })
    symlinkSync(
      place === 'skills' ? outside : join(outside, 'aktiv'),
      join(saved, place),
      'junction',
    )
    await expect(restoreProfile(saved, copy)).rejects.toThrow('Verknüpfung')
  }
  expect(existsSync(copy)).toBe(false)
  expect(existsSync(join(outside, 'aktiv', 'SKILL.md'))).toBe(true)
})

it.runIf(process.platform === 'win32')(
  'wartet beim Upgrade eine kurze Windows-Sperre einer Skill-Datei ab',
  async () => {
    const db = new DatabaseSync(file)
    db.exec('PRAGMA user_version=' + (schema - 1))
    db.close()
    const skill = join(active, 'skills', 'aktiv', 'SKILL.md')
    const release = await seize(skill)
    try {
      await expect(openProfile(active, 'Test', [1])).rejects.toThrow(
        /Kein Zugriff.*Betroffen: skills\/aktiv.*Versuche: 2/,
      )
      const opening = openProfile(active, 'Test', [1500])
      await release()
      ;(await opening).close()
    } finally {
      await release()
    }
    const kept = join(active, 'backups', 'vor-schema-' + schema, 'skills', 'aktiv', 'SKILL.md')
    expect(readFileSync(kept).equals(readFileSync(skill))).toBe(true)
  },
)
