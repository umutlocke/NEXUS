import { it, expect, afterEach } from 'vitest'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { threadRoots } from '../shared/routing'
import { roomWindow, windowSide, type RoomWindow } from '../shared/chat'
let db: History
afterEach(() => db.close())
function setup(count: number) {
  db = new History(':memory:')
  const agent = {
    id: randomUUID(),
    name: 'Alpha',
    position: null,
    provider: 'codex' as const,
    state: 'active' as const,
    model: 'test',
    instructions: '',
  }
  const room = db.bus.create('Lang', [agent])
  const other = db.bus.create('Anderer', [agent])
  const ids: string[] = []
  for (let i = 0; i < count; i++) {
    // Every seventh question continues an earlier one, so threads overlap in time.
    const reply = i % 7 === 6 ? ids[ids.length - 9] : undefined
    const id = randomUUID()
    const post = { targets: [agent.id], priority: 'normal' as const, body: 'Frage ' + i }
    db.bus.post({ ...post, room, id, reply })
    ids.push(id, db.bus.complete(db.bus.claim(id)!, agent, 'Antwort ' + i))
    if (i % 5 === 0) db.bus.post({ ...post, room: other, id: randomUUID() })
  }
  return { room, other, ids }
}
it('liefert beim Blättern in beide Richtungen jede Nachricht unverändert und in Reihenfolge', () => {
  const { room } = setup(400)
  const all = db.bus.read(room)
  const strip = (input: RoomWindow) => {
    const page = db.bus.window(input)
    expect(page.letters.length).toBeLessThanOrEqual(2 * windowSide + 1)
    for (const { quote, quoteName, quoteTime, answered, pinned, ...letter } of page.letters) {
      expect(letter).toEqual(all.find((l) => l.id === letter.id))
      const source = all.find((l) => l.id === letter.reply)
      expect([quote, quoteName, quoteTime]).toEqual(
        source ? [source.body.slice(0, 300), source.name, source.created] : [null, null, null],
      )
      expect(pinned).toBe(false)
      expect(answered).toBe(false)
    }
    return page
  }
  let page = strip({ room })
  expect(page.newer).toBe(false)
  expect(page.letters.at(-1)!.id).toBe(all.at(-1)!.id)
  let seen = page.letters.map((l) => l.id)
  while (page.older) {
    page = strip({ room, anchor: page.letters[0].id })
    seen = [...page.letters.map((l) => l.id).filter((id) => !seen.includes(id)), ...seen]
  }
  expect(seen).toEqual(all.map((l) => l.id))
  page = strip({ room, anchor: 'start' })
  expect(page.older).toBe(false)
  seen = page.letters.map((l) => l.id)
  while (page.newer) {
    page = strip({ room, anchor: page.letters.at(-1)!.id })
    seen.push(...page.letters.map((l) => l.id).filter((id) => !seen.includes(id)))
  }
  expect(seen).toEqual(all.map((l) => l.id))
})
it('zeigt von jeder Nachricht aus denselben Thread wie bisher', () => {
  const { room } = setup(60)
  const all = db.bus.read(room)
  const roots = threadRoots(all)
  for (const letter of all) {
    const expected = all.filter((l) => roots.get(l.id) === roots.get(letter.id)).map((l) => l.id)
    const page = db.bus.window({ room, thread: letter.id })
    expect(page.letters.map((l) => l.id)).toEqual(expected.slice(-2 * windowSide))
  }
})
it('begrenzt auch lange Threads und blättert darin', () => {
  const { room, ids } = setup(1)
  const members = db.bus.room(room).members
  let reply = ids[0]
  for (let i = 0; i < 300; i++) {
    const id = randomUUID()
    db.bus.post({ room, id, reply, targets: [members[0].id], priority: 'normal', body: 'x' })
    reply = id
  }
  const page = db.bus.window({ room, thread: reply })
  expect(page.letters).toHaveLength(2 * windowSide)
  expect(page.older).toBe(true)
  const start = db.bus.window({ room, thread: reply, anchor: 'start' })
  expect(start.letters[0].id).toBe(ids[0])
  expect(start.newer).toBe(true)
})
it('trennt Räume, erkennt beantwortete Übergaben und fällt ohne Bezug auf das Ende zurück', () => {
  const { room, other, ids } = setup(3)
  expect(db.bus.window({ room: other }).letters.every((l) => l.room === other)).toBe(true)
  expect(() => db.bus.window({ room: other, thread: ids[0] })).toThrow('gehört nicht')
  const latest = db.bus.window({ room })
  expect(db.bus.window({ room, anchor: randomUUID() })).toEqual(latest)
  const request = db.bus.manual({ type: 'request', room, body: 'Auftrag' })
  const row = () => db.bus.window({ room }).letters.find((l) => l.id === request)!
  expect(row().answered).toBe(false)
  db.bus.manual({ type: 'response', room, request, body: 'Ergebnis' })
  expect(row().answered).toBe(true)
  expect(db.bus.window({ room: randomUUID() }).letters).toEqual([])
  expect(roomWindow.safeParse({ room, anchor: 'ende' }).success).toBe(false)
  expect(roomWindow.safeParse({ room, limit: 5 }).success).toBe(false)
})
it('nutzt für jede Seite vorhandene Indizes', () => {
  const { room } = setup(2)
  const raw = (db as unknown as { db: import('node:sqlite').DatabaseSync }).db
  const plans = [
    "SELECT * FROM letters WHERE room='" + room + "' AND rowid<9 ORDER BY rowid DESC LIMIT 61",
    "SELECT 1 FROM letters WHERE reply='" + room + "'",
    "SELECT * FROM deliveries WHERE message='" + room + "' ORDER BY rowid",
  ].map((sql) =>
    raw
      .prepare('EXPLAIN QUERY PLAN ' + sql)
      .all()
      .map((r) => String(r.detail)),
  )
  expect(plans.flat().filter((d) => d.startsWith('SCAN'))).toEqual([])
  expect(plans[0].join()).toContain('chat_room (room=? AND rowid<?)')
  expect(plans[0].join()).not.toContain('TEMP B-TREE')
})
