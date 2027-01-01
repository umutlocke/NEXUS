import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
import { plan } from '../shared/plan'
import { fields } from '../shared/tasks'
import type { Provider } from '../shared/api'

type Reply = 'hängt' | Error | string
let folder: string
let open: History[]
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'nexus-k09c-'))
  open = []
})
afterEach(() => {
  vi.useRealTimers()
  for (const db of open) db.close()
  rmSync(folder, { recursive: true, force: true })
})
/** One running NEXUS. Providers are simulated, every call is listed. */
function session(file: string, replies: Reply[], calls: string[], online: Set<Provider>) {
  const db = new History(join(folder, file))
  open.push(db)
  const approve = vi.fn((_items: string[]) => true)
  const ready = (p: Provider) => online.has(p)
  const runner = new TaskRunner(
    db,
    async (provider, _prompt, signal) => {
      calls.push(provider)
      const reply = replies.shift() ?? 'OK'
      if (reply instanceof Error) throw reply
      if (reply !== 'hängt') return reply
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(Error('beendet')), { once: true }),
      )
    },
    () => {},
    approve,
    ready,
  )
  const card = () => db.tasks.list()[0]
  const run = (type: 'start' | 'resume') =>
    runner.start({
      id: card().id,
      type,
      version: card().version,
      plan: JSON.stringify(plan(card(), db.team.list(), ready)),
    })
  const asked = () => approve.mock.calls.flatMap(([items]) => items).join('\n')
  return { db, runner, card, run, approve, asked }
}
function setup(replies: Reply[] = [], form: object = {}) {
  const calls: string[] = []
  const online = new Set<Provider>(['ollama', 'codex', 'claude'])
  const first = session('a.sqlite', replies, calls, online)
  const allow = 'allow' as const
  const position = first.db.team.save({
    type: 'position',
    name: 'Team',
    unit: null,
    policy: { online: allow, delegation: allow, review: allow, contact: allow, context: allow },
  })
  const [primary, backup] = (['ollama', 'codex'] as const).map((provider) =>
    first.db.team.save({
      type: 'agent',
      provider,
      name: provider,
      position,
      model: 'mini',
      instructions: '',
    }),
  )
  first.db.tasks.save({
    form: {
      title: 'Antwort',
      criteria: 'Kurz',
      owner: primary,
      routing: {
        localOnly: false,
        fallback: backup,
        pool: [primary, backup].map((id) => ({ id, tier: 'low' as const, effort: false })),
      },
      ...form,
    },
  })
  let copies = 0
  /** NEXUS ends without any cleanup: the file stays as it was during the call. */
  const crash = (from: string) => {
    const file = 'b' + ++copies + '.sqlite'
    copyFileSync(join(folder, from), join(folder, file))
    return { file, ...session(file, replies, calls, online) }
  }
  return { ...first, calls, online, crash, replies }
}
const timeout = () => Error('Timeout')

it('bleibt nach einem Absturz im Ersatzlauf beim Ausfallprofil', async () => {
  const a = setup([timeout(), 'hängt'])
  await a.run('start')
  void a.run('resume')
  await vi.waitFor(() => expect(a.calls).toEqual(['ollama', 'codex']))
  const b = a.crash('a.sqlite')
  expect(b.card()).toMatchObject({
    state: 'Wartet auf Benutzer',
    checkpoint: { active: false, outage: 'Zeitüberschreitung' },
  })
  expect(b.card().events.at(-1)?.text).toContain('Ersatz')
  expect(a.calls).toHaveLength(2)
  b.approve.mockReturnValueOnce(false)
  await expect(b.run('resume')).rejects.toThrow('Freigabe')
  expect(a.calls).toHaveLength(2)
  await b.run('resume')
  expect(b.asked()).toContain('Ersatz jetzt einsetzen')
  expect(a.calls).toEqual(['ollama', 'codex', 'codex'])
  expect(b.card()).toMatchObject({ readyForApproval: true, outputs: [{ name: 'codex' }] })
  expect(b.card().meter?.calls).toBe(3)
})
it('behält den Ersatz über mehrere Abstürze und ändert die Karte beim erneuten Öffnen nicht', async () => {
  const a = setup([timeout(), 'hängt', 'hängt'])
  await a.run('start')
  void a.run('resume')
  await vi.waitFor(() => expect(a.calls).toHaveLength(2))
  const b = a.crash('a.sqlite')
  void b.run('resume')
  await vi.waitFor(() => expect(a.calls).toHaveLength(3))
  const c = a.crash(b.file)
  const d = a.crash(c.file)
  expect(d.card()).toEqual(c.card())
  await d.run('resume')
  expect(a.calls).toEqual(['ollama', 'codex', 'codex', 'codex'])
  const booked = d.db.inspect((x) => x.prepare('SELECT provider,state FROM model_calls').all())
  expect(booked.map((r) => r.state)).toEqual(['Fehler', 'unterbrochen', 'unterbrochen', 'beendet'])
  expect(d.card().meter?.calls).toBe(booked.length)
})
it.each(['pause', 'halt'] as const)(
  'bleibt nach „%s“ und Neustart beim Ausfallprofil',
  async (reason) => {
    const a = setup([timeout(), 'hängt'])
    await a.run('start')
    const second = a.run('resume')
    await vi.waitFor(() => expect(a.calls).toHaveLength(2))
    // Closing the window uses "pause" for everything, the button on the card only for this task.
    if (reason === 'halt') a.db.queue.halt()
    else a.db.queue.abort(undefined, 'pause')
    await second
    const b = a.crash('a.sqlite')
    await b.run('resume')
    expect(b.asked()).toContain('Ersatz jetzt einsetzen')
    expect(a.calls).toEqual(['ollama', 'codex', 'codex'])
  },
)
it('setzt mit dem Ersatz fort, wenn das Arbeitsprofil nach dem Ausfall nicht mehr erreichbar ist', async () => {
  const a = setup([Error('Verbindung getrennt')])
  await a.run('start')
  a.online.delete('ollama')
  await a.run('resume')
  expect(a.calls).toEqual(['ollama', 'codex'])
  expect(a.card().outputs?.[0].name).toBe('codex')
})
it.each(['Absturz', 'Pause'])(
  'kehrt nach %s nicht zum zuvor unerreichbaren Arbeitsprofil zurück',
  async (kind) => {
    const a = setup(['hängt'])
    a.online.delete('ollama')
    const first = a.run('start')
    await vi.waitFor(() => expect(a.calls).toEqual(['codex']))
    if (kind === 'Pause') {
      a.runner.pause()
      await first
    }
    const b = a.crash('a.sqlite')
    a.online.add('ollama')
    await b.run('resume')
    expect(b.asked()).toContain('Ersatz jetzt einsetzen')
    expect(a.calls).toEqual(['codex', 'codex'])
  },
)
it('nutzt den Ersatz nach dem Absturz nur für den offenen Schritt', async () => {
  const a = setup(['A fertig', timeout(), 'hängt'], { subtasks: 'A\nB\nC' })
  await a.run('start')
  void a.run('resume')
  await vi.waitFor(() => expect(a.calls).toHaveLength(3))
  const b = a.crash('a.sqlite')
  await b.run('resume')
  expect(a.calls).toEqual(['ollama', 'ollama', 'codex', 'codex', 'ollama'])
  expect(b.card().outputs?.map((o) => o.name)).toEqual(['ollama', 'codex', 'ollama'])
})
it('nennt beim Start von vorn das zuvor ausgefallene Profil', async () => {
  const a = setup([timeout()])
  await a.run('start')
  a.approve.mockClear()
  a.approve.mockReturnValueOnce(false)
  await expect(a.run('start')).rejects.toThrow('Freigabe')
  expect(a.asked()).toMatch(/ollama.*Zeitüberschreitung/)
  expect(a.calls).toEqual(['ollama'])
})
it('ruft ohne verfügbares Ausfallprofil nach dem Absturz niemanden auf', async () => {
  const a = setup([timeout(), 'hängt'])
  await a.run('start')
  void a.run('resume')
  await vi.waitFor(() => expect(a.calls).toHaveLength(2))
  const b = a.crash('a.sqlite')
  a.online.delete('codex')
  expect(() => b.run('resume')).toThrow('Ausfallprofil nicht verfügbar')
  expect(a.calls).toHaveLength(2)
  expect(b.card().checkpoint?.outage).toBe('Zeitüberschreitung')
})
it('behält den Ausfall beim Bearbeiten von Angaben ohne Einfluss auf den Auftrag', async () => {
  const a = setup([timeout(), 'hängt'])
  await a.run('start')
  void a.run('resume')
  await vi.waitFor(() => expect(a.calls).toHaveLength(2))
  const b = a.crash('a.sqlite')
  const { id, version } = b.card()
  b.db.tasks.save({ id, version, form: { ...fields(b.card()), seconds: 1200 } })
  await b.run('resume')
  expect(a.calls).toEqual(['ollama', 'codex', 'codex'])
})
it('rechnet die Zeit, in der NEXUS beendet war, nicht als Laufzeit an', async () => {
  const a = setup([timeout(), 'hängt'])
  await a.run('start')
  void a.run('resume')
  await vi.waitFor(() => expect(a.calls).toHaveLength(2))
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 12 * 3600 * 1000 })
  const b = a.crash('a.sqlite')
  vi.useRealTimers()
  expect(b.card().meter!.ms).toBeLessThanOrEqual(600 * 1000)
  const { id, version } = b.card()
  b.db.tasks.save({ id, version, form: { ...fields(b.card()), seconds: 1200 } })
  await b.run('resume')
  expect(a.calls).toEqual(['ollama', 'codex', 'codex'])
})
it.each([
  ['ältere Begründung und Stufe', (s: any) => (s.route = { reason: 'Alt', level: 'high' }), true],
  ['ein damals unbekanntes Recht', (s: any) => delete s.role.policy.knowledge, true],
  ['ein anderes Modell', (s: any) => (s.agent.model = 'groß'), false],
  ['ein geändertes Recht', (s: any) => (s.role.policy.online = 'ask'), false],
  ['ein anderer Ersatz', (s: any) => (s.fallback.agent.id = s.agent.id), false],
  ['ein anderer Schritt', (s: any) => (s.line = 'Neu'), false],
])('vergleicht den Plan einer älteren Version nach Inhalt: %s', async (_name, change, fits) => {
  const a = setup(['A fertig', 'hängt'], { subtasks: 'A\nB' })
  const first = a.run('start')
  await vi.waitFor(() => expect(a.calls).toHaveLength(2))
  a.runner.pause()
  await first
  const card = a.card()
  const steps = JSON.parse(card.checkpoint!.plan)
  change(steps[1])
  a.db.tasks.record(
    { ...card, checkpoint: { plan: JSON.stringify(steps), active: false } },
    'Plan einer älteren Version',
  )
  if (fits) {
    await a.run('resume')
    expect(a.card().outputs?.map((o) => o.line)).toEqual(['A', 'B'])
    expect(a.calls).toHaveLength(3)
  } else {
    await expect(a.run('resume')).rejects.toThrow('Kein passender Checkpoint')
    expect(a.calls).toHaveLength(2)
  }
})
