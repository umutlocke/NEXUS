import { it, expect, afterEach, vi } from 'vitest'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
import { plan } from '../shared/plan'
import type { Invoke } from '../core/harness'
let db: History
afterEach(() => db.close())
function setup(invoke: Invoke = async () => 'OK', approve = () => true) {
  db = new History(':memory:')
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
      form: { title: 'Projekt', subtasks: 'Design entwickeln\nTests planen', ...extra },
    })
  const action = (task: ReturnType<typeof create>) => ({
    type: 'start' as const,
    id: task.id,
    version: task.version,
    plan: JSON.stringify(plan(task, db.team.list(), () => true)),
  })
  return { runner, action, ids, create }
}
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
