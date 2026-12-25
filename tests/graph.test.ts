import { it, expect, beforeEach, afterEach } from 'vitest'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
import { plan } from '../shared/plan'
let db: History
beforeEach(() => {
  db = new History(':memory:')
})
afterEach(() => db.close())
function team() {
  const position = db.team.save({
    type: 'position',
    name: 'Planung',
    unit: null,
    policy: { online: 'allow', contact: 'allow', context: 'allow', review: 'allow' },
  })
  for (const name of ['Alpha', 'Beta'])
    db.team.save({
      type: 'agent',
      position,
      name,
      provider: 'codex',
      instructions: 'Privater Hinweis',
      model: '',
    })
  return db.team.list().agents
}
it('liest nur tatsächliche Adressaten und ändert die Queue nicht', () => {
  const [a, b] = team()
  const room = db.bus.create('Plan', [a, b])
  const id = randomUUID()
  db.bus.post({
    id,
    room,
    targets: [a.id, b.id],
    body: 'Aufgabe',
    priority: 'normal',
    chain: { maxCalls: 2, seconds: 30 },
  })
  const first = db.graph()
  expect(first.facts).toHaveLength(1)
  expect(first.facts[0].to.name).toBe('Alpha')
  expect(JSON.stringify(first)).not.toContain('Privater Hinweis')
  db.bus.complete(db.bus.claim(id)!, a, 'Entwurf', [b.id])
  db.bus.complete(db.bus.claim(id)!, b, 'Final')
  expect(db.graph().facts.map((f) => [f.from.name, f.to.name])).toEqual([
    ['Du', 'Alpha'],
    ['Alpha', 'Beta'],
    ['Beta', 'Du'],
  ])
  expect(db.graph()).toEqual(db.graph())
})
it('verknüpft Schritte, Prüfung und Entscheidung mit stabilen IDs', async () => {
  const [a, b] = team()
  const t = db.tasks.save({
    form: { title: 'Dokument', owner: a.id, reviewer: b.id, criteria: 'Klar' },
  })
  const runner = new TaskRunner(
    db,
    async () => 'Antwort',
    () => {},
    () => true,
    () => true,
  )
  await runner.start({
    id: t.id,
    type: 'start',
    version: t.version,
    plan: JSON.stringify(plan(t, db.team.list(), () => true)),
  })
  db.tasks.decide({
    id: t.id,
    version: db.tasks.get(t.id).version,
    choice: 'Freigeben',
    confirmed: true,
    note: 'Belegt',
  })
  const { facts } = db.graph()
  expect(facts.filter((f) => f.relation === 'Delegation').map((f) => f.to.name)).toEqual([
    'Alpha',
    'Beta',
  ])
  expect(facts.find((f) => f.relation === 'Review')?.from.id).toBe('Agent:' + b.id)
  expect(facts.at(-1)?.text).toContain('Belegt')
  expect(facts[0].to.state).toBe('Backlog')
  expect(facts.at(-1)?.to.state).toBe('Abgeschlossen')
})
it('erhält getrennte Standardanbieter im Review', () => {
  const id = db.begin({ prompt: 'Test', author: 'codex', mode: 'review' })
  db.add(id, 'codex', 'Entwurf')
  expect(db.graph().facts.some((f) => f.relation === 'Zur Prüfung')).toBe(false)
  db.beginReview(id)
  db.add(id, 'claude', 'Prüfung')
  expect(db.graph().facts.find((f) => f.relation === 'Zur Prüfung')?.to.name).toBe('Claude Code')
})
import { network } from '../shared/network'
it('bündelt Gegenrichtungen ohne die Reihenfolge zu verlieren', () => {
  const id = db.begin({ prompt: 'Frage', author: 'codex', mode: 'direct' })
  db.add(id, 'codex', 'Antwort')
  const scene = network(db.graph())
  expect(scene.edges).toHaveLength(1)
  expect(scene.edges[0].weight).toBe(2)
  expect(scene.edges[0].items.map((f) => f.text)).toEqual(['Frage', 'Antwort'])
})
