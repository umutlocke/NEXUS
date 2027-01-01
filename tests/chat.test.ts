import { it, expect, afterEach, vi } from 'vitest'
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
  chat.start({
    ...post,
    id: randomUUID(),
    targets: [ids[1]],
    reply,
    share: [ids[1]],
    body: '@Beta bitte prüfen',
  })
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
    chat.start({
      ...post,
      id: randomUUID(),
      targets: [ids[1]],
      reply,
      share: [ids[1]],
      body: '@Beta',
    }),
  ).toThrow('kontaktieren')
})
import type { Invoke } from '../core/harness'
import type { Post } from '../shared/chat'
let db: History
const chain = { maxCalls: 3, seconds: 30 }
it('gibt genau die letzte Antwort an das nächste Profil, keine dynamischen Ziele', async () => {
  const prompts: string[] = []
  const { chat, room, post, done, ids } = setup(async (_, prompt) => {
    prompts.push(prompt)
    return 'Ergebnis-' + prompts.length + ' @Atlas'
  })
  chat.start({
    ...post,
    targets: [ids[2], ids[0], ids[1]],
    body: '@Gamma @Atlas @Beta prüfen',
    chain,
  })
  await done
  expect(prompts).toHaveLength(3)
  expect(prompts[1]).toContain('Ergebnis-1')
  expect(prompts[2]).toContain('Ergebnis-2')
  expect(prompts[2]).not.toContain('Ergebnis-1')
  const rows = db.bus.read(room)
  expect(rows.map((m) => m.name)).toEqual(['Du', 'Gamma', 'Atlas', 'Beta'])
  expect(rows[0].plan?.targets).toEqual([ids[2], ids[0], ids[1]])
  expect(rows[2].reply).toBe(rows[1].id)
  expect(rows.every((m) => m.task === post.id)).toBe(true)
})
it('pausiert vor einer weiteren identischen Übergabe', async () => {
  const { chat, room, post, done } = setup(async () => 'Gleich')
  chat.start({ ...post, chain })
  await done
  const rows = db.bus.read(room)
  expect(rows).toHaveLength(3)
  expect(rows[2].receipts[0].state).toBe('paused')
})
it('verhindert manipulierte Reihenfolge und übergroße Pläne', () => {
  const { chat, room, post, ids } = setup(async () => 'Nein')
  expect(() => chat.start({ ...post, chain: { ...chain, maxCalls: 2 } })).toThrow()
  expect(() => chat.start({ ...post, targets: ids.slice().reverse(), chain })).toThrow()
  expect(() => chat.start({ ...post, chain: { ...chain, seconds: 9999 } })).toThrow()
  expect(db.bus.read(room)).toEqual([])
})
it('bricht bei Zeitlimit ab und leitet keine späte Antwort weiter', async () => {
  vi.useFakeTimers()
  try {
    const { chat, room, post, done } = setup(
      async (_, __, signal) =>
        new Promise((resolve) => signal.addEventListener('abort', () => resolve('Spät'))),
    )
    chat.start({ ...post, chain })
    await vi.advanceTimersByTimeAsync(30001)
    await done
    const rows = db.bus.read(room)
    expect(rows).toHaveLength(1)
    expect(rows[0].receipts[0].state).toBe('paused')
  } finally {
    vi.useRealTimers()
  }
})
it('erzeugt bei einem Anbieterfehler keinen Folgeauftrag', async () => {
  const { chat, room, post, done } = setup(async () => {
    throw Error('offline')
  })
  chat.start({ ...post, chain })
  await done
  expect(db.bus.read(room)).toHaveLength(1)
  expect(db.bus.read(room)[0].receipts[0].state).toBe('failed')
})
afterEach(() => db.close())
function setup(invoke: Invoke, approve = () => true) {
  db = new History(':memory:')
  const position = db.team.save({
    type: 'position',
    name: 'Technik',
    unit: null,
    policy: { online: 'ask', review: 'allow', context: 'ask', delegation: 'allow' },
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
it('pauses pending recipients when an order reaches its limit', async () => {
  const { chat, room, post, done } = setup(async () => 'ok')
  db.usage.save({ scope: 'each', hours: 0, calls: 1, tokens: 0, usd: 0 })
  chat.start(post)
  await done
  expect(db.bus.read(room)[0].receipts.map((r) => r.state)).toEqual(['done', 'paused', 'paused'])
  expect(db.usage.totals().calls).toBe(1)
})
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
  expect(db.usage.recent().map((r) => r.state)).toEqual(['beendet', 'Fehler', 'beendet'])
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
it('lässt offene Zustellungen beim Notstopp sichtbar und stellt nichts mehr zu', async () => {
  const calls: string[] = []
  const { chat, room, post, done } = setup(async (_p, prompt, signal) => {
    calls.push(prompt)
    return new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(Error('Ende')), { once: true }),
    )
  })
  chat.start(post)
  await vi.waitFor(() => expect(calls).toHaveLength(1))
  chat.stop('halt')
  await done
  const { receipts } = db.bus.read(room)[0]
  expect(receipts.length).toBeGreaterThan(1)
  for (const r of receipts) {
    expect(r.state).toBe('paused')
    expect(r.error).toContain('Notstopp')
  }
  expect(calls).toHaveLength(1)
})
/** One question to Atlas with an answer, so its text is known to Atlas only. */
function quotable(invoke: Invoke, approve = () => true) {
  const all = setup(invoke, approve)
  db.bus.post({ ...all.post, targets: [all.ids[0]] })
  const atlas = db.team.list().agents.find((a) => a.id === all.ids[0])!
  const reply = db.bus.complete(db.bus.claim(all.post.id)!, atlas, 'Nur für Atlas')
  return { ...all, reply }
}
it('gibt ein Zitat ohne Auswahl nur an Profile, die es schon kennen', async () => {
  const prompts: string[] = []
  const { chat, post, done, ids, reply, room } = quotable(async (_, prompt) => {
    prompts.push(prompt)
    return 'ok'
  })
  chat.start({
    ...post,
    id: randomUUID(),
    targets: ids.slice(0, 2),
    body: '@Atlas @Beta Was meint ihr?',
    reply,
  })
  await done
  expect(prompts.map((p) => p.includes('Nur für Atlas'))).toEqual([true, false])
  expect(prompts.every((p) => p.includes('Was meint ihr?'))).toBe(true)
  // The reference stays visible in the chat.
  expect(db.bus.read(room).filter((m) => m.reply === reply)).toHaveLength(1)
})
it('gibt ein Zitat nur an die ausgewählten Profile, auch bei einer Übergabe', async () => {
  const prompts: string[] = []
  const { chat, post, done, ids, reply } = quotable(async (_, prompt) => {
    prompts.push(prompt)
    return 'Ergebnis ' + prompts.length
  })
  chat.start({ ...post, id: randomUUID(), chain, reply, share: [ids[2]] })
  await done
  expect(prompts.map((p) => p.includes('Nur für Atlas'))).toEqual([true, false, true])
})
it('verlangt für ein nicht weitergegebenes Zitat kein Kontaktrecht', async () => {
  const { chat, post, done, ids, reply, position, room } = quotable(async () => 'ok')
  db.team.save({
    type: 'position',
    id: position,
    name: 'Technik',
    unit: null,
    policy: { online: 'allow', review: 'allow', context: 'deny', contact: 'deny' },
  })
  const next = { ...post, id: randomUUID(), targets: [ids[1]], reply, body: '@Beta Neu' }
  expect(() => chat.start({ ...next, share: [ids[1]] })).toThrow('kontaktieren')
  db.team.save({
    type: 'position',
    id: position,
    name: 'Technik',
    unit: null,
    policy: { online: 'allow', review: 'allow', context: 'deny', contact: 'allow' },
  })
  // The choice replaces neither right.
  expect(() => chat.start({ ...next, share: [ids[1]] })).toThrow('Frühere Nachrichten')
  chat.start(next)
  await done
  expect(db.bus.read(room).at(-1)?.name).toBe('Beta')
})
it('setzt ohne Zitat fort und nennt das in der Rückfrage', async () => {
  const prompts: string[] = []
  const asked: string[][] = []
  const { chat, post, done, ids, reply } = quotable(
    async (_, prompt) => {
      prompts.push(prompt)
      return 'ok'
    },
    ((lines: string[]) => !!asked.push(lines)) as never,
  )
  const id = randomUUID()
  db.bus.post({ ...post, id, targets: [ids[1]], reply, share: [ids[1]], body: '@Beta Prüfen' })
  db.bus.stop(id, 'Unterbrochen', 'paused')
  chat.resume(id)
  await done
  expect(asked[0].join()).toContain('Ohne Zitat von Atlas an Beta')
  expect(prompts).toHaveLength(1)
  expect(prompts[0]).not.toContain('Nur für Atlas')
})
