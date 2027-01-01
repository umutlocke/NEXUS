import { afterEach, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { findLetters } from '../core/letter-search'
import { findLimit, letterQuery } from '../shared/chat'
import { excerpt } from '../ui/markdown'

let db: History
afterEach(() => db.close())
function setup() {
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
  const room = db.bus.create('Suche', [agent])
  const other = db.bus.create('Suche nebenan', [agent])
  const write = (body: string, place = room, reply?: string) => {
    const id = randomUUID()
    db.bus.post({ room: place, id, body, reply, targets: [agent.id], priority: 'normal' })
    return id
  }
  const find = (query: string, place = room, thread?: string) =>
    db.inspect((raw) => findLetters(raw, { room: place, thread, query }))
  return { room, other, write, find, agent }
}

it('findet nur Nachrichten des gewählten Chats, die neueste zuerst', () => {
  const { other, write, find } = setup()
  const first = write('Der Export schlägt fehl')
  write('Anderes Thema')
  const last = write('EXPORT erneut geprüft')
  const foreign = write('Export im anderen Chat', other)
  expect(find('export')).toEqual({ ids: [last, first], more: false })
  expect(find('export', other).ids).toEqual([foreign])
  expect(find('export', randomUUID()).ids).toEqual([])
})
it('sucht weder im Titel des Chats noch in archivierten Notizen', () => {
  const { write, find } = setup()
  write('Inhalt')
  const form = { title: 'Notiz', body: 'Geheimwort im Archiv', archived: true }
  db.memory.edit({ type: 'save', form })
  expect(find('Geheimwort').ids).toEqual([])
  expect(find('Suche').ids).toEqual([])
})
it('findet den sichtbaren Wortlaut trotz Auszeichnung, Umlauten und Sonderzeichen', () => {
  const { write, find } = setup()
  const bold = write('Die Funktion liest, **bevor** sie `prüft`')
  const split = write('U\u0308bergabe um 100% _sicher_')
  expect(find('liest, bevor sie prüft').ids).toEqual([bold])
  expect(find('**bevor**').ids).toEqual([bold])
  expect(find('übergabe').ids).toEqual([split])
  expect(find('100%').ids).toEqual([split])
  expect(find("' OR 1=1 --").ids).toEqual([])
})
it('bleibt im geöffneten Thread, auch bei einem fremden Thread', () => {
  const { other, write, find, room } = setup()
  const root = write('Ziel A')
  const child = write('Ziel B', room, root)
  write('Ziel C')
  const foreign = write('Ziel D', other)
  expect(find('Ziel', room, child).ids).toEqual([child, root])
  expect(find('Ziel', room, foreign).ids).toEqual([])
})
it('begrenzt Treffer und Eingabe', () => {
  const { write, find, room } = setup()
  for (let i = 0; i < findLimit + 5; i++) write('Treffer ' + i)
  const found = find('treffer')
  expect(found.ids).toHaveLength(findLimit)
  expect(found.more).toBe(true)
  expect(letterQuery.safeParse({ room, query: ' a ' }).success).toBe(false)
  expect(letterQuery.safeParse({ room, query: 'x'.repeat(201) }).success).toBe(false)
  expect(letterQuery.safeParse({ room, query: 'ab', all: true }).success).toBe(false)
})

it('heftet Nachrichten an, ohne den Verlauf oder andere Chats zu ändern', () => {
  const { room, other, write } = setup()
  const a = write('Erste')
  const b = write('Zweite')
  const foreign = write('Fremd', other)
  const before = db.bus.read(room)
  for (const id of [b, a, a, foreign]) db.bookmark({ kind: 'Chat', id, saved: true })
  expect(db.bus.pinned(room).map((m) => m.id)).toEqual([a, b])
  expect(db.bus.window({ room }).letters.map((m) => m.pinned)).toEqual([true, true])
  db.bookmark({ kind: 'Chat', id: a, saved: false })
  expect(db.bus.pinned(room).map((m) => m.id)).toEqual([b])
  expect(db.bus.pinned(other).map((m) => m.id)).toEqual([foreign])
  expect(db.bus.read(room)).toEqual(before)
  expect(() => db.bus.pinned(randomUUID())).toThrow('nicht gefunden')
  expect(() => db.bookmark({ kind: 'Chat', id: randomUUID(), saved: true })).toThrow('fehlt')
})
it('behält Chats mit angehefteten Nachrichten und löscht sonst nichts Verwaistes', () => {
  const { room, other, write } = setup()
  const id = write('Wichtig')
  write('Weg damit', other)
  db.bus.stop(id)
  db.bookmark({ kind: 'Chat', id, saved: true })
  db.inspect((raw) => {
    raw.exec("DELETE FROM jobs; UPDATE deliveries SET state='done'")
  })
  db.removeHistory(0)
  expect(db.bus.rooms().map((r) => r.id)).toEqual([room])
  expect(db.bus.pinned(room)).toHaveLength(1)
  db.bookmark({ kind: 'Chat', id, saved: false })
  db.removeHistory(0)
  expect(db.bus.rooms()).toEqual([])
})
it('nennt Verfasser und Empfänger einer Nachricht, aber keine anderen', () => {
  const { room, other, write, agent } = setup()
  const id = write('Frage')
  const answer = db.bus.complete(db.bus.claim(id)!, agent, 'Antwort')
  const pasted = db.bus.manual({ type: 'request', room, body: 'Auftrag' })
  expect([...db.bus.readers(room, id)]).toEqual([agent.id])
  expect([...db.bus.readers(room, answer)]).toEqual([agent.id])
  expect([...db.bus.readers(room, pasted)]).toEqual([])
  expect([...db.bus.readers(other, id)]).toEqual([])
})
it('kürzt ein Zitat auf lesbaren Text', () => {
  setup()
  expect(excerpt('## Titel\n\n- **fett** und `Code`\n\n> [Ziel](https://a.test)')).toBe(
    'Titel fett und Code Ziel',
  )
  expect(excerpt('Text mit **abgeschnit')).toBe('Text mit abgeschnit')
  expect(excerpt('wort '.repeat(100), 20)).toBe('wort wort wort wort …')
  expect(excerpt('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>')
})
