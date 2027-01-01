import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as pause } from 'node:timers/promises'
import { backupBeforeUpgrade, database } from './backup'
import { History } from './history'
import { checkSchema } from './schema'
import { explain, requireNexus, temporary, timeout } from './sqlite'

/** Pauses in milliseconds between the attempts. Three attempts in total. */
export const pauses = [250, 750]

/** Nothing may be written into a foreign or damaged file, not even the tables of NEXUS. */
function check(base: string) {
  const file = join(base, database)
  if (!existsSync(file)) return
  // Opened for writing so that SQLite can finish a rollback after a crash.
  const db = new DatabaseSync(file, { timeout })
  try {
    if (db.prepare('SELECT count(*) n FROM sqlite_schema').get()?.n === 0) {
      const backups = join(base, 'backups')
      // The very first start can leave an empty file. A profile with copies had content before.
      if (existsSync(backups) && readdirSync(backups).length)
        throw Error('Die Datenbank ist leer, im Profil liegt aber eine frühere Sicherung.')
      return
    }
    requireNexus(db)
    checkSchema(db)
    if (db.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok')
      throw Error('Die Datenbank ist beschädigt.')
  } finally {
    db.close()
  }
}
/** Opens the profile. Only a temporary lock is tried again, a few times. Errors change nothing. */
export async function openProfile(base: string, app: string, waits = pauses) {
  for (let attempt = 0; ; attempt++)
    try {
      check(base)
      await backupBeforeUpgrade(base, app)
      return new History(join(base, database))
    } catch (error) {
      if (!temporary(error)) throw explain(error)
      if (attempt === waits.length) {
        const { message } = explain(error)
        throw Error(message + ' Versuche: ' + (attempt + 1) + '.', { cause: error })
      }
      await pause(waits[attempt])
    }
}
/** Text of the native message if the profile stays closed. */
export const failure = (error: unknown, base: string) =>
  explain(error).message +
  '\n\nNEXUS startet nicht. Es wurde nichts gelöscht oder ersetzt. Vor einer Reparatur den Profilordner sichern.\n\n' +
  'Ist das Profil beschädigt, NEXUS mit --user-data-dir und einem leeren Ordner starten und dort unter „Daten“ eine Sicherung zurückspielen.\n\n' +
  base
