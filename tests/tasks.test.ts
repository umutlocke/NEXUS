import { it, expect, afterEach } from 'vitest'
import { randomUUID } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { History } from '../core/history'
let db: History
afterEach(() => db.close())
it('behält Karten und schützt vor überschriebenen Änderungen', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'board-')), 'db')
  db = new History(path)
  const t = db.tasks.save({ form: { title: 'Karte' } })
  db.close()
  db = new History(path)
  expect(db.tasks.list()).toEqual([t])
  const change = { id: t.id, version: t.version, form: { title: 'Test' } }
  expect(db.tasks.save(change).events).toHaveLength(2)
  expect(() => db.tasks.save(change)).toThrow(/geändert/)
})
it('verlangt eine bestätigte Abnahme und gültige Verweise', () => {
  db = new History(':memory:')
  const form = { title: 'Plan', state: 'Abgeschlossen', criteria: 'geprüft', result: 'ja' }
  expect(() => db.tasks.save({ form })).toThrow(/bestätigen/)
  expect(db.tasks.save({ form: { ...form, accepted: true } }).progress).toBe(100)
  for (const key of ['owner', 'room', 'events'])
    expect(() => db.tasks.save({ form: { title: 'Test', [key]: randomUUID() } })).toThrow()
})
