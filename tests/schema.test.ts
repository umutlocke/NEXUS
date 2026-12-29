import { afterEach, beforeEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { readSchema, schema } from '../core/schema'
import { oldProfile } from './fixtures/old-profile'

let root: string, path: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-schema-'))
  path = join(root, 'nexus.sqlite')
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
function raw<T>(fn: (db: DatabaseSync) => T) {
  const db = new DatabaseSync(path)
  try {
    return fn(db)
  } finally {
    db.close()
  }
}

it('aktualisiert ein Altprofil vollständig und wiederholbar', () => {
  oldProfile(path)
  expect(raw(readSchema)).toBe(0)
  for (let i = 0; i < 2; i++) {
    const history = new History(path)
    expect(history.messages('r1').map((m) => m.body)).toEqual(['Frage', 'Antwort ä 🚀'])
    expect(history.runs().map((r) => r.state)).toEqual(['stopped', 'done'])
    expect(history.usage.totals().calls).toBe(0)
    expect(history.team.list().agents[0]).toMatchObject({ name: 'Atlas', state: 'active' })
    history.close()
    expect(raw(readSchema)).toBe(schema)
  }
})
it('lässt das Altprofil bei einem späten Fehler unverändert', () => {
  oldProfile(path)
  // Tasks are set up after runs, roster and notes. A damaged entry fails there.
  raw((db) =>
    db.exec(`CREATE TABLE tasks(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL);
      INSERT INTO tasks VALUES('t',1,'{defekt')`),
  )
  const before = readFileSync(path)
  expect(() => new History(path)).toThrow(/JSON/)
  expect(readFileSync(path).equals(before)).toBe(true)
  raw((db) => db.exec("UPDATE tasks SET data='{}'"))
  new History(path).close()
  expect(raw(readSchema)).toBe(schema)
})
it('öffnet kein Profil aus einer neueren Version', () => {
  new History(path).close()
  raw((db) => db.exec('PRAGMA user_version=' + (schema + 1)))
  const before = readFileSync(path)
  expect(() => new History(path)).toThrow(/neueren NEXUS-Version/)
  expect(readFileSync(path).equals(before)).toBe(true)
})
