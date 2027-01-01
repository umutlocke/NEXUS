import type { DatabaseSync } from 'node:sqlite'

/** Increase with every change to stored tables or data. Profiles before M03 carry 0. */
export const schema = 10

export function readSchema(db: DatabaseSync) {
  return Number(db.prepare('PRAGMA user_version').get()?.user_version)
}
export function checkSchema(db: DatabaseSync) {
  const found = readSchema(db)
  if (found > schema)
    throw Error(
      'Das Profil stammt aus einer neueren NEXUS-Version (Schema ' +
        found +
        '). NEXUS aktualisieren.',
    )
  return found
}
