import { it, expect, afterEach, vi } from 'vitest'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
import { plan } from '../shared/plan'
import type { Invoke } from '../core/harness'
let db: History
afterEach(() => db.close())
function setup(invoke: Invoke = async () => 'OK', approve = () => true, path = ':memory:') {
  db = new History(path)
  const ids = ['Design', 'Tests'].map((name) => {
    const position = db.team.save({
      type: 'position',
      name,
      unit: null,
      policy: { online: 'ask', review: 'ask', contact: 'ask', context: 'ask' },
    })
    return db.team.save({
      type: 'agent',
      name,
      position,
      provider: 'codex',
      model: '',
      instructions: '',
    }) as string
  })
  const runner = new TaskRunner(
    db,
    invoke,
    () => {},
    approve,
    () => true,
  )
  const create = (extra = {}) =>
    db.tasks.save({
      form: {
        title: 'Projekt',
        criteria: 'Prüfbar',
        subtasks: 'Design entwickeln\nTests planen',
        ...extra,
      },
    })
  const action = (task: ReturnType<typeof create>) => ({
    type: 'start' as const,
    id: task.id,
    version: task.version,
    plan: JSON.stringify(plan(task, db.team.list(), () => true)),
  })
  return { runner, action, ids, create }
}
it('pauses at a global limit without charging the blocked step and resumes after clearing it', async () => {
  const { runner, action, create } = setup()
  const a = create()
  const rule = { scope: 'all', hours: 24, calls: 1, tokens: 0, usd: 0 } as const
  db.usage.save(rule)
  await runner.start(action(a))
  const paused = db.tasks.get(a.id)
  expect(paused.checkpoint?.active).toBe(false)
  expect(paused.meter?.calls).toBe(1)
  expect(db.usage.totals().calls).toBe(1)
  db.usage.save({ ...rule, calls: 0 })
  await runner.start({ ...action(paused), type: 'resume' })
  expect(db.tasks.get(a.id).readyForApproval).toBe(true)
  expect(db.usage.totals().calls).toBe(2)
})
it('delegiert passende Schritte und sendet keine Artefakte', async () => {
  const invoke = vi.fn(async () => 'Ergebnis')
  const { runner, action, create, ids } = setup(invoke)
  const task = create({ artifacts: 'privat' })
  await runner.start(action(task))
  const saved = db.tasks.get(task.id)
  expect(saved.outputs?.map((o) => o.id)).toEqual(ids)
  expect(saved.state).toBe('Wartet auf Benutzer')
  expect(JSON.stringify(invoke.mock.calls)).not.toContain('privat')
})
it('verhindert geänderte Auswahl und verweigerte Freigaben vor dem ersten Aufruf', async () => {
  const invoke = vi.fn(async () => 'OK')
  const { runner, action, create } = setup(invoke, () => false)
  const a = action(create())
  await expect(runner.start({ ...a, plan: '' })).rejects.toThrow(/Besetzung/)
  await expect(runner.start(a)).rejects.toThrow(/abgelehnt/)
  expect(invoke).not.toHaveBeenCalled()
})
it('ignoriert verspätete Ergebnisse nach Stopp', async () => {
  const { runner, action, create } = setup()
  const a = action(create())
  const done = runner.start(a)
  runner.stop()
  await done
  expect(db.tasks.get(a.id)).toMatchObject({ state: 'Abgebrochen', outputs: [] })
  expect(runner.active).toBeNull()
})
it('blockiert Zyklen, offene Voraussetzungen und vorzeitigen Abschluss', async () => {
  const { runner, action, create } = setup()
  const a = create(),
    b = create({ depends: [a.id] })
  const form = { title: 'Plan', depends: [b.id] }
  expect(() => db.tasks.save({ id: a.id, version: 1, form })).toThrow(/Zyklisch/)
  await expect(runner.start(action(b))).rejects.toThrow(/Zuerst/)
  expect(() =>
    create({ ...form, state: 'Abgeschlossen', criteria: 'gut', accepted: true, result: 'OK' }),
  ).toThrow(/Zuerst/)
})
it('lässt ein anderes Profil die Beiträge prüfen und entwertet veränderte Ergebnisse', async () => {
  const invoke = vi.fn(async (_p: string, prompt: string) =>
    prompt.includes('Beiträge') ? 'Geprüft' : 'Entwurf',
  )
  const { runner, action, create, ids } = setup(invoke)
  const a = create({ reviewer: ids[1] })
  await runner.start(action(a))
  const saved = db.tasks.get(a.id)
  expect(saved.reviewed).toBe(true)
  expect(JSON.parse(invoke.mock.calls[2][1]).beitraege).toHaveLength(2)
  expect(() =>
    db.tasks.save({
      id: a.id,
      version: saved.version,
      form: {
        title: a.title,
        reviewer: ids[1],
        state: 'Abgeschlossen',
        result: 'ersetzt',
        accepted: true,
        criteria: 'Test',
      },
    }),
  ).toThrow(/Review/)
})
it('prüft Review-Rechte vor dem ersten Schritt', async () => {
  const invoke = vi.fn(async () => 'OK')
  const { runner, action, create, ids } = setup(invoke)
  const role = db.team.list().positions[0]
  db.team.save({ type: 'position', ...role, policy: { ...role.policy, context: 'deny' } })
  await expect(runner.start(action(create({ reviewer: ids[1] })))).rejects.toThrow(/gesperrt/)
  expect(invoke).not.toHaveBeenCalled()
})
import { usage, limit, empty } from '../core/meter'
it('liest Verbrauch ohne doppelte Cache-Zählung und ohne erfundene Kosten', () => {
  expect(
    usage(
      'codex',
      JSON.stringify({
        type: 'turn.completed',
        usage: { input_tokens: 10, cached_input_tokens: 8, output_tokens: 3 },
      }),
    ),
  ).toEqual({ tokens: 13 })
  expect(
    usage(
      'claude',
      JSON.stringify({
        type: 'result',
        usage: {
          input_tokens: 1,
          output_tokens: 2,
          cache_creation_input_tokens: 5,
          cache_read_input_tokens: 4,
        },
        total_cost_usd: 0.03,
      }),
    ),
  ).toEqual({ tokens: 12, usd: 0.03 })
  expect(usage('claude', 'kaputt')).toEqual({})
  const { create } = setup()
  expect(limit(create({ usd: 1 }), { ...empty(), usd: 1 })).toMatch(/Kostenlimit/)
})
it.each([{ tokens: 10 }, { calls: 1 }])(
  'pausiert vor dem nächsten Schritt bei %o',
  async (bounds) => {
    const { runner, action, create } = setup(async (_p, _q, _s, _f, _m, report) => {
      report?.({ tokens: 11 })
      return 'Text'
    })
    const a = action(create(bounds))
    await runner.start(a)
    expect(db.tasks.get(a.id).meter).toMatchObject({ calls: 1, tokens: 11 })
    expect(db.tasks.get(a.id).events.at(-1)?.text).toMatch(/Pausiert/)
  },
)
it('blockiert nicht messbare Kosten und pausiert bei fehlenden Tokenwerten', async () => {
  const { runner, action, create } = setup()
  await expect(runner.start(action(create({ usd: 1 })))).rejects.toThrow(/Claude/)
  const a = action(create({ tokens: 100 }))
  await runner.start(a)
  expect(db.tasks.get(a.id).events.at(-1)?.text).toMatch(/unbekannt/)
})
it('bricht einen laufenden Prozess am Zeitlimit ab', async () => {
  const { runner, action, create } = setup(
    async (_p, _q, s) =>
      new Promise((_, reject) => s.addEventListener('abort', () => reject(Error('timeout')))),
  )
  const a = action(create({ seconds: 1 }))
  await runner.start(a)
  expect(db.tasks.get(a.id).events.at(-1)?.text).toMatch(/Zeitlimit/)
})
import { fields } from '../shared/tasks'
it('sperrt direkte Freigaben und protokolliert geprüfte Abnahmen nur einmal', async () => {
  const { runner, action, create } = setup()
  const a = action(create())
  await runner.start(a)
  const task = db.tasks.get(a.id)
  const base = { id: a.id, version: task.version }
  expect(() =>
    db.tasks.save({ ...base, form: { ...fields(task), accepted: true, state: 'Abgeschlossen' } }),
  ).toThrow(/separat/)
  const decision = { ...base, choice: 'Freigeben', confirmed: true, note: 'Geprüft' }
  expect(() => db.tasks.decide({ ...decision, confirmed: false })).toThrow(/Kriterien/)
  expect(db.tasks.decide(decision)).toMatchObject({
    progress: 100,
    accepted: true,
    state: 'Abgeschlossen',
  })
  expect(() => db.tasks.decide(decision)).toThrow(/aktuelle/)
})
it.each(['Ablehnen', 'Überarbeiten'])(
  'hält bei Klärungsbedarf an und erlaubt %s',
  async (choice) => {
    const invoke = vi.fn(async () => 'KLÄRUNG: Welche Farbe?')
    const { runner, action, create } = setup(invoke)
    const a = action(create())
    await runner.start(a)
    expect(invoke).toHaveBeenCalledTimes(1)
    const d = {
      id: a.id,
      version: db.tasks.get(a.id).version,
      choice,
      confirmed: true,
      note: 'Blau',
    }
    expect(() => db.tasks.decide({ ...d, choice: 'Freigeben' })).toThrow(/Kriterien/)
    expect(db.tasks.decide(d).state).toBe(choice === 'Ablehnen' ? 'Abgebrochen' : 'Geplant')
  },
)
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
it('führt nach Pause nur den offenen Schritt aus und behält die Aufrufzahl', async () => {
  const invoke = vi.fn(async () => 'Text')
  const { runner, action, create } = setup(invoke)
  const a = action(create())
  const second = Promise.withResolvers<void>()
  invoke
    .mockImplementationOnce(async () => 'Text')
    .mockImplementationOnce(async () => {
      second.resolve()
      return 'Text'
    })
  const pending = runner.start(a)
  await second.promise
  runner.pause()
  await pending
  const paused = db.tasks.get(a.id)
  expect(paused.checkpoint?.active).toBe(false)
  expect(paused.outputs).toHaveLength(1)
  await runner.start({ ...action(paused), type: 'resume' })
  const done = db.tasks.get(a.id)
  expect(done.outputs).toHaveLength(2)
  expect(done.meter?.calls).toBe(3)
  expect(db.usage.recent().map((r) => r.state)).toEqual(['beendet', 'abgebrochen', 'beendet'])
  expect(done.checkpoint).toBeUndefined()
  expect(done.readyForApproval).toBe(true)
})
it('setzt nach Budgetpause nur mit ausreichend Restbudget fort', async () => {
  const { runner, create, action } = setup()
  const a = action(create({ calls: 1 }))
  await runner.start(a)
  const paused = db.tasks.get(a.id)
  await expect(runner.start({ ...action(paused), type: 'resume' })).rejects.toThrow(/Aufruflimit/)
  const raised = db.tasks.save({
    id: a.id,
    version: paused.version,
    form: { ...fields(paused), calls: 2 },
  })
  await runner.start({ ...action(raised), type: 'resume' })
  expect(db.tasks.get(a.id).meter?.calls).toBe(2)
})
it('setzt veraltete Pläne nach geänderter Rolle oder Beschreibung nicht fort', async () => {
  const { runner, create, action } = setup()
  const a = action(create())
  const pending = runner.start(a)
  runner.pause()
  await pending
  const t = db.tasks.get(a.id)
  const role = db.team.list().positions[0]
  db.team.save({ type: 'position', ...role, policy: { ...role.policy, online: 'allow' } })
  await expect(runner.start({ ...action(t), type: 'resume' })).rejects.toThrow(/Checkpoint/)
  const saved = db.tasks.save({
    id: t.id,
    version: t.version,
    form: { ...fields(t), description: 'Neu' },
  })
  expect(saved.checkpoint).toBeUndefined()
})
it('stellt einen verwaisten Lauf ohne automatische Anfrage wieder her', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'nexus-resume-')), 'db')
  const { create, action } = setup(undefined, undefined, path)
  const t = create(),
    a = action(t)
  db.tasks.record(
    {
      ...t,
      state: 'Wartet auf Agent',
      checkpoint: { plan: a.plan, active: true, inFlight: Date.now() },
      meter: { ...empty(), calls: 1 },
    },
    'Anfrage',
  )
  db.close()
  db = new History(path)
  const paused = db.tasks.get(t.id)
  expect(paused.state).toBe('Wartet auf Benutzer')
  expect(paused.meter?.tokens).toBeUndefined()
  expect(paused.checkpoint?.active).toBe(false)
  const invoke = vi.fn(async () => 'Text')
  const runner = new TaskRunner(
    db,
    invoke,
    () => {},
    () => true,
    () => true,
  )
  expect(invoke).not.toHaveBeenCalled()
  await runner.start({ ...action(paused), type: 'resume' })
  expect(invoke).toHaveBeenCalledTimes(2)
})
it('pausiert beim Notstopp fortsetzbar und startet keinen weiteren Schritt', async () => {
  let stopped = false
  const invoke = vi.fn<Invoke>(async (_p, _t, signal) => {
    if (stopped) return 'Ergebnis'
    return new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(Error('Ende')), { once: true }),
    )
  })
  const { runner, action, create } = setup(invoke)
  const a = action(create())
  const done = runner.start(a)
  await vi.waitFor(() => expect(invoke).toHaveBeenCalled())
  runner.pause('halt')
  await done
  const task = db.tasks.get(a.id)
  expect(task).toMatchObject({ state: 'Wartet auf Benutzer', checkpoint: { active: false } })
  expect(JSON.stringify(task.events)).toContain('Notstopp')
  expect(invoke).toHaveBeenCalledTimes(1)
  stopped = true
  await runner.start({ ...action(task), type: 'resume' })
  expect(db.tasks.get(a.id).readyForApproval).toBe(true)
})
