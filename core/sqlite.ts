import type { DatabaseSync } from 'node:sqlite'

/** How long one access waits for another connection. Same value as in core/history.ts. */
export const timeout = 1000

type Coded = { code?: unknown; errcode?: unknown; cause?: unknown }
/** The primary result code of SQLite, also from an error that was already explained. */
function result(error: unknown): number {
  const { code, errcode, cause } = (error ?? {}) as Coded
  if (code === 'ERR_SQLITE_ERROR') return Number(errcode) & 0xff
  return cause ? result(cause) : 0
}
const busy = (error: unknown) => [5, 6].includes(result(error))
/** Another program holds the database or a file of the profile. Usually over after a moment. */
export function temporary(error: unknown): boolean {
  const { code, cause } = (error ?? {}) as Coded
  // An error that was already explained keeps the original one as its cause.
  return (
    busy(error) ||
    ['EBUSY', 'EPERM', 'EACCES'].includes(String(code)) ||
    (!!cause && temporary(cause))
  )
}

const sqlite: Record<number, string> = {
  3: 'Die Datenbank ist schreibgeschützt. Schreibrechte prüfen.',
  5: 'Ein anderes Programm sperrt die Datenbank gerade. Andere Programme mit Zugriff darauf schließen und erneut versuchen.',
  8: 'Die Datenbank ist schreibgeschützt. Schreibrechte prüfen.',
  10: 'Der Datenträger meldet einen Lese- oder Schreibfehler.',
  11: 'Die Datenbank ist beschädigt oder nicht lesbar.',
  13: 'Der Speicherplatz reicht nicht aus. Platz schaffen und erneut versuchen.',
  14: 'Die Datenbank lässt sich nicht öffnen. Zugriffsrechte und Laufwerk prüfen.',
  26: 'Die Datei ist keine Datenbank oder beschädigt.',
}
sqlite[6] = sqlite[5]
const files: Record<string, string> = {
  ENOSPC: sqlite[13],
  EROFS: 'Der Profilordner ist schreibgeschützt. Schreibrechte prüfen.',
  EACCES:
    'Kein Zugriff auf den Profilordner. Schreibrechte prüfen und andere Programme mit Zugriff darauf schließen.',
}
files.EPERM = files.EBUSY = files.EACCES
/** German text for errors of SQLite and the file system. Texts of NEXUS stay as they are. */
export function explain(error: unknown): Error {
  const { code } = (error ?? {}) as Coded
  // Errors of NEXUS carry no code. Everything else comes from a library.
  if (error instanceof Error && error.name === 'Error' && !code) return error
  const text = code === 'ERR_SQLITE_ERROR' ? sqlite[result(error)] : files[String(code)]
  const detail = error instanceof Error ? error.message : String(error)
  return Error(
    text ??
      'Das Profil enthält Daten, die NEXUS nicht lesen kann. Technische Angabe: ' +
        detail.slice(0, 200),
    { cause: error },
  )
}

/** Names alone are not enough, other programs also have tables called runs or messages. */
export function requireNexus(db: DatabaseSync) {
  const columns = (table: string) =>
    db
      .prepare('SELECT name FROM pragma_table_info(?)')
      .all(table)
      .map((r) => r.name)
  const has = (table: string, ...names: string[]) => {
    const found = columns(table)
    return names.every((name) => found.includes(name))
  }
  if (
    !has('runs', 'id', 'created', 'title', 'author', 'mode', 'state') ||
    !has('messages', 'run_id', 'sender', 'body', 'created')
  )
    throw Error('Keine NEXUS-Datenbank.')
}
