import { afterEach, beforeEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { schema } from '../core/schema'
import { backupBeforeUpgrade, restoreProfile, saveProfile, verifyProfile } from '../core/backup'
import { oldProfile } from './fixtures/old-profile'

let root: string, active: string, file: string, saved: string, copy: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-profil-'))
  active = join(root, 'aktiv')
  file = join(active, 'nexus.sqlite')
  saved = join(root, 'sicherung')
  copy = join(root, 'kopie')
  mkdirSync(active)
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
function read<T>(path: string, fn: (history: History) => T) {
  const history = new History(path)
  try {
    return fn(history)
  } finally {
    history.close()
  }
}
function change(path: string, sql: string) {
  const db = new DatabaseSync(path)
  db.exec(sql)
  db.close()
}
const manifest = () => JSON.parse(readFileSync(join(saved, 'manifest.json'), 'utf8'))
/** A manifest that matches the damaged file, so that the checksum alone cannot catch it. */
function reseal(extra = {}) {
  const data = readFileSync(join(saved, 'nexus.sqlite'))
  const sha256 = createHash('sha256').update(data).digest('hex')
  writeFileSync(
    join(saved, 'manifest.json'),
    JSON.stringify({ ...manifest(), bytes: data.length, sha256, ...extra }),
  )
}

it('sichert ein Altprofil vor dem Upgrade und spielt es getrennt zurück', async () => {
  oldProfile(file)
  const before = await backupBeforeUpgrade(active, 'Test')
  expect(before).toBe(join(active, 'backups', 'vor-schema-' + schema))
  expect((await verifyProfile(before!)).schema).toBe(0)
  const upgraded = read(file, (h) => ({ runs: h.runs(), team: h.team.list() }))
  expect(await backupBeforeUpgrade(active, 'Test')).toBeUndefined()

  const live = readFileSync(file)
  await restoreProfile(before!, copy)
  expect(
    read(join(copy, 'nexus.sqlite'), (h) => ({ runs: h.runs(), team: h.team.list() })),
  ).toEqual(upgraded)
  read(join(copy, 'nexus.sqlite'), (h) =>
    expect(h.messages('r1').map((m) => m.body)).toEqual(['Frage', 'Antwort ä 🚀']),
  )
  expect(readFileSync(file).equals(live)).toBe(true)
  await expect(restoreProfile(before!, copy)).rejects.toThrow(/EEXIST/)
  expect(existsSync(join(copy, 'nexus.sqlite'))).toBe(true)
})
it('sichert ein geöffnetes Profil ohne Projektdateien', async () => {
  const project = join(root, 'projekt')
  mkdirSync(project)
  writeFileSync(join(project, 'geheim.txt'), 'Nur im Projekt')
  const rule = { scope: 'all', hours: 24, calls: 5, tokens: 0, usd: 0 } as const
  const history = new History(file)
  try {
    history.projects.add(project)
    history.memory.edit({ type: 'save', form: { title: 'Notiz', body: 'Übergabe 🚀' } })
    history.usage.save(rule)
    await saveProfile(file, saved, 'Test')
    history.memory.edit({ type: 'save', form: { title: 'Später', body: 'Übergabe' } })
  } finally {
    history.close()
  }
  expect(readdirSync(saved).sort()).toEqual(['manifest.json', 'nexus.sqlite'])
  expect(manifest()).toMatchObject({ kind: 'nexus-profile', schema, app: 'Test' })
  expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain('projekt')
  expect(readFileSync(join(saved, 'nexus.sqlite')).includes('Nur im Projekt')).toBe(false)
  await restoreProfile(saved, copy)
  read(join(copy, 'nexus.sqlite'), (h) => {
    expect(h.memory.list({ query: 'übergabe' }).map((n) => n.title)).toEqual(['Notiz'])
    expect(h.usage.overview({ scope: 'all', hours: 0 }).rule).toEqual(rule)
    expect(h.projects.list()).toMatchObject([{ writable: false }])
  })
  read(file, (h) => expect(h.memory.list({ query: 'übergabe' })).toHaveLength(2))
})

const db = () => join(saved, 'nexus.sqlite')
const damage: [string, () => void, RegExp][] = [
  ['angehängte Daten', () => appendFileSync(db(), 'x'), /Prüfsumme/],
  ['abgeschnittene Datei', () => truncateSync(db(), 4096), /Prüfsumme/],
  ['fehlende Datenbank', () => rmSync(db()), /unvollständig/],
  ['fehlendes Manifest', () => rmSync(join(saved, 'manifest.json')), /unvollständig/],
  ['defektes Manifest', () => writeFileSync(join(saved, 'manifest.json'), '{'), /manifest/],
  ['unbekanntes Format', () => reseal({ format: 2 }), /manifest/],
  ['falsche Schemaangabe', () => reseal({ schema: 0 }), /Schemaversion/],
  [
    'neuere Version',
    () => {
      change(db(), 'PRAGMA user_version=' + (schema + 1))
      reseal({ schema: schema + 1 })
    },
    /neueren NEXUS-Version/,
  ],
  [
    'beschädigte Seiten mit passender Prüfsumme',
    () => {
      const data = readFileSync(db())
      data.fill(0xff, 8192, 16384)
      writeFileSync(db(), data)
      reseal()
    },
    /Integritätsprüfung|beschädigt/,
  ],
  [
    'fremde Datenbank',
    () => {
      rmSync(db())
      change(db(), 'CREATE TABLE fremd(id)')
      reseal()
    },
    /Keine NEXUS-Datenbank/,
  ],
  [
    'nicht lesbarer Inhalt',
    () => {
      change(db(), "INSERT INTO tasks VALUES('t',1,'{defekt')")
      reseal()
    },
    /nicht öffnen.*JSON/,
  ],
]
it.each(damage)('weist ab: %s', async (_name, apply, message) => {
  oldProfile(file)
  read(file, () => {})
  await saveProfile(file, saved, 'Test')
  const live = readFileSync(file)
  apply()
  await expect(restoreProfile(saved, copy)).rejects.toThrow(message)
  expect(existsSync(copy)).toBe(false)
  expect(readFileSync(file).equals(live)).toBe(true)
  expect(readdirSync(active)).toEqual(['nexus.sqlite'])
})
it('überschreibt keinen vorhandenen Ordner und hinterlässt keine halbe Sicherung', async () => {
  oldProfile(file)
  mkdirSync(saved)
  writeFileSync(join(saved, 'eigene.txt'), 'bleibt')
  await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/EEXIST/)
  expect(readdirSync(saved)).toEqual(['eigene.txt'])
  writeFileSync(file, 'keine Datenbank')
  await expect(saveProfile(file, copy, 'Test')).rejects.toThrow(/beschädigt/)
  expect(existsSync(copy)).toBe(false)
})
it('behält bei fehlgeschlagener Sicherung vor dem Upgrade die vorige', async () => {
  expect(await backupBeforeUpgrade(active, 'Test')).toBeUndefined()
  oldProfile(file)
  const target = (await backupBeforeUpgrade(active, 'Test'))!
  const kept = readFileSync(join(target, 'manifest.json'), 'utf8')
  change(file, 'DROP TABLE messages')
  await expect(backupBeforeUpgrade(active, 'Test')).rejects.toThrow(/Keine NEXUS-Datenbank/)
  expect(readFileSync(join(target, 'manifest.json'), 'utf8')).toBe(kept)
  expect(readdirSync(join(active, 'backups'))).toEqual(['vor-schema-' + schema])
})
