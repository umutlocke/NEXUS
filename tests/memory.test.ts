import { it, expect, afterEach } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { fields } from '../shared/memory'
let db: History
afterEach(() => db.close())
function create(extra = {}) {
  return db.memory.edit({
    type: 'save',
    form: { title: 'Planung', body: 'Überblick über Bereiche', ...extra },
  })!
}
it('erhält Versionen beim Neustart, schützt vor Überschreiben und löscht den Verlauf', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'nexus-memory-')), 'db')
  db = new History(path)
  const n = create({ tags: ['test'], source: 'Bericht' })
  const base = { id: n.id, version: 1 }
  const op = { type: 'save', base, form: { ...fields(n), body: 'Neu' } }
  db.memory.edit(op)
  db.close()
  db = new History(path)
  expect(db.memory.read(n.id, 1)).toEqual(n)
  expect(db.memory.read(n.id).body).toBe('Neu')
  expect(() => db.memory.edit(op)).toThrow(/Veraltete/)
  db.memory.edit({ type: 'delete', base: { ...base, version: 2 } })
  expect(() => db.memory.read(n.id, 1)).toThrow()
  expect(db.memory.list({ query: 'Bericht' })).toHaveLength(0)
})
it('sucht Präfixe und Umlaute in den aktuellen Volltexten, auch im Archiv', () => {
  db = new History(':memory:')
  create({ tags: ['Archiv'], archived: true })
  create({ tags: ['Reise'], summary: 'Test', source: 'Fakten' })
  expect(db.memory.list({ query: 'uberb Reise Test Fak' })).toHaveLength(1)
  expect(db.memory.list({ query: '" OR *' })).toHaveLength(0)
  expect(db.memory.list({ archived: true, query: 'Archiv' })).toHaveLength(1)
  expect(db.memory.list()[0]).not.toHaveProperty('body')
})
it('verweigert ungültige Zuordnungen und Rechte', () => {
  db = new History(':memory:')
  for (const f of [
    { grants: [randomUUID()] },
    { scope: 'Agent' },
    { owner: randomUUID() },
    { links: [randomUUID()] },
  ])
    expect(() => create(f)).toThrow()
  expect(db.memory.list()).toHaveLength(0)
})
