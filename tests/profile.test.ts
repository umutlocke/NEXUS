import { afterEach, beforeEach, expect, it } from 'vitest'
import { once } from 'node:events'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Worker } from 'node:worker_threads'
import { backupBeforeUpgrade, saveProfile, verifyProfile } from '../core/backup'
import { History } from '../core/history'
import { failure, openProfile, pauses } from '../core/profile'
import { readSchema, schema } from '../core/schema'
import { explain, requireNexus } from '../core/sqlite'
import { oldProfile } from './fixtures/old-profile'

let root: string, file: string
const locks: (() => Promise<unknown>)[] = []
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-start-'))
  file = join(root, 'nexus.sqlite')
})
afterEach(async () => {
  await Promise.all(locks.splice(0).map((end) => end()))
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})
function change(path: string, sql: string) {
  const db = new DatabaseSync(path)
  db.exec(sql)
  db.close()
}
/**
 * Waiting for a lock blocks this thread, so a second one has to hold and release it.
 * Without `ms` the lock stays until the returned function is called.
 */
async function lock(path: string, ms?: number, mode = 'EXCLUSIVE') {
  const flag = new Int32Array(new SharedArrayBuffer(4))
  const worker = new Worker(
    `const { parentPort, workerData } = require('node:worker_threads')
     const db = new (require('node:sqlite').DatabaseSync)(workerData.path)
     db.exec('BEGIN ' + workerData.mode)
     parentPort.postMessage('gesperrt')
     Atomics.wait(workerData.flag, 0, 0, workerData.ms)
     db.close()`,
    { eval: true, workerData: { path, ms, mode, flag } },
  )
  const ended = once(worker, 'exit')
  const release = async () => {
    Atomics.store(flag, 0, 1)
    Atomics.notify(flag, 0)
    await ended
  }
  locks.push(ms === undefined ? release : () => ended)
  await once(worker, 'message')
  return release
}
async function opens(waits?: number[]) {
  const history = await openProfile(root, 'Test', waits)
  const runs = history.runs().map((r) => r.title)
  history.close()
  return runs
}
const version = () => {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return readSchema(db)
  } finally {
    db.close()
  }
}
const old = ['Unterbrochen', 'Alter Auftrag']

it.each(['EXCLUSIVE', 'IMMEDIATE'])('wartet eine kurze Sperre ab: %s', async (mode) => {
  oldProfile(file)
  await lock(file, 400, mode)
  expect(await opens([])).toEqual(old)
  expect(version()).toBe(schema)
  expect(readdirSync(join(root, 'backups'))).toEqual(['vor-schema-' + schema])
})
it('versucht es nach einer längeren Sperre erneut', async () => {
  oldProfile(file)
  const release = await lock(file)
  // The first attempt ends before the pause, and only then the lock is released.
  const started = opens([700])
  await new Promise((done) => setTimeout(done, 100))
  await release()
  expect(await started).toEqual(old)
  expect(version()).toBe(schema)
})
it('bricht bei einer bleibenden Sperre ab und lässt das Profil unverändert', async () => {
  oldProfile(file)
  const before = readFileSync(file)
  const release = await lock(file)
  const error = await openProfile(root, 'Test', [0]).catch((e) => e)
  expect(error.message).toMatch(/sperrt die Datenbank.*Versuche: 2\.$/)
  await release()
  expect(readFileSync(file).equals(before)).toBe(true)
  expect(readdirSync(root)).toEqual(['nexus.sqlite'])
  expect(await opens()).toEqual(old)
})
it('versucht es höchstens dreimal und nur bei Sperren', async () => {
  expect(pauses).toHaveLength(2)
  writeFileSync(file, 'keine Datenbank'.repeat(100))
  const began = performance.now()
  await expect(openProfile(root, 'Test', [3000, 3000])).rejects.toThrow('keine Datenbank')
  expect(performance.now() - began).toBeLessThan(3000)
})
// Only Windows refuses to move or delete a file that another program has open.
it.skipIf(process.platform !== 'win32')(
  'behält die bisherige Sicherung, solange ein Programm sie geöffnet hat',
  async () => {
    oldProfile(file)
    const kept = (await backupBeforeUpgrade(root, 'Erste'))!
    const files = ['manifest.json', 'nexus.sqlite']
    const before = files.map((name) => readFileSync(join(kept, name)))
    const reader = new DatabaseSync(join(kept, 'nexus.sqlite'), { readOnly: true })
    try {
      await expect(openProfile(root, 'Zweite', [0])).rejects.toThrow(/Kein Zugriff.*Versuche: 2/)
    } finally {
      reader.close()
    }
    expect(readdirSync(kept).sort()).toEqual(files)
    files.forEach((name, i) => expect(readFileSync(join(kept, name)).equals(before[i])).toBe(true))
    expect(version()).toBe(0)
    expect(await opens()).toEqual(old)
    expect((await verifyProfile(kept)).app).toBe('Test')
    expect(readdirSync(join(root, 'backups'))).toEqual(['vor-schema-' + schema])
  },
)

/** The state after a crash between moving the older copy away and putting the new one in place. */
async function onlyOld() {
  oldProfile(file)
  const kept = (await backupBeforeUpgrade(root, 'Erste'))!
  renameSync(kept, kept + '.alt')
  return kept
}
it('behält eine beiseitegelegte Sicherung, bis die neue geprüft ist', async () => {
  const kept = await onlyOld()
  const names = readdirSync(kept + '.alt')
  const before = names.map((name) => readFileSync(join(kept + '.alt', name)))
  const good = readFileSync(file)
  // The profile breaks, so no new copy can be made. The older one is the last good state.
  const broken = Buffer.from(good)
  broken.fill(0xff, 4096)
  writeFileSync(file, broken)
  await expect(backupBeforeUpgrade(root, 'Zweite')).rejects.toThrow()
  await expect(openProfile(root, 'Zweite')).rejects.toThrow()
  expect(readdirSync(kept + '.alt')).toEqual(names)
  names.forEach((name, i) =>
    expect(readFileSync(join(kept + '.alt', name)).equals(before[i])).toBe(true),
  )
  expect((await verifyProfile(kept + '.alt')).app).toBe('Erste')

  writeFileSync(file, good)
  expect(await opens()).toEqual(old)
  expect((await verifyProfile(kept)).app).toBe('Test')
  expect(readdirSync(join(root, 'backups'))).toEqual(['vor-schema-' + schema])
})
it('nennt bei dauerhaft fehlendem Zugriff die Rechte und keine Sperre', async () => {
  for (const code of ['EPERM', 'EACCES']) {
    const error = explain(Object.assign(Error(code + ': operation not permitted'), { code }))
    expect(error.message).toMatch(/Schreibrechte prüfen/)
    expect(error.message).not.toMatch(/sperrt/)
  }
})
it('verlangt nur den Mindestbestand und erlaubt weitere Tabellen und Spalten', async () => {
  const more = 'CREATE TABLE neu(id); ALTER TABLE runs ADD COLUMN zusatz; '
  oldProfile(file)
  change(file, 'CREATE TABLE neu(id)')
  expect(await opens()).toEqual(old)
  rmSync(file)
  rmSync(join(root, 'backups'), { recursive: true })
  new History(file).close()
  change(file, more)
  expect(await opens()).toEqual([])
  // A later version has to be recognised as such, not as a foreign file.
  change(file, 'PRAGMA user_version=' + (schema + 1))
  await expect(opens()).rejects.toThrow(/neueren NEXUS-Version/)
})
it('erkennt jedes Profil, das diese Version selbst anlegt', () => {
  // Fails as soon as a new schema drops or renames a column the check relies on.
  const history = new History(':memory:')
  try {
    history.inspect(requireNexus)
  } finally {
    history.close()
  }
})

const current = () => {
  new History(file).close()
  change(
    file,
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<300)
     INSERT INTO runs SELECT 'x'||i,i,'T','codex','direct','done','' FROM n;
     INSERT INTO messages SELECT id,'user',hex(zeroblob(1000)),1 FROM runs;`,
  )
}
const foreign = 'CREATE TABLE kunden(id); INSERT INTO kunden VALUES(1);'
const refused: [string, () => void, RegExp][] = [
  ['fremde Datenbank', () => change(file, foreign), /Keine NEXUS-Datenbank/],
  [
    'fremde Datenbank mit derselben Schemanummer',
    () => change(file, foreign + 'PRAGMA user_version=' + schema),
    /Keine NEXUS-Datenbank/,
  ],
  [
    'fremde Datenbank mit gleichen Tabellennamen',
    () =>
      change(
        file,
        'CREATE TABLE runs(nr); CREATE TABLE messages(text); PRAGMA user_version=' + schema,
      ),
    /Keine NEXUS-Datenbank/,
  ],
  ['Textdatei', () => writeFileSync(file, 'kein SQLite'.repeat(500)), /keine Datenbank/],
  ['Datei aus Nullbytes', () => writeFileSync(file, Buffer.alloc(8192)), /keine Datenbank/],
  [
    'beschädigte Seiten im aktuellen Schema',
    () => {
      current()
      const data = readFileSync(file)
      data.fill(0xff, data.length - 200000, data.length - 100000)
      writeFileSync(file, data)
    },
    /beschädigt/,
  ],
  [
    'abgeschnittene Datei',
    () => {
      current()
      truncateSync(file, 200000)
    },
    /beschädigt/,
  ],
  [
    'geleerte Datei neben einer Sicherung',
    () => {
      mkdirSync(join(root, 'backups', 'vor-schema-' + schema), { recursive: true })
      writeFileSync(file, '')
    },
    /leer.*frühere Sicherung/,
  ],
  [
    'nicht lesbarer Eintrag',
    () => {
      new History(file).close()
      change(file, "INSERT INTO tasks VALUES('t',1,'{defekt')")
    },
    /Daten, die NEXUS nicht lesen kann/,
  ],
  [
    'neuere Version',
    () => {
      new History(file).close()
      change(file, 'PRAGMA user_version=' + (schema + 1))
    },
    /neueren NEXUS-Version/,
  ],
]
it.each(refused)('öffnet und verändert nicht: %s', async (_name, prepare, message) => {
  prepare()
  const before = readFileSync(file)
  const entries = readdirSync(root)
  const error = await openProfile(root, 'Test').catch((e) => e)
  expect(error).toBeInstanceOf(Error)
  expect(error.message).toMatch(message)
  expect(readFileSync(file).equals(before)).toBe(true)
  expect(readdirSync(root)).toEqual(entries)
  const text = failure(error, root)
  expect(text).toContain(root)
  expect(text).toContain('nichts gelöscht oder ersetzt')
  expect(text).not.toMatch(/SQL|not a database|malformed disk|image|locked/)
})
it('legt beim ersten Start ein Profil an, auch neben einer leeren Datei', async () => {
  expect(await opens()).toEqual([])
  rmSync(file)
  writeFileSync(file, '')
  expect(await opens()).toEqual([])
  expect(version()).toBe(schema)
})

it('hält eine gesperrte Sicherung nicht für beschädigt', async () => {
  new History(file).close()
  const saved = join(root, 'sicherung')
  await saveProfile(file, saved, 'Test')
  const copy = join(saved, 'nexus.sqlite')
  await lock(copy, 400)
  expect((await verifyProfile(saved)).schema).toBe(schema)
  const release = await lock(copy)
  await expect(verifyProfile(saved)).rejects.toThrow(/sperrt die Datenbank/)
  await release()
  expect((await verifyProfile(saved)).schema).toBe(schema)
})
it('sichert ein kurz gesperrtes Profil', async () => {
  new History(file).close()
  await lock(file, 400)
  await saveProfile(file, join(root, 'sicherung'), 'Test')
  expect(existsSync(join(root, 'sicherung', 'manifest.json'))).toBe(true)
})
it('erklärt Fehler auf Deutsch und behält eigene Texte', () => {
  const sqlite = (errcode: number, message: string) =>
    Object.assign(Error(message), { code: 'ERR_SQLITE_ERROR', errcode })
  // Extended codes keep the primary code in the lower byte.
  expect(explain(sqlite(261, 'database is locked')).message).toMatch(/sperrt/)
  expect(explain(sqlite(13, 'database or disk is full')).message).toMatch(/Speicherplatz/)
  expect(explain(sqlite(1032, 'attempt to write')).message).toMatch(/schreibgeschützt/)
  expect(explain(Object.assign(Error('x'), { code: 'ENOSPC' })).message).toMatch(/Speicherplatz/)
  expect(explain(Object.assign(Error('x'), { code: 'EPERM' })).message).toMatch(/Kein Zugriff/)
  const own = Error('Eigener Text.')
  expect(explain(own)).toBe(own)
})
