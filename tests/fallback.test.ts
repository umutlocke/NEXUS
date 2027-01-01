import { it, expect, afterEach, vi } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
import { Tasks } from '../core/tasks'
import { plan } from '../shared/plan'
import type { Task } from '../shared/tasks'
import type { Invoke } from '../core/harness'

let db: History
afterEach(() => db.close())
function setup(invoke: Invoke, offline = false) {
  db = new History(':memory:')
  const position = db.team.save({
    type: 'position',
    name: 'Team',
    unit: null,
    policy: {
      online: 'allow',
      delegation: 'allow',
      review: 'allow',
      contact: 'allow',
      context: 'allow',
    },
  })
  const pool = (['ollama', 'codex', 'claude'] as const).map((provider) => ({
    id: db.team.save({
      type: 'agent',
      provider,
      name: provider,
      position,
      model: 'mini',
      instructions: '',
    }),
    tier: 'low' as const,
    effort: false,
  }))
  const routing = { localOnly: false, pool, fallback: pool[1].id }
  const task = db.tasks.save({
    form: { title: 'Antwort', criteria: 'Kurz', owner: pool[0].id, routing },
  })
  const ready = (p: string) => !offline || p !== 'ollama'
  const approve = vi.fn((_q: string[]) => true)
  const runner = new TaskRunner(db, invoke, () => {}, approve, ready)
  const current = () => db.tasks.get(task.id)
  const start = (type: 'start' | 'resume' = 'start') =>
    runner.start({
      id: task.id,
      type,
      version: current().version,
      plan: JSON.stringify(plan(current(), db.team.list(), ready)),
    })
  return { task, approve, current, start, pool, routing }
}
it('ersetzt ein vorab nicht erreichbares Profil erst nach Freigabe', async () => {
  const invoke = vi.fn(async () => 'OK')
  const { start, approve, current } = setup(invoke, true)
  approve.mockReturnValueOnce(false)
  await expect(start()).rejects.toThrow('Freigabe')
  expect(invoke).not.toHaveBeenCalled()
  await start()
  expect(approve.mock.calls[0][0].join(' ')).toContain('Ersatz jetzt einsetzen')
  expect(invoke).toHaveBeenCalledTimes(1)
  expect(current().outputs?.[0].name).toBe('codex')
})
it.each(['Timeout', '429 quota', 'Verbindung getrennt'])(
  'pausiert nach %s ohne blinde Wiederholung',
  async (message) => {
    const calls: string[] = []
    const { start, current, approve } = setup(async (p) => {
      calls.push(p)
      if (p === 'ollama') throw Error(message)
      return 'OK'
    })
    await start()
    expect(calls).toEqual(['ollama'])
    expect(current().checkpoint?.outage).toBeTruthy()
    approve.mockReturnValueOnce(false)
    await expect(start('resume')).rejects.toThrow('Freigabe')
    expect(calls).toEqual(['ollama'])
    await start('resume')
    expect(calls).toEqual(['ollama', 'codex'])
    expect(current().meter?.calls).toBe(2)
    expect(current().outputs?.[0].name).toBe('codex')
    expect(approve.mock.calls.some(([q]) => q.join(' ').includes('Verbrauch möglich'))).toBe(true)
  },
)
it('verhindert Umgehung von Freigabeliste, lokaler Grenze, Rollen und Kostenlimit', () => {
  const { task, pool, routing } = setup(async () => 'OK')
  for (const change of [
    { routing: { ...routing, localOnly: true } },
    { routing: { ...routing, pool: [] } },
    { reviewer: pool[1].id },
    { owner: pool[1].id },
    { usd: 1 },
  ]) {
    expect(() => plan({ ...task, ...change }, db.team.list(), () => true)).toThrow()
  }
  const team = db.team.list()
  team.positions[0].policy.delegation = 'deny'
  expect(() => plan(task, team, () => true)).toThrow('Delegation')
})
it('nutzt die Reserve nie zur fachlichen Hochstufung', () => {
  const { task, pool, routing } = setup(async () => 'OK')
  const steps = plan(
    {
      ...task,
      owner: '',
      reviewer: pool[2].id,
      routing: {
        ...routing,
        vote: 'switch',
        pool: pool.map((x) => ({ ...x, tier: x.id === pool[1].id ? 'high' : 'low' })),
      },
    },
    db.team.list(),
    () => true,
  )
  expect(steps[0].agent.provider).toBe('ollama')
  expect(steps[0].alternative).toBeUndefined()
  expect(steps[1].fallback).toBeUndefined()
})

it('plant bei automatischer Auswahl nur bei Ausfall aller Arbeitsprofile die Reserve', () => {
  const { task } = setup(async () => 'OK')
  const auto = { ...task, owner: '' }
  const offline = plan(auto, db.team.list(), (p) => p === 'codex')
  expect(offline[0].offline).toBe(true)
  expect(offline[0].fallback?.agent.provider).toBe('codex')
  const online = plan(auto, db.team.list(), (p) => p !== 'ollama')
  expect(online[0].agent.provider).toBe('claude')
  expect(online[0].offline).toBeUndefined()
})
it('verhindert nach einer fehlgeschlagenen Reserve die stille Rückkehr zum Erstmodell', async () => {
  const calls: string[] = []
  const { start, current } = setup(async (p) => {
    calls.push(p)
    throw Error('Timeout')
  })
  await start()
  await start('resume')
  expect(current().checkpoint?.outage).toBe('Zeitüberschreitung')
  expect(calls).toEqual(['ollama', 'codex'])
})
it('übergibt nur den offenen Schritt und zählt alle bisherigen Versuche', async () => {
  const calls: string[] = []
  const { task, current, start } = setup(async (p) => {
    calls.push(p)
    if (calls.length === 2) throw Error('429')
    return 'Beitrag'
  })
  db.tasks.save({
    id: task.id,
    version: task.version,
    form: { ...requireFields(task), subtasks: 'A\nB\nC' },
  })
  await start()
  expect(current().outputs).toHaveLength(1)
  await start('resume')
  expect(calls).toEqual(['ollama', 'ollama', 'codex', 'ollama'])
  expect(current().outputs?.map((s) => s.line)).toEqual(['A', 'B', 'C'])
  expect(current().meter?.calls).toBe(4)
})
import { fields as requireFields } from '../shared/tasks'
import { LocalTimeoutError } from '../core/local-timeouts'
it('bleibt nach einem Notstopp im Ersatzlauf beim Ausfallprofil', async () => {
  const calls: string[] = []
  const { start, current, approve } = setup(async (p, _prompt, signal) => {
    calls.push(p)
    if (calls.length === 1) throw Error('Timeout')
    if (calls.length === 2)
      await new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(Error('beendet')), { once: true }),
      )
    return 'OK'
  })
  await start()
  const second = start('resume')
  await vi.waitFor(() => expect(calls).toEqual(['ollama', 'codex']))
  db.queue.halt()
  await second
  expect(current().checkpoint?.outage).toBe('Zeitüberschreitung')
  db.queue.release()
  approve.mockClear()
  await start('resume')
  expect(approve.mock.calls[0][0].join(' ')).toContain('Ersatz jetzt einsetzen')
  expect(calls).toEqual(['ollama', 'codex', 'codex'])
  expect(current().outputs?.[0].name).toBe('codex')
})
it.each(['discovery', 'connect', 'first-content', 'idle', 'total'] as const)(
  'erkennt das Zeitlimit lokaler Modelle in der Phase %s als Zeitüberschreitung',
  async (stage) => {
    const { start, current } = setup(async () => {
      throw new LocalTimeoutError(stage, 1000)
    })
    await start()
    expect(current().checkpoint?.outage).toBe('Zeitüberschreitung')
  },
)
it('wiederholt mit Ausfallprofil auch lokale Aufrufe nicht von selbst und verbucht jeden Versuch', async () => {
  const calls: string[] = []
  const { start, current } = setup(async (p) => {
    calls.push(p)
    if (p === 'ollama') throw Error('Timeout')
    return 'OK'
  })
  db.queue.configure({ ...db.queue.settings(), retries: 2 })
  await start()
  expect(calls).toEqual(['ollama'])
  await start('resume')
  expect(calls).toEqual(['ollama', 'codex'])
  const booked = db.inspect((x) => x.prepare('SELECT provider,item FROM model_calls').all())
  expect(booked.map((r) => r.provider)).toEqual(['ollama', 'codex'])
  expect(booked.every((r) => r.item === current().id)).toBe(true)
})
it('behält das Ausfallprofil, wenn NEXUS im Ersatzlauf unerwartet endet', async () => {
  const calls: string[] = []
  let crashed: Task | undefined
  const { start, current, approve, task } = setup(async (p) => {
    calls.push(p)
    if (calls.length === 1) throw Error('Timeout')
    crashed ??= db.tasks.get(task.id)
    return 'OK'
  })
  await start()
  await start('resume')
  expect(crashed?.checkpoint).toMatchObject({ active: true, outage: 'Zeitüberschreitung' })
  // What the next start finds after a crash: the row as it was during the call.
  const file = new DatabaseSync(':memory:')
  file.exec('CREATE TABLE tasks(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)')
  file
    .prepare('INSERT INTO tasks VALUES(?,?,?)')
    .run(task.id, crashed!.version, JSON.stringify(crashed))
  const found = new Tasks(file).get(task.id)
  expect(found.state).toBe('Wartet auf Benutzer')
  expect(found.checkpoint).toMatchObject({ active: false, outage: 'Zeitüberschreitung' })
  expect(found.checkpoint?.inFlight).toBeUndefined()
  file.close()
  expect(approve).toHaveBeenCalled()
  expect(current().checkpoint?.outage).toBeUndefined()
})
