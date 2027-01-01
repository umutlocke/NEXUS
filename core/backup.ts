import { DatabaseSync, backup } from 'node:sqlite'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  constants,
  copyFileSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { z } from 'zod'
import { exchangeMaxBytes, exchangeStateFile } from '../shared/exchange'
import { safeExport } from '../shared/secrets'
import { parseSkillText, skillId, skillMaxBytes } from '../shared/skills'
import { skillMaxHistory, skillStateFile } from '../shared/skill-editor'
import { decodeExchangeState } from './exchange-state'
import {
  decodeSkillHistory,
  decodeSkillState,
  skillHistoryMaxBytes,
  skillMaxInventory,
  skillStateMaxBytes,
} from './skill-library'
import { History } from './history'
import { checkSchema, readSchema, schema } from './schema'
import { explain, requireNexus, timeout } from './sqlite'

export const database = 'nexus.sqlite'
const manifestFile = 'manifest.json'
/** Larger than before: the fixed file list can hold many history files. */
const maxManifestBytes = 1024 * 1024
/** Fixed limits. The app itself allows at most 100 skills and 20 history files each. */
const maxSideFiles = 2 + skillMaxInventory + skillMaxInventory * skillMaxHistory
const maxSideBytes = 32 * 1024 * 1024
const historyName = /^[0-9]{14}-[a-f0-9]{12}(?:-[0-9]+)?\.json$/
const skillPath = /^(skills|skill-archive)\/([a-z][a-z0-9-]{0,47})\/SKILL\.md$/
const historyPath =
  /^skill-history\/([a-z][a-z0-9-]{0,47})\/([0-9]{14}-[a-f0-9]{12}(?:-[0-9]+)?\.json)$/

type SideKind = 'exchange' | 'state' | 'skill' | 'archive' | 'history'
type SideSpec = { kind: SideKind; segments: string[]; maxBytes: number; id?: string }

/** Fixed allowlist. A name from the manifest is never used as a path directly. */
function sideSpec(name: string): SideSpec | null {
  if (name === exchangeStateFile)
    return { kind: 'exchange', segments: [exchangeStateFile], maxBytes: exchangeMaxBytes }
  if (name === skillStateFile)
    return { kind: 'state', segments: [skillStateFile], maxBytes: skillStateMaxBytes }
  const skill = name.match(skillPath)
  if (skill && skillId.safeParse(skill[2]).success) {
    const kind: SideKind = skill[1] === 'skills' ? 'skill' : 'archive'
    return { kind, id: skill[2], segments: [skill[1], skill[2], 'SKILL.md'], maxBytes: skillMaxBytes }
  }
  const history = name.match(historyPath)
  if (history && skillId.safeParse(history[1]).success && historyName.test(history[2])) {
    return {
      kind: 'history',
      id: history[1],
      segments: ['skill-history', history[1], history[2]],
      maxBytes: skillHistoryMaxBytes,
    }
  }
  return null
}

const sideFile = z.strictObject({
  name: z.string().min(1).max(160),
  bytes: z.int().positive().max(exchangeMaxBytes),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
})
const common = {
  kind: z.literal('nexus-profile'),
  date: z.iso.datetime(),
  app: z.string().min(1).max(64),
  schema: z.int().min(0),
  bytes: z.int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}
const manifest = z.discriminatedUnion('format', [
  z.strictObject({ format: z.literal(1), ...common }),
  z.strictObject({
    format: z.literal(2),
    ...common,
    files: z
      .array(sideFile)
      .max(maxSideFiles)
      .refine((files) => new Set(files.map((item) => item.name)).size === files.length),
  }),
])
export type Manifest = z.infer<typeof manifest>

const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
type ExchangeCopy = { data: Buffer; bytes: number; sha256: string }
type SideEntry = { name: string; bytes: number; sha256: string; data: Buffer }
type Snapshot = { entries: SideEntry[]; exchange: ExchangeCopy | null }

async function checksum(file: string) {
  const hash = createHash('sha256')
  for await (const part of createReadStream(file)) hash.update(part)
  return hash.digest('hex')
}
/** Returns the stored schema of a sound NEXUS database. */
function inspect(file: string) {
  const db = new DatabaseSync(file, { readOnly: true, timeout })
  try {
    if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
      throw Error('SQLite-Integritätsprüfung fehlgeschlagen.')
    requireNexus(db)
    return checkSchema(db)
  } catch (error) {
    throw explain(error)
  } finally {
    db.close()
  }
}
/** Foreign triggers would change data unnoticed as soon as the restored profile is used. */
function requireKnownTriggers(file: string) {
  const list = (db: DatabaseSync) =>
    db
      .prepare("SELECT type,sql FROM sqlite_schema WHERE type IN ('trigger','view')")
      .all()
      .map((r) => r.type + ' ' + String(r.sql).replace(/\s+/g, ' ').trim())
  const read = (db: DatabaseSync) => {
    try {
      return list(db)
    } catch (error) {
      throw explain(error)
    } finally {
      db.close()
    }
  }
  const own = new History(':memory:')
  const known = new Set(own.inspect(list))
  own.close()
  if (read(new DatabaseSync(file, { readOnly: true, timeout })).some((entry) => !known.has(entry)))
    throw Error('Die Sicherung enthält unbekannte Auslöser oder Sichten.')
}
function regular(file: string) {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile()) throw Error('Sicherung unvollständig.')
  return stat.size
}
/** Creates the folder and removes only this new folder if the work fails. */
async function inNewFolder<T>(destination: string, work: () => Promise<T>) {
  mkdirSync(destination, { mode: 0o700 })
  try {
    return await work()
  } catch (error) {
    rmSync(destination, { recursive: true, force: true, maxRetries: 5 })
    throw error
  }
}
/** Checks format, size and credentials of exchange-state bytes. */
function checkExchange(data: Buffer) {
  decodeExchangeState(data)
  try {
    safeExport(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data))
  } catch {
    throw Error(
      'Austauschbestand enthält vermutlich einen Zugangsschlüssel. Er wird nicht gesichert oder wiederhergestellt.',
    )
  }
}
/** Reads the exchange state next to the profile database. A missing file is allowed. */
function readExchange(dir: string): ExchangeCopy | null {
  const path = join(dir, exchangeStateFile)
  let info
  try {
    info = lstatSync(path, { throwIfNoEntry: false })
  } catch (error) {
    throw Error('Austauschbestand kann nicht gelesen werden. ' + explain(error).message, { cause: error })
  }
  if (!info) return null
  if (info.isSymbolicLink() || !info.isFile() || info.nlink !== 1)
    throw Error('Austauschbestand ist keine reguläre Einzeldatei.')
  if (info.size > exchangeMaxBytes) throw Error('Austauschbestand ist zu groß.')
  let data: Buffer
  try {
    data = readFileSync(path)
  } catch (error) {
    throw Error('Austauschbestand kann nicht gelesen werden. ' + explain(error).message, { cause: error })
  }
  if (data.length !== info.size) throw Error('Austauschbestand ist beschädigt oder nicht lesbar.')
  checkExchange(data)
  return { data, bytes: data.length, sha256: digest(data) }
}
/** Reads a listed exchange copy from a backup folder and checks it against the manifest. */
function readBackupExchange(dir: string, entry: { bytes: number; sha256: string }): Buffer {
  const path = join(dir, exchangeStateFile)
  let info
  try {
    info = lstatSync(path, { throwIfNoEntry: false })
  } catch (error) {
    throw Error('Austauschbestand in der Sicherung kann nicht gelesen werden. ' + explain(error).message, { cause: error })
  }
  if (!info?.isFile() || info.isSymbolicLink() || info.nlink !== 1)
    throw Error('Sicherung unvollständig.')
  if (info.size !== entry.bytes) throw Error('Prüfsumme der Sicherung stimmt nicht.')
  let data: Buffer
  try {
    data = readFileSync(path)
  } catch (error) {
    throw Error('Austauschbestand in der Sicherung kann nicht gelesen werden. ' + explain(error).message, { cause: error })
  }
  if (data.length !== entry.bytes || digest(data) !== entry.sha256)
    throw Error('Prüfsumme der Sicherung stimmt nicht.')
  checkExchange(data)
  return data
}

const secretMessage =
  'Skill-Daten enthalten vermutlich einen Zugangsschlüssel. Sie werden nicht gesichert oder wiederhergestellt.'
const damagedSource = 'Skill-Daten sind beschädigt oder ungültig.'
const damagedBackup = 'Skill-Daten in der Sicherung sind beschädigt oder ungültig.'
const readSourceError = (error: unknown) =>
  Error('Skill-Daten können nicht gelesen werden. ' + explain(error).message, { cause: error })
const readBackupError = (error: unknown) =>
  Error('Skill-Daten in der Sicherung können nicht gelesen werden. ' + explain(error).message, {
    cause: error,
  })
/** Files of the operating system. They appear when a folder is opened and hold no skill data. */
const clutter = (name: string) =>
  /^(\.DS_Store|\._.*|desktop\.ini|thumbs\.db)$/i.test(name)
/** Left behind when NEXUS ends in the middle of writing, see writeAtomic in skill-library.ts. */
const unfinished = (name: string) => /^\.nexus-[a-f0-9-]{36}$/.test(name)
/** Names the affected entry. Without it nobody can repair a profile that blocks the backup. */
function at<T>(place: string, run: () => T): T {
  try {
    return run()
  } catch (error) {
    const shown = place.replace(/[^\p{L}\p{N} ._/-]/gu, '?').slice(0, 120)
    throw Error((error as Error).message + ' Betroffen: ' + shown, { cause: error })
  }
}

/** Shared checks for state, SKILL.md and history bytes before writing a backup or restoring. */
function checkSkillBytes(data: Buffer, spec: SideSpec, backup: boolean) {
  const damaged = backup ? damagedBackup : damagedSource
  if (data.length === 0) throw Error(damaged)
  if (data.length > spec.maxBytes) throw Error('Skill-Daten sind zu groß.')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    throw Error(damaged)
  }
  try {
    safeExport(text)
  } catch {
    throw Error(secretMessage)
  }
  try {
    if (spec.kind === 'state') decodeSkillState(text)
    else if (spec.kind === 'history') decodeSkillHistory(text, spec.id!)
    else if (spec.kind === 'skill' || spec.kind === 'archive') {
      if (parseSkillText(text).meta.id !== spec.id) throw Error()
    } else throw Error()
  } catch {
    throw Error(damaged)
  }
}

function safeSidePath(dir: string, spec: SideSpec) {
  const root = resolve(dir)
  const target = resolve(root, ...spec.segments)
  if (target === root || !target.startsWith(root + sep))
    throw Error('Ungültiges Sicherungsmanifest.')
  return target
}

function sourceDir(path: string): boolean {
  let info
  try {
    info = lstatSync(path, { throwIfNoEntry: false })
  } catch (error) {
    throw readSourceError(error)
  }
  if (!info) return false
  if (info.isSymbolicLink() || !info.isDirectory())
    throw Error('Skill-Daten enthalten eine Verknüpfung oder Sonderdatei.')
  return true
}
function sourceFolder(path: string) {
  let info
  try {
    info = lstatSync(path, { throwIfNoEntry: false })
  } catch (error) {
    throw readSourceError(error)
  }
  if (!info) throw Error('Skill-Daten sind unvollständig.')
  if (info.isSymbolicLink() || !info.isDirectory())
    throw Error('Skill-Daten enthalten eine Verknüpfung oder Sonderdatei.')
}
function sourceNames(path: string) {
  try {
    return readdirSync(path)
      .filter((name) => !clutter(name) && !unfinished(name))
      .sort()
  } catch (error) {
    throw readSourceError(error)
  }
}
function readSourceSide(path: string, spec: SideSpec, optional: boolean): SideEntry | null {
  let info
  try {
    info = lstatSync(path, { throwIfNoEntry: false })
  } catch (error) {
    throw readSourceError(error)
  }
  if (!info) {
    if (optional) return null
    throw Error('Skill-Daten sind unvollständig.')
  }
  if (info.isSymbolicLink() || !info.isFile() || info.nlink !== 1)
    throw Error('Skill-Daten enthalten eine Verknüpfung oder Sonderdatei.')
  if (info.size > spec.maxBytes) throw Error('Skill-Daten sind zu groß.')
  if (info.size === 0) throw Error(damagedSource)
  let data: Buffer
  try {
    data = readFileSync(path)
  } catch (error) {
    throw readSourceError(error)
  }
  if (data.length !== info.size) throw Error(damagedSource)
  checkSkillBytes(data, spec, false)
  return { name: spec.segments.join('/'), bytes: data.length, sha256: digest(data), data }
}

function scanSkillRoot(dir: string, root: 'skills' | 'skill-archive', kind: 'skill' | 'archive') {
  const rootPath = join(dir, root)
  if (!sourceDir(rootPath)) return [] as SideEntry[]
  const names = sourceNames(rootPath)
  if (names.length > skillMaxInventory) throw Error('Skill-Daten sind zu groß.')
  const entries: SideEntry[] = []
  const other = join(dir, root === 'skills' ? 'skill-archive' : 'skills')
  for (const name of names)
    at(root + '/' + name, () => {
      if (!skillId.safeParse(name).success)
        throw Error('Skill-Daten enthalten eine unzulässige Datei.')
      const folder = join(rootPath, name)
      sourceFolder(folder)
      const inner = sourceNames(folder)
      // Archiving moves the file and then removes the folder. A crash in between leaves it empty.
      if (!inner.length && lstatSync(join(other, name, 'SKILL.md'), { throwIfNoEntry: false }))
        return
      if (inner.length !== 1 || inner[0] !== 'SKILL.md')
        throw Error('Skill-Daten enthalten eine unzulässige Datei.')
      const spec = sideSpec(root + '/' + name + '/SKILL.md')
      if (!spec || spec.kind !== kind) throw Error('Skill-Daten enthalten eine unzulässige Datei.')
      const entry = readSourceSide(join(folder, 'SKILL.md'), spec, false)
      if (entry) entries.push(entry)
    })
  return entries
}

function scanHistoryRoot(dir: string) {
  const rootPath = join(dir, 'skill-history')
  if (!sourceDir(rootPath)) return [] as SideEntry[]
  const names = sourceNames(rootPath)
  if (names.length > skillMaxInventory) throw Error('Skill-Daten sind zu groß.')
  const entries: SideEntry[] = []
  for (const id of names)
    at('skill-history/' + id, () => {
      if (!skillId.safeParse(id).success)
        throw Error('Skill-Daten enthalten eine unzulässige Datei.')
      const folder = join(rootPath, id)
      sourceFolder(folder)
      // The folder is created before its first file. Empty means that no version was ever replaced.
      const files = sourceNames(folder)
      // A crash or a locked file can leave more versions than the app keeps. It removes the oldest.
      const extra = files.every((file) => historyName.test(file))
        ? Math.max(0, files.length - skillMaxHistory)
        : 0
      for (const file of files.slice(extra)) {
        if (!historyName.test(file)) throw Error('Skill-Daten enthalten eine unzulässige Datei.')
        const spec = sideSpec('skill-history/' + id + '/' + file)
        if (!spec || spec.kind !== 'history')
          throw Error('Skill-Daten enthalten eine unzulässige Datei.')
        const entry = readSourceSide(join(folder, file), spec, false)
        if (entry) entries.push(entry)
      }
    })
  return entries
}

/** Reads and checks all persistent side files of a profile synchronously. */
function scanProfile(dir: string): Snapshot {
  const exchange = readExchange(dir)
  const entries: SideEntry[] = []
  if (exchange)
    entries.push({ name: exchangeStateFile, bytes: exchange.bytes, sha256: exchange.sha256, data: exchange.data })
  const stateSpec = sideSpec(skillStateFile)!
  const state = readSourceSide(join(dir, skillStateFile), stateSpec, true)
  if (state) entries.push(state)
  const own = scanSkillRoot(dir, 'skills', 'skill')
  const archive = scanSkillRoot(dir, 'skill-archive', 'archive')
  const history = scanHistoryRoot(dir)
  if (!state && (own.length || archive.length || history.length))
    throw Error('Skill-Daten sind unvollständig: skill-state.json fehlt.')
  if (own.length + archive.length > skillMaxInventory) throw Error('Skill-Daten sind zu groß.')
  const ids = new Set<string>()
  for (const entry of [...own, ...archive]) {
    const id = sideSpec(entry.name)!.id!
    if (ids.has(id)) throw Error('Skill-Daten sind ungültig: doppelte Kennung.')
    ids.add(id)
  }
  entries.push(...own, ...archive, ...history)
  const total = entries.reduce((sum, entry) => sum + entry.bytes, 0)
  if (entries.length > maxSideFiles || total > maxSideBytes) throw Error('Skill-Daten sind zu groß.')
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return { entries, exchange }
}
const exchangeKey = (snapshot: Snapshot) =>
  snapshot.exchange ? snapshot.exchange.bytes + ':' + snapshot.exchange.sha256 : ''
const sideKey = (snapshot: Snapshot) =>
  snapshot.entries.map((entry) => entry.name + '\0' + entry.bytes + '\0' + entry.sha256).join('\n')

/** Checks allowed names, per-type sizes, counts and total size of a manifest. */
function validateManifest(data: Manifest) {
  const specs = new Map<string, SideSpec>()
  if (data.format === 1) return specs
  let total = 0
  let own = 0
  let archive = 0
  const ids = new Set<string>()
  const historyIds = new Set<string>()
  const historyCounts = new Map<string, number>()
  for (const entry of data.files) {
    const spec = sideSpec(entry.name)
    if (!spec || entry.bytes > spec.maxBytes) throw Error('Ungültiges Sicherungsmanifest.')
    specs.set(entry.name, spec)
    total += entry.bytes
    if (spec.kind === 'skill' || spec.kind === 'archive') {
      if (ids.has(spec.id!)) throw Error('Ungültiges Sicherungsmanifest.')
      ids.add(spec.id!)
      if (spec.kind === 'skill') own++
      else archive++
    } else if (spec.kind === 'history') {
      const count = (historyCounts.get(spec.id!) ?? 0) + 1
      if (count > skillMaxHistory) throw Error('Ungültiges Sicherungsmanifest.')
      historyCounts.set(spec.id!, count)
      historyIds.add(spec.id!)
    }
  }
  if (own + archive > skillMaxInventory || historyIds.size > skillMaxInventory)
    throw Error('Ungültiges Sicherungsmanifest.')
  if (total > maxSideBytes) throw Error('Ungültiges Sicherungsmanifest.')
  return specs
}

/** Rejects unlisted files in the managed backup namespace before any listed file is read. */
function checkUnlisted(dir: string, listed: Set<string>) {
  for (const top of [exchangeStateFile, skillStateFile]) {
    if (listed.has(top)) continue
    let info
    try {
      info = lstatSync(join(dir, top), { throwIfNoEntry: false })
    } catch (error) {
      throw readBackupError(error)
    }
    if (info) throw Error('Sicherung enthält eine nicht aufgeführte Datei.')
  }
  for (const root of ['skills', 'skill-archive', 'skill-history']) {
    const rootPath = join(dir, root)
    let rootInfo
    try {
      rootInfo = lstatSync(rootPath, { throwIfNoEntry: false })
    } catch (error) {
      throw readBackupError(error)
    }
    if (!rootInfo) continue
    if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory())
      throw Error('Sicherung enthält eine Verknüpfung oder Sonderdatei.')
    let names: string[]
    try {
      names = readdirSync(rootPath)
        .filter((name) => !clutter(name))
        .sort()
    } catch (error) {
      throw readBackupError(error)
    }
    for (const name of names) {
      if (!skillId.safeParse(name).success)
        throw Error('Sicherung enthält eine nicht aufgeführte Datei.')
      const folderPath = join(rootPath, name)
      let folderInfo
      try {
        folderInfo = lstatSync(folderPath, { throwIfNoEntry: false })
      } catch (error) {
        throw readBackupError(error)
      }
      if (!folderInfo) throw Error('Sicherung enthält eine nicht aufgeführte Datei.')
      if (folderInfo.isSymbolicLink() || !folderInfo.isDirectory())
        throw Error('Sicherung enthält eine Verknüpfung oder Sonderdatei.')
      let files: string[]
      try {
        files = readdirSync(folderPath)
          .filter((name) => !clutter(name))
          .sort()
      } catch (error) {
        throw readBackupError(error)
      }
      for (const file of files) {
        const rel = root + '/' + name + '/' + file
        let info
        try {
          info = lstatSync(join(folderPath, file), { throwIfNoEntry: false })
        } catch (error) {
          throw readBackupError(error)
        }
        if (!listed.has(rel)) {
          if (info?.isSymbolicLink())
            throw Error('Sicherung enthält eine Verknüpfung oder Sonderdatei.')
          throw Error('Sicherung enthält eine nicht aufgeführte Datei.')
        }
        if (!info || info.isSymbolicLink() || !info.isFile())
          throw Error('Sicherung unvollständig.')
      }
    }
  }
}

function readBackupSkill(dir: string, spec: SideSpec, entry: { bytes: number; sha256: string }) {
  const path = safeSidePath(dir, spec)
  let info
  try {
    info = lstatSync(path, { throwIfNoEntry: false })
  } catch (error) {
    throw readBackupError(error)
  }
  if (!info || info.isSymbolicLink() || !info.isFile() || info.nlink !== 1)
    throw Error('Sicherung unvollständig.')
  if (info.size !== entry.bytes) throw Error('Prüfsumme der Sicherung stimmt nicht.')
  let data: Buffer
  try {
    data = readFileSync(path)
  } catch (error) {
    throw readBackupError(error)
  }
  if (data.length !== entry.bytes || digest(data) !== entry.sha256)
    throw Error('Prüfsumme der Sicherung stimmt nicht.')
  checkSkillBytes(data, spec, true)
  return data
}

async function checkBackup(dir: string): Promise<{ data: Manifest; sides: SideEntry[] }> {
  if (regular(join(dir, manifestFile)) > maxManifestBytes)
    throw Error('Ungültiges Sicherungsmanifest.')
  let data: Manifest
  try {
    data = manifest.parse(JSON.parse(readFileSync(join(dir, manifestFile), 'utf8')))
  } catch {
    throw Error('Ungültiges Sicherungsmanifest.')
  }
  const specs = validateManifest(data)
  if (data.format === 2) {
    const hasSkillData = [...specs.values()].some(
      (spec) => spec.kind === 'skill' || spec.kind === 'archive' || spec.kind === 'history',
    )
    if (hasSkillData && !specs.has(skillStateFile)) throw Error('Sicherung unvollständig.')
  }
  const file = join(dir, database)
  if (regular(file) !== data.bytes || (await checksum(file)) !== data.sha256)
    throw Error('Prüfsumme der Sicherung stimmt nicht.')
  if (inspect(file) !== data.schema) throw Error('Schemaversion der Sicherung stimmt nicht.')
  requireKnownTriggers(file)
  const sides: SideEntry[] = []
  if (data.format === 2) {
    checkUnlisted(dir, new Set(data.files.map((entry) => entry.name)))
    for (const entry of [...data.files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const spec = specs.get(entry.name)!
      if (spec.kind === 'exchange') {
        const exchange = readBackupExchange(dir, entry)
        sides.push({ name: entry.name, bytes: entry.bytes, sha256: entry.sha256, data: exchange })
      } else {
        const bytes = readBackupSkill(dir, spec, entry)
        sides.push({ name: entry.name, bytes: entry.bytes, sha256: entry.sha256, data: bytes })
      }
    }
  }
  return { data, sides }
}

async function writeSideFiles(destination: string, entries: SideEntry[]) {
  const files: { name: string; bytes: number; sha256: string }[] = []
  for (const entry of entries) {
    const spec = sideSpec(entry.name)
    if (!spec) throw Error('Ungültiges Sicherungsmanifest.')
    const target = safeSidePath(destination, spec)
    try {
      if (spec.segments.length > 1) mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
      writeFileSync(target, entry.data, { mode: 0o600, flag: 'wx', flush: true })
    } catch (error) {
      throw explain(error)
    }
    if ((await checksum(target)) !== entry.sha256)
      throw Error(
        spec.kind === 'exchange'
          ? 'Fehler beim Kopieren des Austauschbestands.'
          : 'Fehler beim Kopieren der Skill-Daten.',
      )
    files.push({ name: entry.name, bytes: entry.bytes, sha256: entry.sha256 })
  }
  return files
}

/** Copies app data only. Project files stay where they are, the database holds their paths. */
export function saveProfile(file: string, destination: string, app: string) {
  const profile = dirname(file)
  return inNewFolder(destination, async () => {
    // Side files belong to the database. Compare the complete snapshot before and after the copy.
    const before = scanProfile(profile)
    const target = join(destination, database)
    const db = new DatabaseSync(file, { readOnly: true, timeout })
    try {
      await backup(db, target)
    } catch (error) {
      throw explain(error)
    } finally {
      db.close()
    }
    chmodSync(target, 0o600)
    const after = scanProfile(profile)
    if (exchangeKey(before) !== exchangeKey(after))
      throw Error('Austauschbestand hat sich während der Sicherung geändert. Sicherung erneut starten.')
    if (sideKey(before) !== sideKey(after))
      throw Error('Skill-Daten haben sich während der Sicherung geändert. Sicherung erneut starten.')
    const files = await writeSideFiles(destination, before.entries)
    const data = manifest.parse({
      format: 2,
      kind: 'nexus-profile',
      date: new Date().toISOString(),
      app,
      schema: inspect(target),
      bytes: regular(target),
      sha256: await checksum(target),
      files,
    })
    validateManifest(data)
    // Written last. An interrupted backup has no manifest and is rejected.
    try {
      writeFileSync(join(destination, manifestFile), JSON.stringify(data, null, 2), {
        mode: 0o600,
        flag: 'wx',
        flush: true,
      })
    } catch (error) {
      throw explain(error)
    }
    return data
  })
}
export async function verifyProfile(dir: string): Promise<Manifest> {
  return (await checkBackup(dir)).data
}
/** Restores into a new folder and upgrades that copy. The active profile is never a target. */
export async function restoreProfile(dir: string, destination: string) {
  const { data, sides } = await checkBackup(dir)
  return inNewFolder(destination, async () => {
    const target = join(destination, database)
    copyFileSync(join(dir, database), target, constants.COPYFILE_EXCL)
    chmodSync(target, 0o600)
    if ((await checksum(target)) !== data.sha256) throw Error('Fehler beim Kopieren.')
    try {
      new History(target).close()
    } catch (error) {
      throw Error('Die Sicherung lässt sich nicht öffnen. ' + explain(error).message)
    }
    for (const side of sides) {
      const spec = sideSpec(side.name)
      if (!spec) throw Error('Ungültiges Sicherungsmanifest.')
      const sideTarget = safeSidePath(destination, spec)
      try {
        if (spec.segments.length > 1) mkdirSync(dirname(sideTarget), { recursive: true, mode: 0o700 })
        writeFileSync(sideTarget, side.data, { mode: 0o600, flag: 'wx', flush: true })
      } catch (error) {
        throw explain(error)
      }
      if ((await checksum(sideTarget)) !== side.sha256)
        throw Error(
          spec.kind === 'exchange'
            ? 'Fehler beim Kopieren des Austauschbestands.'
            : 'Fehler beim Kopieren der Skill-Daten.',
        )
    }
    return data
  })
}
/** Before an upgrade, keep the previous state next to the profile. One copy per schema. */
export async function backupBeforeUpgrade(base: string, app: string) {
  const file = join(base, database)
  if (!existsSync(file)) return
  // Opened for writing so that SQLite can finish a rollback after a crash.
  const db = new DatabaseSync(file, { timeout })
  try {
    const empty = db.prepare('SELECT count(*) n FROM sqlite_schema').get()?.n === 0
    if (empty || readSchema(db) >= schema) return
  } finally {
    db.close()
  }
  const target = join(base, 'backups', 'vor-schema-' + schema)
  mkdirSync(join(base, 'backups'), { recursive: true, mode: 0o700 })
  rmSync(target + '.neu', { recursive: true, force: true })
  await saveProfile(file, target + '.neu', app)
  // Moving fails as a whole if a program still has the older copy open. Deleting would stop halfway.
  rmSync(target + '.alt', { recursive: true, force: true })
  if (existsSync(target)) renameSync(target, target + '.alt')
  renameSync(target + '.neu', target)
  rmSync(target + '.alt', { recursive: true, force: true })
  return target
}
