import { it, expect, afterEach, vi } from 'vitest'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
import { plan } from '../shared/plan'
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
