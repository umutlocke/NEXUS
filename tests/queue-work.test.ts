import { it, expect, afterEach, beforeEach, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { Harness, type Invoke } from '../core/harness'
import { Chat } from '../core/chat'
import { TaskRunner } from '../core/runner'
import { plan } from '../shared/plan'
import { initialQueue } from '../shared/queue'
import type { Post } from '../shared/chat'

type Call = { p: string; prompt: string; answer: (text: string) => void; fail: () => void }
let folder: string
let db: History
let calls: Call[]
let asked: string[][]
let approve: boolean
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'nexus-work-'))
  open(join(folder, 'a.sqlite'))
})
afterEach(() => db.close())
/** Every call waits until the test answers it. */
const invoke: Invoke = (p, prompt, signal) =>
  new Promise((resolve, reject) => {
    calls.push({ p, prompt, answer: resolve, fail: () => reject(Error('Dienst weg')) })
    signal.addEventListener('abort', () => reject(Error('Ende')), { once: true })
  })
let harness: Harness
let chat: Chat
let runner: TaskRunner
const ready = () => true
function open(path: string) {
  db = new History(path)
  calls = []
  asked = []
  approve = true
  const ask = (items: string[]) => {
    asked.push(items)
    return approve
  }
  harness = new Harness(db, invoke, () => {}, ask)
  chat = new Chat(db, invoke, () => {}, ask, ready)
  runner = new TaskRunner(db, invoke, () => {}, ask, ready)
}
/** The file as a crash would leave it. */
function crash() {
  const copy = join(folder, randomUUID())
  copyFileSync(join(folder, 'a.sqlite'), copy)
  db.queue.abort()
  db.close()
  open(copy)
}
const allow = { online: 'allow', review: 'allow', contact: 'allow', context: 'allow' } as const
function profile(name: string, provider: 'codex' | 'claude' | 'ollama' = 'codex', policy = {}) {
  const position = db.team.save({
    type: 'position',
    name: 'Rolle ' + name,
    unit: null,
    policy: { ...allow, delegation: 'allow', ...policy },
  }) as string
  return db.team.save({
    type: 'agent',
    name,
    position,
    provider,
    model: provider === 'ollama' ? 'lokal' : '',
    instructions: '',
  }) as string
}
const idle = () =>
  vi.waitFor(() => expect(db.queue.view().jobs.map((j) => j.state)).not.toContain('läuft'))
const next = (n: number) => vi.waitFor(() => expect(calls).toHaveLength(n))
const jobs = () => db.queue.view().jobs
const direct = (prompt: string) => ({ prompt, author: 'codex', mode: 'direct' }) as const
function post(ids: string[], extra: Partial<Post> = {}): Post {
  const room = chat.create('Raum', ids)
  return { room, id: randomUUID(), targets: ids, priority: 'normal', body: 'Frage', ...extra }
}
function task(extra = {}) {
  return db.tasks.save({ form: { title: 'Karte', criteria: 'Prüfbar', ...extra } })
}
const start = (t: ReturnType<typeof task>) =>
  runner.start({
    type: 'start',
    id: t.id,
    version: t.version,
    plan: JSON.stringify(plan(t, db.team.list(), ready)),
  })

it('reiht Direktauftrag, Chat und Aufgabe ein und führt sie nacheinander aus', async () => {
  const ids = [profile('Atlas')]
  const run = harness.start(direct('Eins'), ready)
  chat.start(post(ids))
  const done = start(task())
  expect(calls).toHaveLength(1)
  expect(jobs().map((j) => [j.kind, j.state])).toEqual([
    ['Auftrag', 'läuft'],
    ['Chat', 'wartet'],
    ['Aufgabe', 'wartet'],
  ])
  calls[0].answer('A')
  await next(2)
  expect(db.messages(run).at(-1)?.body).toBe('A')
  calls[1].answer('B')
  await next(3)
  calls[2].answer('C')
  await done
  expect(jobs()).toEqual([])
  expect(db.usage.totals().calls).toBe(3)
})
it('führt bei höherer Parallelität verschiedene Räume und Karten zugleich aus', async () => {
  db.queue.configure({ ...initialQueue, parallel: 4 })
  const ids = [profile('Atlas')]
  const first = post(ids)
  chat.start(first)
  chat.start({ ...first, id: randomUUID(), body: 'Zweite' })
  chat.start(post(ids))
  const done = start(task())
  // The second letter waits for its room only.
  expect(calls).toHaveLength(3)
  expect(jobs().filter((j) => j.state === 'wartet')).toHaveLength(1)
  // Ending one room's order starts the next letter there. The task is not affected.
  chat.stop()
  await next(4)
  expect(calls[3].prompt).toContain('Zweite')
  expect(runner.active).toBe('codex')
  calls[2].answer('C')
  await done
})
it('nimmt denselben Auftrag nur einmal an', async () => {
  const ids = [profile('Atlas')]
  harness.start(direct('Gleich'), ready)
  expect(() => harness.start(direct('Gleich'), ready)).toThrow('bereits')
  const letter = post(ids)
  chat.start(letter)
  chat.start(letter)
  const t = task()
  const pending = start(t)
  await expect(start(t)).rejects.toThrow('Warteschlange')
  expect(jobs()).toHaveLength(3)
  expect(db.runs()).toHaveLength(1)
  db.queue.halt()
  await pending
})
it('startet nach geänderten Rechten oder Karten nicht mit der alten Freigabe', async () => {
  const id = profile('Atlas', 'codex', { online: 'ask' })
  const position = db.team.list().positions[0]
  harness.start(direct('Erster'), ready)
  const letter = post([id])
  chat.start(letter)
  const own = harness.start({ ...direct('Mit Profil'), agents: { codex: id } }, ready)
  const t = task()
  const done = start(t)
  const edited = task({ title: 'Andere' })
  const other = start(edited)
  db.tasks.save({ id: edited.id, version: 1, form: { title: 'Neu', criteria: 'x' } })
  db.team.save({ type: 'position', ...position, policy: { ...position.policy, online: 'deny' } })
  calls[0].answer('A')
  await Promise.all([done, other])
  expect(calls).toHaveLength(1)
  expect(jobs().map((j) => j.state)).toEqual(['pausiert', 'pausiert', 'pausiert', 'pausiert'])
  expect(jobs().every((j) => j.reason.startsWith('Freigabe nicht mehr gültig'))).toBe(true)
  expect(db.bus.read(letter.room)[0].receipts[0].state).toBe('paused')
  expect(db.runs().find((r) => r.id === own)?.state).toBe('stopped')
  // A stricter right also blocks taking it up again.
  expect(() => chat.resume(letter.id)).toThrow('Internetzugriff')
})
it('setzt eine Prüfung nach einem Absturz ab dem gespeicherten Entwurf fort', async () => {
  const id = harness.start({ prompt: 'Aufgabe', author: 'codex', mode: 'review' }, ready)
  calls[0].answer('ENTWURF')
  await next(2)
  crash()
  expect(calls).toHaveLength(0)
  expect(jobs()).toMatchObject([{ kind: 'Auftrag', item: id, state: 'pausiert', attempts: 1 }])
  approve = false
  expect(() => harness.resume(id, ready)).toThrow('nicht freigegeben')
  expect(asked[0].at(-1)).toContain('kann bereits Kontingent verbraucht haben')
  expect(calls).toHaveLength(0)
  approve = true
  harness.resume(id, ready)
  expect(() => harness.resume(id, ready)).toThrow('läuft bereits')
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject({ p: 'claude' })
  expect(calls[0].prompt).toContain('ENTWURF')
  calls[0].answer('KRITIK')
  await idle()
  expect(db.messages(id).map((m) => m.body)).toEqual(['Aufgabe', 'ENTWURF', 'KRITIK'])
  expect(db.runs()[0]).toMatchObject({ state: 'done', error: '' })
  expect(jobs()).toEqual([])
  expect(() => harness.resume(id, ready)).toThrow('nicht fortsetzen')
})
it('setzt eine Folgefrage mit ihrem ursprünglichen Kontext fort', async () => {
  const first = harness.start(direct('Früher'), ready)
  calls[0].answer('KONTEXT')
  await idle()
  const id = harness.start(
    { ...direct('Weiter'), context: { source: first, senders: ['codex'] } },
    ready,
  )
  const sent = calls[1].prompt
  crash()
  harness.resume(id, ready)
  expect(calls[0].prompt).toBe(sent)
  expect(sent).toContain('KONTEXT')
  calls[0].answer('ok')
  await idle()
})
it('stellt nach einem Absturz nur offene Empfänger einer Kette zu', async () => {
  const ids = ['Atlas', 'Beta', 'Gamma'].map((n) => profile(n))
  const letter = post(ids, { chain: { maxCalls: 3, seconds: 60 } })
  chat.start(letter)
  calls[0].answer('EINS')
  await next(2)
  crash()
  expect(calls).toHaveLength(0)
  chat.resume(letter.id)
  expect(asked.at(-1)!.join()).toContain('Kontingent verbraucht')
  expect(calls).toHaveLength(1)
  expect(calls[0].prompt).toContain('Du bist Beta')
  expect(calls[0].prompt).toContain('EINS')
  calls[0].answer('ZWEI')
  await next(2)
  expect(calls[1].prompt).toContain('ZWEI')
  calls[1].answer('DREI')
  await idle()
  const rows = db.bus.read(letter.room)
  expect(rows.map((r) => r.name)).toEqual(['Du', 'Atlas', 'Beta', 'Gamma'])
  expect(rows.flatMap((r) => r.receipts).every((r) => r.state === 'done')).toBe(true)
  expect(() => chat.resume(letter.id)).toThrow('geantwortet')
})
it('wiederholt in einer Gruppe nur die fehlgeschlagene Zustellung', async () => {
  const ids = ['Atlas', 'Beta', 'Gamma'].map((n) => profile(n))
  const letter = post(ids)
  chat.start(letter)
  calls[0].answer('A')
  await next(2)
  calls[1].fail()
  await next(3)
  calls[2].answer('C')
  await idle()
  expect(jobs()).toMatchObject([{ state: 'Fehler' }])
  // Provider texts stay out of the queue.
  expect(jobs()[0].reason).not.toContain('Dienst weg')
  chat.resume(letter.id)
  expect(calls).toHaveLength(4)
  expect(calls[3].prompt).toContain('Du bist Beta')
  calls[3].answer('B')
  await idle()
  expect(db.bus.read(letter.room).map((r) => r.name)).toEqual(['Du', 'Atlas', 'Gamma', 'Beta'])
})
it('setzt eine Aufgabe nach einem Absturz am Speicherpunkt fort', async () => {
  profile('Atlas')
  const t = task({ subtasks: 'Eins\nZwei' })
  void start(t)
  calls[0].answer('ERSTES')
  await next(2)
  crash()
  expect(jobs()).toMatchObject([{ item: t.id, state: 'pausiert' }])
  const done = runner.resume(t.id)
  expect(asked.at(-1)!.join()).toContain('Kontingent verbraucht')
  expect(calls).toHaveLength(1)
  expect(JSON.parse(calls[0].prompt).schritt).toBe('Zwei')
  calls[0].answer('ZWEITES')
  await done
  const saved = db.tasks.get(t.id)
  expect(saved.outputs?.map((o) => o.text)).toEqual(['ERSTES', 'ZWEITES'])
  expect(saved.meter?.calls).toBe(3)
  // The interrupted call reported nothing, so the total stays unknown.
  expect(saved.meter?.tokens).toBeUndefined()
})
it('pausiert nach einem Absturz mit unklarem Verbrauch, sobald ein Limit gilt', async () => {
  profile('Atlas')
  const t = task({ tokens: 1000 })
  void start(t)
  crash()
  await expect(runner.resume(t.id)).rejects.toThrow('Tokenverbrauch unbekannt')
  db.usage.save({ scope: 'all', hours: 0, calls: 0, tokens: 1000, usd: 0 })
  harness.start(direct('Neu'), ready)
  await idle()
  expect(calls).toHaveLength(0)
  expect(jobs().map((j) => j.reason)).toContain(
    'Gesamt · Tokenverbrauch unbekannt · Grenzen im Leitstand prüfen.',
  )
})
it('startet eine wartende Aufgabe nach dem Neustart erst auf Wunsch', async () => {
  profile('Atlas')
  harness.start(direct('Erster'), ready)
  const t = task()
  void start(t)
  crash()
  expect(db.tasks.get(t.id).version).toBe(1)
  const done = runner.resume(t.id)
  calls[0].answer('ok')
  await done
  expect(db.tasks.get(t.id).readyForApproval).toBe(true)
})
it('lässt abhängige Karten auf Lauf und Abnahme ihrer Voraussetzung warten', async () => {
  profile('Atlas')
  const a = task({ title: 'Basis' })
  const b = task({ title: 'Aufbau', depends: [a.id] })
  await expect(start(b)).rejects.toThrow('Zuerst abschließen')
  const first = start(a)
  const second = start(b)
  calls[0].answer('fertig')
  await first
  expect(jobs()).toMatchObject([{ item: b.id, reason: 'Wartet auf Abnahme · Basis' }])
  const { version } = db.tasks.get(a.id)
  db.tasks.decide({ id: a.id, version, choice: 'Freigeben', note: 'gut', confirmed: true })
  db.queue.pump()
  expect(calls).toHaveLength(2)
  calls[1].answer('fertig')
  await second
  expect(db.tasks.get(b.id).readyForApproval).toBe(true)
})
it('löst eine gegenseitige Blockade auf, statt ewig zu warten', async () => {
  profile('Atlas')
  harness.start(direct('Erster'), ready)
  const a = task({ title: 'A' })
  const b = task({ title: 'B', depends: [a.id] })
  const done = [start(a), start(b)]
  // Saving refuses this. Older or edited profiles may still contain it.
  db.inspect((raw) =>
    raw
      .prepare("UPDATE tasks SET data=json_set(data,'$.depends',json(?)) WHERE id=?")
      .run(JSON.stringify([b.id]), a.id),
  )
  calls[0].answer('ok')
  await Promise.all(done)
  expect(calls).toHaveLength(1)
  expect(jobs().map((j) => [j.state, j.reason])).toEqual([
    ['pausiert', 'Zyklische Abhängigkeit.'],
    ['pausiert', 'Zyklische Abhängigkeit.'],
  ])
})
it('pausiert eine abhängige Karte, deren Voraussetzung scheitert', async () => {
  profile('Atlas')
  const a = task({ title: 'A' })
  const b = task({ title: 'B', depends: [a.id] })
  const done = [start(a), start(b)]
  calls[0].fail()
  await Promise.all(done)
  expect(jobs()).toMatchObject([
    { item: a.id, state: 'Fehler' },
    { item: b.id, state: 'pausiert', reason: 'Zuerst abschließen · A' },
  ])
})
it('hält beim Notstopp laufende und wartende Arbeit fortsetzbar an', async () => {
  const ids = [profile('Atlas')]
  const run = harness.start(direct('Läuft'), ready)
  const letter = post(ids)
  chat.start(letter)
  const t = task()
  const pending = start(t)
  db.queue.halt()
  await pending
  await idle()
  expect(calls).toHaveLength(1)
  expect(jobs().map((j) => j.state)).toEqual(['pausiert', 'pausiert', 'pausiert'])
  expect(db.runs()[0].error).toBe('Durch Notstopp beendet.')
  expect(db.bus.read(letter.room)[0].receipts[0].state).toBe('paused')
  // A task that never started keeps its card unchanged.
  expect(db.tasks.get(t.id)).toMatchObject({ version: 1, state: 'Backlog' })
  chat.resume(letter.id)
  await next(2)
  calls[1].answer('ok')
  await idle()
  harness.resume(run, ready)
  calls[2].answer('ok')
  await idle()
  expect(jobs()).toHaveLength(1)
})
it('begrenzt auch Direktaufträge zeitlich', async () => {
  vi.useFakeTimers()
  try {
    db.queue.configure({ ...initialQueue, seconds: 60 })
    harness.start(direct('Lang'), ready)
    await vi.advanceTimersByTimeAsync(60001)
    expect(db.runs()[0]).toMatchObject({ state: 'stopped', error: 'Zeitlimit erreicht.' })
    expect(jobs()).toMatchObject([{ state: 'pausiert' }])
  } finally {
    vi.useRealTimers()
  }
})
it('legt den Text einer Obsidian-Notiz nirgends ab und wiederholt sie nicht', async () => {
  const id = profile('Lokal', 'ollama')
  const secret = 'GEHEIMNOTIZ-4711'
  const file = () => readFileSync(join(folder, 'a.sqlite')).includes(secret)
  const input = {
    prompt: 'Frage zur Notiz',
    author: 'ollama',
    mode: 'direct',
    agents: { ollama: id },
  } as const
  harness.start({ ...input, prompt: 'Andere' }, ready)
  const waiting = harness.start({ ...input, vault: secret }, ready)
  expect(file()).toBe(false)
  calls[0].answer('ok')
  await next(2)
  expect(calls[1].p).toBe('ollama')
  expect(calls[1].prompt).toContain(secret)
  expect(file()).toBe(false)
  const job = jobs()[0].id
  crash()
  expect(readFileSync(join(folder, 'a.sqlite')).includes(secret)).toBe(false)
  expect(jobs()).toEqual([])
  expect(() => db.queue.resumable(job)).toThrow()
  expect(db.runs().find((r) => r.id === waiting)?.state).toBe('stopped')
  // An interrupted note is not offered again in the same session either.
  harness.start({ ...input, prompt: 'Neu', vault: secret }, ready)
  db.queue.halt()
  await vi.waitFor(() => expect(harness.active).toBeNull())
  await idle()
  expect(jobs()).toEqual([])
})
it('entfernt Warteschlangeneinträge zusammen mit gelöschten Verläufen', async () => {
  const letter = post([profile('Atlas')])
  harness.start(direct('Alt'), ready)
  chat.start(letter)
  db.queue.halt()
  await idle()
  expect(jobs()).toHaveLength(2)
  db.removeHistory(0)
  expect(jobs()).toEqual([])
  expect(db.inspect((raw) => raw.prepare('SELECT count(*) n FROM jobs').get())?.n).toBe(0)
})
