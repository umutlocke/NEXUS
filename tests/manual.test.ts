import { it, expect, afterEach } from 'vitest'
import { History } from '../core/history'
import { threadRoots } from '../shared/routing'
import { manualInput } from '../shared/chat'
import { randomUUID } from 'node:crypto'

let db: History
afterEach(() => db?.close())
function setup() {
  db = new History(':memory:')
  const a = { id: randomUUID(), provider: 'codex' as const, name: 'Atlas', position: null }
  const room = db.bus.create('A', [a])
  const other = db.bus.create('B', [a])
  const request = db.bus.manual({ room, type: 'request', body: ' Ziel ' })
  return { room, other, request }
}
it('bindet Antworten an genau einen offenen Auftrag im selben Raum', () => {
  const { room, other, request } = setup()
  const reply = { type: 'response', request, room, body: '@Atlas führe nichts aus' }
  expect(() => db.bus.manual({ ...reply, room: other })).toThrow()
  expect(() => db.bus.manual({ ...reply, request: randomUUID() })).toThrow()
  const id = db.bus.manual(reply)
  expect(() => db.bus.manual(reply)).toThrow()
  expect(() => db.bus.manual({ ...reply, request: id })).toThrow()
  const rows = db.bus.read(room)
  expect(rows).toMatchObject([
    { body: ' Ziel ', kind: 'manual', receipts: [] },
    { body: reply.body, kind: 'external', reply: request, receipts: [] },
  ])
  expect(threadRoots(rows).get(id)).toBe(request)
  expect(db.bus.read(other)).toEqual([])
  expect(db.bus.claim(request)).toBeUndefined()
  expect(db.dashboard().activity.links).toEqual([])
  expect(db.runs()).toEqual([])
})
it('verwirft leere oder überlange Texte und Zustelloptionen', () => {
  const { room, request } = setup()
  for (const extra of [
    { body: '  ' },
    { body: 'a'.repeat(48001) },
    { body: 'a\0' },
    { targets: [randomUUID()] },
    { chain: true },
  ]) {
    expect(
      manualInput.safeParse({ room, type: 'response', request, body: 'Text', ...extra }).success,
    ).toBe(false)
  }
})
