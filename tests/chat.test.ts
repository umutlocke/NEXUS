import { it, expect, afterEach } from 'vitest'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { Chat } from '../core/chat'
import { route, mention, threadRoots } from '../shared/routing'

it('adressiert Namen mit Leerzeichen, filtert Duplikate und blockiert Tippfehler', () => {
  const { room, ids } = setup(async () => 'Test')
  const members = db.bus.room(room).members
  members[0].name = 'Team A'
  expect(route(mention('Team A') + ' @Beta @Beta', members).targets).toEqual(ids.slice(0, 2))
  expect(route('@Falsch', members).targets).toEqual([])
  expect(route('Frage', members).targets).toEqual(ids)
})
it('leitet eine Antwort nur an das gewählte Profil weiter und erhält den Thread', async () => {
  let request = ''
  const { post, chat, done, room, ids } = setup(async (_, prompt) => {
    request = prompt
    return 'Kritik'
  })
  db.bus.post({ ...post, targets: [ids[0]] })
  const reply = db.bus.complete(db.bus.claim(post.id)!, db.team.list().agents[0], 'Entwurf')
  chat.start({ ...post, id: randomUUID(), targets: [ids[1]], reply, body: '@Beta bitte prüfen' })
  await done
  const rows = db.bus.read(room)
  expect(rows.at(-1)?.name).toBe('Beta')
  expect(request).toContain('Entwurf')
  expect(threadRoots(rows).get(rows.at(-1)!.id)).toBe(post.id)
})
it('prüft Zielmenge und Kontaktrecht vor Weitergabe', () => {
  const { post, chat, position, ids } = setup(async () => 'Antwort')
  expect(() => chat.start({ ...post, body: '@Beta' })).toThrow('Empfänger')
  db.bus.post({ ...post, targets: [ids[0]] })
  const reply = db.bus.complete(db.bus.claim(post.id)!, db.team.list().agents[0], 'Entwurf')
  db.team.save({
    type: 'position',
    id: position,
    name: 'Technik',
    unit: null,
    policy: { online: 'allow', review: 'allow', context: 'allow', contact: 'deny' },
  })
  expect(() =>
    chat.start({ ...post, id: randomUUID(), targets: [ids[1]], reply, body: '@Beta' }),
  ).toThrow('kommunizieren')
})
import type { Invoke } from '../core/harness'
import type { Post } from '../shared/chat'
let db: History
afterEach(() => db.close())
function setup(invoke: Invoke, approve = () => true) {
  db = new History(':memory:')
  const position = db.team.save({
    type: 'position',
    name: 'Technik',
    unit: null,
    policy: { online: 'ask', review: 'allow', context: 'ask' },
  })
  const ids = ['Atlas', 'Beta', 'Gamma'].map((name) =>
    db.team.save({
      type: 'agent',
      name,
      position,
      model: 'example',
      instructions: '',
      provider: 'codex',
    }),
  )
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const chat = new Chat(
    db,
    invoke,
    () => {
      if (!chat.active) finish()
    },
    approve,
    () => true,
  )
  const room = chat.create('Team', ids)
  const post: Post = { room, id: randomUUID(), targets: ids, priority: 'normal', body: 'Frage' }
  return { chat, room, post, ids, done, position }
}
it('trennt mehrere Profile desselben Providers und erhält Teilergebnisse', async () => {
  const { chat, post, room, done } = setup(async (_, prompt) => {
    if (prompt.includes('Beta')) throw Error('Fehler')
    return 'Text'
  })
  chat.start(post)
  await done
  const rows = db.bus.read(room)
  expect(rows.map((m) => m.name)).toEqual(['Du', 'Atlas', 'Gamma'])
  expect(rows[0].receipts.map((r) => r.state)).toEqual(['done', 'failed', 'done'])
  chat.start(post)
  expect(db.bus.read(room)).toHaveLength(3)
})
it('verhindert Versand nach Ablehnung und bei inaktiven Teilnehmern', () => {
  const { chat, post, ids, room } = setup(
    async () => '',
    () => false,
  )
  expect(() => chat.start(post)).toThrow('freigegeben')
  db.team.save({ type: 'state', id: ids[1], state: 'inactive' })
  expect(() => chat.start(post)).toThrow('inaktiv')
  expect(db.bus.read(room)).toHaveLength(0)
})
it('sendet direkte Fragen nur mit explizitem Zitat', async () => {
  let received = ''
  const { chat, post, ids, done } = setup(async (_, prompt) => {
    received = prompt
    return 'Ergebnis'
  })
  const room = chat.create('Direkt', [ids[0]])
  const first = { ...post, room, targets: [ids[0]], body: 'Original' }
  db.bus.post(first)
  db.bus.stop(first.id)
  chat.start({ ...first, id: randomUUID(), body: 'Neu', reply: first.id })
  await done
  expect(received).toContain('Original')
  expect(db.bus.read(room)).toHaveLength(3)
})
it('stoppt offene Empfänger und ignoriert späte Antworten', async () => {
  const { chat, post, done, room } = setup(async () => 'Spät')
  chat.start(post)
  chat.stop()
  await done
  expect(db.bus.read(room)[0].receipts.every((r) => r.state === 'stopped')).toBe(true)
})
