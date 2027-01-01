import { it, expect, afterEach } from 'vitest'
import { History } from '../core/history'
import { Harness } from '../core/harness'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Request } from '../shared/api'

const input: Request = { author: 'codex', mode: 'direct', prompt: 'PRIVAT' }
const yes = () => true
const stores: History[] = []
function storage(path = ':memory:') {
  const db = new History(path)
  stores.push(db)
  return db
}
afterEach(() => {
  for (const db of stores.splice(0)) db.close()
})

function seed(db: History, options: Request = input, text = 'FREIGABE') {
  const id = db.begin(options, yes)
  db.add(id, options.author, text)
  if (options.mode === 'review') db.add(id, 'claude', 'NICHT_WEITERGEBEN')
  db.finish(id, 'done')
  return id
}

async function ask(db: History, request: Request) {
  const calls: string[] = []
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const harness = new Harness(
    db,
    async (_p, text) => {
      calls.push(text)
      return 'NEU'
    },
    () => {
      if (!harness.active) finish()
    },
    yes,
  )
  const id = harness.start(request, () => true)
  await done
  return { id, calls }
}

it('übernimmt nur freigegebene Nachrichten in beide Review-Schritte', async () => {
  const store = storage()
  const review = { ...input, mode: 'review' } as const
  const source = seed(store, review)
  const { calls } = await ask(store, {
    ...review,
    prompt: 'Folgefrage',
    context: { source, senders: ['codex'] },
  })
  expect(calls).toHaveLength(2)
  for (const call of calls) {
    expect(call).toContain('FREIGABE')
    expect(call).toContain('Folgefrage')
    expect(call).not.toContain('PRIVAT')
    expect(call).not.toContain('NICHT_WEITERGEBEN')
  }
})
it('verhindert Kontextwechsel, nicht vorhandene Quellen und manipulierte Auswahl', () => {
  const db = storage()
  const source = seed(db)
  const req = { ...input, context: { source, senders: ['codex'] } }
  let calls = 0
  const harness = new Harness(
    db,
    async () => {
      calls++
      return 'Fehler'
    },
    () => {},
    yes,
  )
  for (const entry of [
    { ...req, author: 'claude' },
    { ...req, mode: 'review' },
    { ...req, context: { source: randomUUID(), senders: ['user'] } },
    { ...req, context: { source, senders: ['user'], text: 'fremd' } },
    ...[[], ['codex', 'codex'], ['claude']].map((senders) => ({
      ...req,
      context: { source, senders },
    })),
  ]) {
    expect(() => harness.start(entry, () => true)).toThrow()
  }
  expect(calls).toBe(0)
  expect(db.runs()).toHaveLength(1)
})
it('schließt abgebrochene und noch laufende Aufträge aus', () => {
  const db = storage()
  const source = db.begin(input, yes)
  const next: Request = { ...input, context: { source, senders: ['user'] } }
  expect(() => db.begin(next, yes)).toThrow('abgeschlossene')
  db.finish(source, 'stopped')
  expect(() => db.begin(next, yes)).toThrow('abgeschlossene')
})
it('prüft das Zeichenlimit und speichert in zeitlicher Reihenfolge', () => {
  const db = storage()
  const source = seed(db, input, 'x'.repeat(48000))
  expect(() =>
    db.begin({ ...input, context: { source, senders: ['codex', 'user'] } }, yes),
  ).toThrow('48.000')
  expect(db.runs()).toHaveLength(1)
  const { selected } = db.beginWithContext(
    { ...input, context: { source, senders: ['codex'] } },
    yes,
  )
  expect(selected[0].body.length).toBe(48000)
})
it('erhält mehrere Zweige beim Neustart ohne implizite Übernahme älterer Texte', async () => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  const db = storage(path)
  const source = seed(db)
  const next: Request = {
    ...input,
    prompt: 'Weiter',
    context: { source, senders: ['codex', 'user'] },
  }
  const a = await ask(db, next)
  const b = await ask(db, { ...next, prompt: 'Zweiter Zweig' })
  db.close()
  const reopened = storage(path)
  expect(reopened.runs().map((r) => r.id)).toEqual([b.id, a.id, source])
  expect(reopened.runs()[1].context).toEqual({ source, senders: ['user', 'codex'] })
  expect(reopened.messages(source).map((m) => m.body)).toEqual(['PRIVAT', 'FREIGABE'])
  const c = await ask(reopened, {
    ...input,
    prompt: 'Dritte Frage',
    context: { source: a.id, senders: ['codex'] },
  })
  expect(c.calls[0]).toContain('NEU')
  expect(c.calls[0]).not.toContain('PRIVAT')
  expect(c.calls[0]).not.toContain('FREIGABE')
})

it('verlangt für jede Online-Folgefrage eine neue, empfängerbezogene Freigabe', () => {
  const store = storage()
  const source = seed(store)
  const follow: Request = { ...input, context: { source, senders: ['codex'] } }
  const questions: string[][] = []
  const deny = (details: string[]) => {
    questions.push(details)
    return false
  }
  for (let i = 0; i < 2; i++) expect(() => store.begin(follow, deny)).toThrow('nicht freigegeben')
  expect(questions).toHaveLength(2)
  expect(questions[0].join(' ')).toContain('Auswahl: codex → codex')
  expect(questions[0].join(' ')).not.toContain('PRIVAT')
  expect(store.runs()).toHaveLength(1)
})
