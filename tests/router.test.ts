import { it, expect, afterEach, vi } from 'vitest'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
import { catalog } from '../core/skills'
import { plan } from '../shared/plan'
import { calculation, decision, demand, proposal } from '../shared/router'
import { taskForm, fields } from '../shared/tasks'
import type { Invoke } from '../core/harness'

const ok = { ready: true, effort: true, label: 'Test', version: '1' }
const runtime = {
  ...catalog('skills'),
  providers: {
    codex: ok,
    claude: ok,
    ollama: { ...ok, models: [{ name: 'mini', levels: [false, true] }] },
    studio: ok,
  },
}
let db: History
afterEach(() => db?.close())
function setup(invoke: Invoke = async () => 'OK') {
  db = new History(':memory:')
  const position = db.team.save({
    type: 'position',
    name: 'Test',
    unit: null,
    policy: {
      online: 'allow',
      review: 'allow',
      contact: 'allow',
      context: 'allow',
      delegation: 'allow',
    },
  })
  const pool = (['ollama', 'codex', 'claude'] as const).map((provider, i) => ({
    id: db.team.save({
      type: 'agent',
      position,
      name: provider,
      provider,
      model: i ? 'large' : 'mini',
      instructions: '',
    }) as string,
    tier: ['low', 'medium', 'high'][i],
    effort: true,
  }))
  const runner = new TaskRunner(
    db,
    invoke,
    () => {},
    () => true,
    () => true,
    runtime,
  )
  const create = (extra = {}) =>
    db.tasks.save({
      form: {
        title: 'Projekt',
        criteria: 'Abnahme',
        routing: { localOnly: false, pool },
        ...extra,
      },
    })
  const steps = (task: ReturnType<typeof create>) => plan(task, db.team.list(), () => true, runtime)
  const start = (task: ReturnType<typeof create>, type: 'start' | 'resume' = 'start') =>
    runner.start({ id: task.id, type, version: task.version, plan: JSON.stringify(steps(task)) })
  return { create, pool, start, steps }
}
it('bindet Abstimmung und Ersatzmodell an Vorschau, lokale Grenze und feste Zuständigkeit', () => {
  const { create, pool, steps } = setup()
  const routing = { localOnly: false, pool, vote: 'switch' }
  const t = create({ routing, reviewer: pool[2].id })
  expect(steps(t).map((s) => s.alternative?.agent.id)).toEqual([pool[1].id, undefined])
  expect(steps({ ...t, owner: pool[0].id })[0].alternative).toBeUndefined()
  expect(steps({ ...t, routing: { ...t.routing!, vote: 'level' } })[0].alternative).toBeUndefined()
  expect(() => steps({ ...t, reviewer: '' })).toThrow(/Prüfprofil/)
  expect(() => steps({ ...t, routing: { ...t.routing!, localOnly: true } })).toThrow()
  db.team.save({ type: 'state', id: pool[1].id, state: 'inactive' })
  expect(steps(t)[0].alternative).toBeUndefined()
})
it('verlangt eine begründete Stimme ohne zusätzliche Felder', () => {
  expect(decision('{"nexus":"approve","reason":"zu komplex"}')?.nexus).toBe('approve')
  for (const text of [
    'ja',
    '{"nexus":"approve","reason":" "}',
    '{"nexus":"approve","reason":"x","id":"y"}',
  ])
    expect(decision(text)).toBeUndefined()
})
const raise = '{"nexus":"raise","reason":"Konflikt"}'
const approve = '{"nexus":"approve","reason":"Mehr Leistung nötig"}'
it('führt nach zwei Limitpausen nur die genehmigte Alternative und Abschlussprüfung aus', async () => {
  const log: string[] = []
  const { create, pool, start } = setup(async (p, q) => {
    log.push(p)
    if (log.length === 2) expect(JSON.parse(q)).toMatchObject({ antrag: 'Konflikt', ziel: 'codex' })
    if (log.length === 3) expect(JSON.parse(q).stufenwechsel).toBeUndefined()
    return [raise, approve, 'Beitrag', 'Geprüft'][log.length - 1]
  })
  const task = create({
    routing: { localOnly: false, pool, vote: 'switch' },
    reviewer: pool[2].id,
    calls: 1,
  })
  await start(task)
  for (const calls of [2, 4]) {
    const t = db.tasks.get(task.id)
    expect(t.meter?.calls).toBe(calls === 2 ? 1 : 2)
    expect(t.checkpoint?.active).toBe(false)
    await start(
      db.tasks.save({ id: t.id, version: t.version, form: { ...fields(t), calls } }),
      'resume',
    )
  }
  expect(log).toEqual(['ollama', 'claude', 'codex', 'claude'])
  expect(
    db.usage
      .recent()
      .reverse()
      .map((r) => r.source),
  ).toEqual(['Aufgabe', 'Abstimmung', 'Erhöhung', 'Review'])
  const done = db.tasks.get(task.id)
  expect(done.outputs?.map((x) => x.name)).toEqual(['codex', 'claude'])
  expect(done.readyForApproval).toBe(true)
  expect(done.result).not.toContain('Konflikt')
})
it.each(['nein', '{"nexus":"decline","reason":"nicht nötig"}'])(
  'stoppt bei fehlender Zustimmung %s',
  async (response) => {
    const invoke = vi.fn().mockResolvedValueOnce(raise).mockResolvedValueOnce(response)
    const { create, pool, start } = setup(invoke)
    const t = create({ routing: { localOnly: false, pool, vote: 'switch' }, reviewer: pool[2].id })
    await start(t)
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(db.tasks.get(t.id).question).toContain('nicht bestätigt')
  },
)
it('bleibt bei festem Profil und verhindert weitere Runden', async () => {
  const levels: unknown[] = []
  const { create, pool, start } = setup(async (p, q, s, v, m, u, level) => {
    levels.push(level)
    return levels.length === 2 ? approve : raise
  })
  const t = create({
    routing: { localOnly: false, pool, vote: 'switch' },
    owner: pool[1].id,
    reviewer: pool[2].id,
  })
  await start(t)
  expect(levels).toEqual(['low', 'high', 'medium'])
  expect(db.tasks.get(t.id).question).toContain('Konflikt')
})
it('stoppt bei geänderter Alternative zwischen Zustimmung und Fortsetzung', async () => {
  const invoke = vi.fn().mockResolvedValueOnce(raise).mockResolvedValueOnce(approve)
  const { create, pool, start } = setup(invoke)
  const task = create({
    routing: { localOnly: false, pool, vote: 'switch' },
    reviewer: pool[2].id,
    calls: 2,
  })
  await start(task)
  const saved = db.tasks.get(task.id)
  expect(saved.retryStep).toBe(0)
  db.team.save({ type: 'state', id: pool[1].id, state: 'inactive' })
  const next = db.tasks.save({
    id: task.id,
    version: saved.version,
    form: { ...fields(saved), calls: 4 },
  })
  await expect(start(next, 'resume')).rejects.toThrow(/Checkpoint/)
  expect(invoke).toHaveBeenCalledTimes(2)
})
it('verwirft die gespeicherte Automatik und den Checkpoint beim Abschalten', async () => {
  const { create, pool, start } = setup(async () => raise)
  const t = create({
    routing: { localOnly: false, pool, vote: 'switch' },
    reviewer: pool[2].id,
    calls: 1,
  })
  await start(t)
  const paused = db.tasks.get(t.id)
  const form = fields(paused)
  delete form.routing
  db.tasks.save({ id: t.id, version: paused.version, form })
  expect(db.tasks.get(t.id).routing).toBeUndefined()
  expect(db.tasks.get(t.id).checkpoint).toBeUndefined()
})
it('pausiert vor der Stimme bei unbekanntem Tokenverbrauch', async () => {
  const invoke = vi.fn(async () => raise)
  const { create, pool, start } = setup(invoke)
  const t = create({
    routing: { localOnly: false, pool, vote: 'level' },
    reviewer: pool[2].id,
    tokens: 300,
  })
  await start(t)
  expect(db.tasks.get(t.id).pendingVote).toBe('Konflikt')
  expect(db.tasks.get(t.id).events.some((e) => e.text.includes('Tokenverbrauch unbekannt'))).toBe(
    true,
  )
  expect(invoke).toHaveBeenCalledTimes(1)
})
it('berechnet reine Grundrechenarten ohne Modell oder Netz', async () => {
  const invoke = vi.fn(async () => 'niemals')
  const { create, start } = setup(invoke)
  const task = create({ title: 'Was ist 17 × 24?', routing: { localOnly: true, pool: [] } })
  await start(task)
  expect(db.tasks.get(task.id)).toMatchObject({
    result: '408',
    meter: { calls: 0 },
    readyForApproval: true,
  })
  expect(invoke).not.toHaveBeenCalled()
  for (const title of ['1+2+3', '17*24 bitte erklären', '2+2; ls'])
    expect(calculation(taskForm.parse({ title, routing: task.routing }), runtime)).toBeUndefined()
  expect(() => calculation({ ...task, title: '2 / 0' }, runtime)).toThrow()
})
it('wechselt pro Schritt und respektiert feste Profile sowie lokale Grenzen', () => {
  const { steps, create, pool } = setup()
  const t = create({ subtasks: 'Code prüfen\nArchitektur prüfen\nKurz zusammenfassen' })
  expect(steps(t).map((s) => [s.agent.provider, s.route?.level])).toEqual([
    ['codex', 'medium'],
    ['claude', 'high'],
    ['ollama', false],
  ])
  expect(steps({ ...t, owner: pool[1].id }).every((s) => s.agent.id === pool[1].id)).toBe(true)
  expect(() =>
    steps({ ...t, routing: { ...t.routing!, localOnly: true }, reviewer: pool[1].id }),
  ).toThrow()
  expect(() => steps({ ...t, routing: { pool: [], localOnly: true } })).toThrow()
  db.team.save({ type: 'state', id: pool[0].id, state: 'inactive' })
  expect(() => steps({ ...t, routing: { ...t.routing!, localOnly: true } })).toThrow()
})
it('prüft Limits vor Eskalation und führt sie nach Fortsetzen höchstens einmal aus', async () => {
  const levels: unknown[] = []
  const { create, start } = setup(async (_p, _q, _s, _v, _m, report, level) => {
    levels.push(level)
    report?.({ tokens: 2 })
    return JSON.stringify({ nexus: 'raise', reason: 'Konflikt' })
  })
  const t = create({ title: 'Code prüfen', calls: 1 })
  await start(t)
  const paused = db.tasks.get(t.id)
  expect(paused.meter?.calls).toBe(1)
  const next = db.tasks.save({
    id: t.id,
    version: paused.version,
    form: { ...fields(paused), calls: 3 },
  })
  await start(next, 'resume')
  expect(levels).toEqual(['medium', 'high'])
  expect(db.tasks.get(t.id)).toMatchObject({
    question: 'KLÄRUNG: Konflikt',
    meter: { calls: 2, tokens: 4 },
  })
  expect(proposal('{"nexus":"raise","reason":"x","provider":"extern"}')).toBeUndefined()
})

it('bezieht Titel, Kriterien und Skill-Umfang je Schritt ein', () => {
  const { create, steps } = setup()
  expect(
    steps(create({ title: 'Sicherheitskonzept', subtasks: 'Kurz zusammenfassen' }))[0].agent
      .provider,
  ).toBe('claude')
  expect(steps(create({ criteria: 'A'.repeat(650) }))[0].agent.provider).toBe('codex')
  const skill = { ...runtime.skills[0], body: 'X'.repeat(3100) }
  const task = create({ skillIds: [skill.id] })
  const step = plan(task, db.team.list(), () => true, { ...runtime, skills: [skill] })[0]
  expect(step.agent.provider).toBe('claude')
  expect(step.route?.reason).toContain('Großer Kontext')
  expect(step.route?.reason).not.toContain('XXXX')
})
it('bevorzugt bei gleicher Passung lokal, danach nachvollziehbaren Verbrauch', () => {
  const { create, pool, steps } = setup()
  const routing = { localOnly: false, pool: pool.map((x) => ({ ...x, tier: 'low' })) }
  const task = create({ routing })
  const team = db.team.list()
  team.agents.reverse()
  expect(plan(task, team, () => true, runtime)[0].agent.provider).toBe('ollama')
  expect(plan(task, team, (p) => p !== 'ollama', runtime)[0].agent.provider).toBe('claude')
  expect(steps({ ...task, usd: 1 })[0].agent.provider).toBe('claude')
  expect(() => steps({ ...task, usd: 1, routing: { ...task.routing!, localOnly: true } })).toThrow()
  expect(steps({ ...task, owner: pool[1].id })[0].route?.reason).toContain('Kosten unbekannt')
})
it('lässt reine Direktanbieter auch bei scheinbarer Verfügbarkeit aus dem Board', () => {
  const { create, pool } = setup()
  const task = create({ owner: pool[0].id })
  const team = db.team.list()
  team.agents.find((a) => a.id === pool[0].id)!.provider = 'openai'
  expect(() => plan(task, team, () => true)).toThrow(/zulässiges Profil/)
})
it('plant Reviews nur mit zulässigen Rollen', () => {
  const { create, pool } = setup()
  const task = create({ reviewer: pool[2].id })
  const team = db.team.list()
  team.positions[0].policy.contact = 'deny'
  expect(() => plan(task, team, () => true, runtime)).toThrow(/zulässiges Profil/)
})
it('wählt auch dann ein Modell, wenn mehr als fünf Skills zur Aufgabe passen', () => {
  const { pool } = setup()
  const [sample] = runtime.skills
  const skills = Array.from({ length: 8 }, (_, i) => ({
    ...sample,
    id: 'passend-' + i,
    keywords: ['bericht'],
    body: 'x'.repeat(100),
  }))
  const form = (extra = {}) =>
    taskForm.parse({
      title: 'Bericht schreiben',
      criteria: 'Fertig',
      suggest: true,
      routing: { localOnly: false, pool },
      ...extra,
    })
  const demandOf = (extra = {}) => demand(form(extra), 'Bericht', false, { ...runtime, skills })
  const text = 'Bericht schreiben Bericht  Fertig'.length
  expect(demandOf().size).toBe(text + 500)
  expect(demandOf({ skillExclusions: skills.slice(1).map((s) => s.id) }).size).toBe(text + 100)
  expect(() => demandOf({ skillIds: ['fehlt'] })).toThrow('Skill fehlt')
  const steps = plan(form(), db.team.list(), () => true, { ...runtime, skills })
  expect(steps[0].skills?.length ?? 0).toBeLessThanOrEqual(5)
})
