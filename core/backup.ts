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
import { join } from 'node:path'
import { z } from 'zod'
import { History } from './history'
import { checkSchema, readSchema, schema } from './schema'

export const database = 'nexus.sqlite'
const manifestFile = 'manifest.json'
const manifest = z.strictObject({
  format: z.literal(1),
  kind: z.literal('nexus-profile'),
  date: z.iso.datetime(),
  app: z.string().min(1).max(64),
  schema: z.int().min(0),
  bytes: z.int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
})
export type Manifest = z.infer<typeof manifest>

async function checksum(file: string) {
  const hash = createHash('sha256')
  for await (const part of createReadStream(file)) hash.update(part)
  return hash.digest('hex')
}
const readable = (error: unknown) =>
  (error as { code?: string }).code === 'ERR_SQLITE_ERROR'
    ? Error('Die Datenbank ist beschädigt oder nicht lesbar.', { cause: error })
    : error
/** Returns the stored schema of a sound NEXUS database. */
function inspect(file: string) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
      throw Error('SQLite-Integritätsprüfung fehlgeschlagen.')
    const tables = db
      .prepare(
        "SELECT count(*) n FROM sqlite_schema WHERE type='table' AND name IN ('runs','messages')",
      )
      .get()
    if (tables?.n !== 2) throw Error('Keine NEXUS-Datenbank.')
    return checkSchema(db)
  } catch (error) {
    throw readable(error)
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
    } finally {
      db.close()
    }
  }
  const own = new History(':memory:')
  const known = new Set(own.inspect(list))
  own.close()
  if (read(new DatabaseSync(file, { readOnly: true })).some((entry) => !known.has(entry)))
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

/** Copies app data only. Project files stay where they are, the database holds their paths. */
export function saveProfile(file: string, destination: string, app: string) {
  return inNewFolder(destination, async () => {
    const target = join(destination, database)
    const db = new DatabaseSync(file, { readOnly: true })
    try {
      await backup(db, target)
    } catch (error) {
      throw readable(error)
    } finally {
      db.close()
    }
    chmodSync(target, 0o600)
    const data = manifest.parse({
      format: 1,
      kind: 'nexus-profile',
      date: new Date().toISOString(),
      app,
      schema: inspect(target),
      bytes: regular(target),
      sha256: await checksum(target),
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
  return data
}
/** Restores into a new folder and upgrades that copy. The active profile is never a target. */
export async function restoreProfile(dir: string, destination: string) {
  const data = await verifyProfile(dir)
  return inNewFolder(destination, async () => {
    const target = join(destination, database)
    copyFileSync(join(dir, database), target, constants.COPYFILE_EXCL)
    chmodSync(target, 0o600)
    if ((await checksum(target)) !== data.sha256) throw Error('Fehler beim Kopieren.')
    try {
      new History(target).close()
    } catch (error) {
      throw Error('Die Sicherung lässt sich nicht öffnen. ' + (error as Error).message)
    }
    return data
  })
}
/** Before an upgrade, keep the previous state next to the profile. One copy per schema. */
export async function backupBeforeUpgrade(base: string, app: string) {
  const file = join(base, database)
  if (!existsSync(file)) return
  // Opened for writing so that SQLite can finish a rollback after a crash.
  const db = new DatabaseSync(file)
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
  rmSync(target, { recursive: true, force: true })
  renameSync(target + '.neu', target)
  return target
}
