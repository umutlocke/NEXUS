import { randomUUID } from 'node:crypto'
import { expect, it, afterEach, vi } from 'vitest'
import { History } from '../core/history'

let h: History
afterEach(() => {
  vi.restoreAllMocks()
  h.close()
})
function team() {
  h = new History(':memory:')
  for (const name of ['Atlas', 'Nova', 'Orion'])
    h.team.save({
      type: 'agent',
      name,
      position: null,
      provider: 'codex',
      instructions: 'PRIVAT',
      model: '',
    })
  return h.team.list().agents
}
function post(room: string, ...targets: string[]) {
  const id = randomUUID()
  h.bus.post({ room, id, targets, body: 'PRIVAT', priority: 'normal' })
  return id
}
it('zählt eine Gruppenfrage einmal, trennt Zustellfehler und sendet keine Inhalte', () => {
  const [a, b] = team()
  const room = h.bus.create('Projekt', [a, b])
  const id = post(room, a.id, b.id)
  h.bus.complete(h.bus.claim(id)!, a, 'PRIVAT')
  h.bus.fail(h.bus.claim(id)!, 'PRIVAT')
  const data = h.dashboard().activity
  expect(data.messages).toBe(2)
  expect(data.issues).toBe(1)
  expect(data.rooms[0]).toMatchObject({ id: room, title: 'Projekt', count: 2, issues: 1 })
  expect(data.links).toEqual([{ a: a.id, b: 'user', weight: 2 }])
  expect(JSON.stringify(data)).not.toContain('PRIVAT')
})
it('zeigt nur die drei stärksten Paare und behält die Nachrichtensumme aller Kontakte', () => {
  const members = team()
  const [a, b] = members
  const room = h.bus.create('Projekt', members)
  for (const [index, member] of members.entries()) {
    for (let i = 0; i <= index; i++) {
      const id = post(room, member.id)
      h.bus.complete(h.bus.claim(id)!, member, 'Antwort')
    }
  }
  const id = post(room, a.id)
  h.bus.complete(h.bus.claim(id)!, a, 'Weitergabe', [b.id])
  h.bus.complete(h.bus.claim(id)!, b, 'Abschluss')
  const before = h.bus.read(room)
  const { links, messages } = h.dashboard().activity
  expect(links.map((l) => l.weight)).toEqual([6, 5, 3])
  expect(links.every((l) => l.b === 'user')).toBe(true)
  expect(messages).toBe(15)
  expect(h.bus.read(room)).toEqual(before)
})
it('zeichnet eine Übergabe erst nach erfolgreicher Zustellung', () => {
  const [a, b] = team()
  const room = h.bus.create('Gruppe', [a, b])
  const id = post(room, a.id)
  h.bus.complete(h.bus.claim(id)!, a, 'PRIVAT', [b.id])
  expect(h.dashboard().activity.links).toHaveLength(1)
  h.bus.complete(h.bus.claim(id)!, b, 'PRIVAT')
  const { links, messages } = h.dashboard().activity
  expect(messages).toBe(3)
  expect(links).toHaveLength(3)
  const [left, right] = [a.id, b.id].sort()
  expect(links).toContainEqual({ a: left, b: right, weight: 1 })
})
it('begrenzt die Vorschau, zählt alle Räume und entfernt ältere Ereignisse nach 24 Stunden', () => {
  const [a] = team()
  const now = Date.now()
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now - 86400000)
  const first = h.bus.create('Von gestern', [a])
  post(first, a.id)
  for (let i = 0; i < 6; i++) {
    clock.mockReturnValue(now - 6 + i)
    const id = post(h.bus.create('Raum ' + i, [a]), a.id)
    h.bus.stop(id, 'PRIVAT', 'paused')
  }
  clock.mockReturnValue(now)
  const data = h.dashboard().activity
  expect(data.messages).toBe(6)
  expect(data.issues).toBe(6)
  expect(data.links).toEqual([])
  expect(data.rooms.map((r) => r.title)).toEqual(['Raum 5', 'Raum 4', 'Raum 3', 'Raum 2'])
  clock.mockReturnValue(now + 86400000)
  expect(h.dashboard().activity).toEqual({ rooms: [], messages: 0, links: [], issues: 0 })
})
