import { it, expect, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { search } from '../core/results'
import { lookupResults, assignment, type Search } from '../shared/results'
const dir = mkdtempSync(join(tmpdir(), 'nexus-find-'))
const path = join(dir, 'test.sqlite')
const h = new History(path),
  db = new DatabaseSync(path)
const find = (values: Partial<Search> = {}) =>
  search(
    db,
    lookupResults.parse({
      query: '',
      agent: '',
      kind: '',
      from: 0,
      until: Number.MAX_SAFE_INTEGER,
      project: '',
      ...values,
    }),
  )
afterAll(() => {
  db.close()
  h.close()
  rmSync(dir, { recursive: true, force: true })
})
it('findet Aufgabenresultate und versieht sie mit einem lokalen Projektbezug', () => {
  const task = h.tasks.save({ form: { title: 'Plan', result: 'Wichtiger Entwurf' } })
  const project = h.projects.add(dir)[0].id
  const ref = { id: task.id, kind: 'Aufgabe' as const, project }
  h.assignProject(ref)
  expect(find({ project, query: 'ENTWURF' }).rows[0]).toMatchObject({ ...ref, version: 1 })
  expect(find({ project: 'none', kind: 'Aufgabe' }).rows).toHaveLength(0)
  h.projects.forget(project)
  expect(find({ project: 'none', kind: 'Aufgabe' }).rows).toHaveLength(1)
})
it('zeigt nur aktuelle und nicht archivierte Wissensinhalte', () => {
  const form = { title: 'Begriff', body: 'Frühere Fassung' }
  const note = h.memory.edit({ type: 'save', form })!
  const base = { id: note.id, version: 1 }
  h.memory.edit({ type: 'save', base, form: { ...form, body: 'Änderung' } })
  expect(find({ query: 'frühere' }).rows).toHaveLength(0)
  expect(find({ query: 'änderung' }).rows[0].version).toBe(2)
  h.memory.edit({ type: 'save', base: { ...base, version: 2 }, form: { ...form, archived: true } })
  expect(find({ kind: 'Wissen' }).rows).toHaveLength(0)
})
it('liefert für die Navigation Raum und genaue Chatnachricht', () => {
  const room = randomUUID(),
    id = randomUUID()
  db.prepare("INSERT INTO rooms VALUES(?, 'Test', '[]', 100)").run(room)
  db.prepare(
    "INSERT INTO letters(id,room,sender,name,body,created,kind,model,priority,task) VALUES(?,?,'user','Du','Test %_',101,'message','','normal',?)",
  ).run(id, room, id)
  expect(find({ query: '%_', from: 101, until: 102 }).rows[0]).toMatchObject({ room, id })
  expect(find({ until: 101 }).rows).toHaveLength(0)
})
it('blättert ohne Duplikate über mehrere Leseblöcke und begrenzt Vorschauen', () => {
  // Keep the pagination fixture independent of per-commit disk latency on CI.
  const run = db.prepare(
    "INSERT INTO runs(id,created,title,author,mode,state) VALUES(?,990,'Test','codex','direct','done')",
  )
  const message = db.prepare("INSERT INTO messages VALUES(?,'codex',?,990)")
  db.exec('BEGIN')
  try {
    for (let i = 0; i < 78; i++) {
      const id = randomUUID()
      run.run(id)
      message.run(id, 'x'.repeat(2500) + 'Zielwort' + 'y'.repeat(3000))
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  let before: Search['before']
  const ids = new Set<string>()
  for (let i = 0; i < 4; i++) {
    const { rows, more } = find({ kind: 'Auftrag', agent: 'CODEX', query: 'zielwort', before })
    expect(rows).toHaveLength(i === 3 ? 3 : 25)
    expect(more).toBe(i !== 3)
    for (const hit of rows) {
      ids.add(hit.id)
      expect(hit.snippet).toContain('Zielwort')
      expect(hit.snippet.length).toBeLessThan(1603)
    }
    const { kind, id, time } = rows.at(-1)!
    before = { kind, id, time }
  }
  expect(ids.size).toBe(78)
})
it('filtert gespeicherte Nachrichten vor der Seitenauswahl nach Raum', () => {
  const room = randomUUID(),
    id = randomUUID()
  db.prepare("INSERT INTO rooms VALUES(?, 'Zweiter Raum', '[]', 100)").run(room)
  db.prepare(
    "INSERT INTO letters(id,room,sender,name,body,created,kind,model,priority,task) VALUES(?,?,'user','Du','Markiert',101,'message','','normal',?)",
  ).run(id, room, id)
  const ref = { kind: 'Chat' as const, id, saved: true }
  h.bookmark(ref)
  h.bookmark(ref)
  expect(find({ room, saved: true }).rows.map((r) => r.id)).toEqual([id])
  expect(find({ room: randomUUID(), saved: true }).rows).toEqual([])
  h.bookmark({ ...ref, saved: false })
  expect(find({ saved: true }).rows).toEqual([])
  expect(() => h.bookmark({ ...ref, id: randomUUID() })).toThrow()
})
it('weist ungültige Zuordnungen und überlange Anfragen ab', () => {
  expect(() => find({ query: 'x'.repeat(201) })).toThrow()
  expect(() => assignment.parse({ id: randomUUID(), project: '', kind: 'SQL' })).toThrow()
  expect(() => h.assignProject({ id: randomUUID(), project: '', kind: 'Chat' })).toThrow()
})
