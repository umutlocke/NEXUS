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
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { exchangeMaxBytes, exchangeStateFile } from '../shared/exchange'
import { safeExport } from '../shared/secrets'
import { decodeExchangeState } from './exchange-state'
import { History } from './history'
import { checkSchema, readSchema, schema } from './schema'
import { explain, requireNexus, timeout } from './sqlite'

export const database = 'nexus.sqlite'
const manifestFile = 'manifest.json'
/** Fixed list. A name from the manifest never becomes a path. */
const sideFile = z.strictObject({
  name: z.literal(exchangeStateFile),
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
      .max(1)
      .refine((files) => new Set(files.map((item) => item.name)).size === files.length),
  }),
])
export type Manifest = z.infer<typeof manifest>

const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
type ExchangeCopy = { data: Buffer; bytes: number; sha256: string }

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
function readBackupExchange(
  dir: string,
  entry: { name: typeof exchangeStateFile; bytes: number; sha256: string },
): Buffer {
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
async function checkBackup(dir: string): Promise<{ data: Manifest; exchange: Buffer | null }> {
  if (regular(join(dir, manifestFile)) > 16384) throw Error('Ungültiges Sicherungsmanifest.')
  let data: Manifest
  try {
    data = manifest.parse(JSON.parse(readFileSync(join(dir, manifestFile), 'utf8')))
  } catch {
    throw Error('Ungültiges Sicherungsmanifest.')
  }
  const file = join(dir, database)
  if (regular(file) !== data.bytes || (await checksum(file)) !== data.sha256)
    throw Error('Prüfsumme der Sicherung stimmt nicht.')
  if (inspect(file) !== data.schema) throw Error('Schemaversion der Sicherung stimmt nicht.')
  requireKnownTriggers(file)
  let exchange: Buffer | null = null
  if (data.format === 2) {
    const entry = data.files.find((item) => item.name === exchangeStateFile)
    if (entry) exchange = readBackupExchange(dir, entry)
    else if (lstatSync(join(dir, exchangeStateFile), { throwIfNoEntry: false }))
      throw Error('Sicherung enthält eine nicht aufgeführte Datei.')
  }
  return { data, exchange }
}

/** Copies app data only. Project files stay where they are, the database holds their paths. */
export function saveProfile(file: string, destination: string, app: string) {
  const profile = dirname(file)
  return inNewFolder(destination, async () => {
    // The state belongs to the database. Compare it before and after the copy.
    const before = readExchange(profile)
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
    const after = readExchange(profile)
    if ((before === null) !== (after === null) || before?.sha256 !== after?.sha256)
      throw Error('Austauschbestand hat sich während der Sicherung geändert. Sicherung erneut starten.')
    const files: { name: typeof exchangeStateFile; bytes: number; sha256: string }[] = []
    if (before) {
      const side = join(destination, exchangeStateFile)
      writeFileSync(side, before.data, { mode: 0o600, flag: 'wx', flush: true })
      if ((await checksum(side)) !== before.sha256)
        throw Error('Fehler beim Kopieren des Austauschbestands.')
      files.push({ name: exchangeStateFile, bytes: before.bytes, sha256: before.sha256 })
    }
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
    // Written last. An interrupted backup has no manifest and is rejected.
    writeFileSync(join(destination, manifestFile), JSON.stringify(data, null, 2), {
      mode: 0o600,
      flag: 'wx',
      flush: true,
    })
    return data
  })
}
export async function verifyProfile(dir: string): Promise<Manifest> {
  return (await checkBackup(dir)).data
}
/** Restores into a new folder and upgrades that copy. The active profile is never a target. */
export async function restoreProfile(dir: string, destination: string) {
  const { data, exchange } = await checkBackup(dir)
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
    if (exchange) {
      const side = join(destination, exchangeStateFile)
      writeFileSync(side, exchange, { mode: 0o600, flag: 'wx', flush: true })
      if ((await checksum(side)) !== digest(exchange))
        throw Error('Fehler beim Kopieren des Austauschbestands.')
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
