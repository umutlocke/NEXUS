import { it, expect, afterEach } from 'vitest'
import { History } from '../core/history'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import type { Agent } from '../shared/api'
let db: History
const a: Agent = {
  id: randomUUID(),
  name: 'Alpha',
  position: randomUUID(),
  provider: 'codex',
  state: 'active',
  model: 'test',
  instructions: '',
}
const b = { ...a, id: randomUUID(), name: 'Beta' }
function seed(path = ':memory:') {
  db = new History(path)
  const bus = db.bus
  const room = bus.create('Team', [a, b])
  const post = {
    room,
    id: randomUUID(),
    targets: [a.id, b.id],
    priority: 'normal' as const,
    body: 'Test',
  }
  return { bus, room, post }
}
afterEach(() => db.close())
it('stellt pro Empfänger nur einmal zu und lässt identische IDs nicht erneut starten', () => {
  const { bus, room, post } = seed()
  expect(bus.post(post)).toBe(true)
  expect(bus.post(post)).toBe(false)
  const first = bus.claim(post.id)!
  bus.complete(first, a, 'Antwort')
  expect(() => bus.complete(first, a, 'Kopie')).toThrow()
  bus.fail(bus.claim(post.id)!, 'Fehler')
  expect(bus.claim(post.id)).toBeUndefined()
  const rows = bus.read(room)
  expect(rows[0].receipts.map((r) => r.state)).toEqual(['done', 'failed'])
  expect(rows[1]).toMatchObject({ name: 'Alpha', reply: post.id, model: 'test', task: post.id })
})
it('verhindert fremde Empfänger und Bezüge', () => {
  const { bus, post } = seed()
  expect(() => bus.post({ ...post, targets: [randomUUID()] })).toThrow()
  expect(() => bus.post({ ...post, targets: [a.id, a.id] })).toThrow()
  bus.post(post)
  expect(() =>
    bus.post({ ...post, id: randomUUID(), room: bus.create('Andere', [a, b]), reply: post.id }),
  ).toThrow()
})
it('rollt eine fehlerhafte Weitergabe zurück und verwirft verspätete Ergebnisse', () => {
  const { bus, post, room } = seed()
  bus.post(post)
  const job = bus.claim(post.id)!
  expect(() => bus.complete(job, a, 'Antwort', [randomUUID()])).toThrow()
  expect(bus.read(room)[0].receipts[0].state).toBe('running')
  bus.stop(post.id)
  expect(() => bus.complete(job, a, 'Zu spät')).toThrow()
  expect(bus.read(room)).toHaveLength(1)
})
it('erhält offene Zustellungen bei Neustart ohne automatischen Aufruf', () => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  const { bus, post, room } = seed(path)
  bus.post(post)
  bus.claim(post.id)
  db.close()
  db = new History(path)
  expect(db.bus.read(room)[0].receipts.map((r) => r.state)).toEqual(['paused', 'paused'])
  expect(db.bus.claim(post.id)).toBeUndefined()
  expect(db.bus.room(room).members[0].name).toBe('Alpha')
})
