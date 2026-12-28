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
  const id = db.begin({ prompt: 'Test', author: 'codex', mode: 'review' }, () => true)
  db.add(id, 'codex', 'Entwurf')
  expect(db.graph().facts.some((f) => f.relation === 'Zur Prüfung')).toBe(false)
  db.beginReview(id)
  db.add(id, 'claude', 'Prüfung')
  expect(db.graph().facts.find((f) => f.relation === 'Zur Prüfung')?.to.name).toBe('Claude Code')
})
import { network } from '../shared/network'
it('bündelt Gegenrichtungen ohne die Reihenfolge zu verlieren', () => {
  const id = db.begin({ prompt: 'Frage', author: 'codex', mode: 'direct' }, () => true)
  db.add(id, 'codex', 'Antwort')
  const scene = network(db.graph())
  expect(scene.edges).toHaveLength(1)
  expect(scene.edges[0].weight).toBe(2)
  expect(scene.edges[0].items.map((f) => f.text)).toEqual(['Frage', 'Antwort'])
})
import { initial, view, display } from '../shared/views'
import { point, user } from '../shared/graph'
it('trennt Aufbau, Tags, Abhängigkeiten und lokale Umgebung', () => {
  const [a] = team()
  const card = db.tasks.save({
    form: { title: 'Planung', owner: a.id, artifacts: 'Plan.md #text\nDesign.png #bild' },
  })
  db.tasks.save({ form: { title: 'Umsetzung', depends: [card.id] } })
  const data = db.graph()
  const org = view(data, { ...initial, mode: 'Organisation' }).scene
  expect(org.points).toHaveLength(3)
  expect(org.points.every((p) => p.kind !== 'Aufgabe')).toBe(true)
  const docs = view(data, { ...initial, mode: 'Wissen', tag: 'Tag:text' }).scene
  expect(docs.points.map((p) => p.name).sort()).toEqual(['#text', 'Plan.md', 'Planung'])
  const local = view(data, { ...initial, mode: 'Lokal', focus: ['Agent:' + a.id] }).scene
  expect(local.points.some((p) => p.name === 'Umsetzung')).toBe(false)
  expect(
    view(data, { ...initial, mode: 'Aufgaben' }).scene.edges.some(
      (e) => e.items[0].relation === 'Abhängig von',
    ),
  ).toBe(true)
})
it('berücksichtigt Zeitgrenzen, Typ und Stärke und blendet aktuelle Struktur aus', () => {
  team()
  const id = db.begin({ prompt: 'Frage', author: 'codex', mode: 'direct' }, () => true)
  db.add(id, 'codex', 'Antwort')
  const data = db.graph()
  expect(view(data, { ...initial, end: '2000-01-01' }).scene.points).toHaveLength(0)
  expect(view(data, { ...initial, strength: 2, kind: 'Agent' }).scene.edges).toHaveLength(1)
  expect(
    view(data, { ...initial, messages: true }).scene.points.filter((p) => p.kind === 'Nachricht'),
  ).toHaveLength(2)
  expect(view(data, { ...initial, mode: 'Live' }, Date.now() + 600000).scene.active.size).toBe(1)
})
it('begrenzt die Zeichenfläche und hält gesuchte Punkte bei 5000 Kanten sichtbar', () => {
  const facts = Array.from({ length: 5000 }, (_, i) => ({
    from: user,
    to: point('Agent', String(i), 'Profil ' + i),
    id: String(i),
    at: i,
    relation: 'Nachricht',
    text: '',
  }))
  const all = network({ facts, points: [], links: [] })
  const limited = display(all, ['Agent:4999'])
  expect(limited.points).toHaveLength(500)
  expect(limited.points.at(-1)?.id).toBe('Agent:4999')
  expect(limited.edges).toHaveLength(499)
})
import { snapshot, replay, serialize } from '../shared/replay'
it('wiederholt chronologisch ohne aktuelle Beziehungen, spätere Antworten oder Schreibzugriffe', () => {
  team()
  const id = db.begin({ prompt: 'Test', author: 'codex', mode: 'direct' }, () => true)
  db.add(id, 'codex', 'Spätere Nachricht')
  const atlas = db.graph()
  const tape = snapshot(atlas.facts)
  const first = replay(tape, 1, false)
  expect(JSON.stringify(first)).not.toContain('Spätere Nachricht')
  expect(first.active.size).toBe(0)
  expect(first.points.map((p) => p.kind)).toEqual(['Benutzer', 'Agent'])
  expect(replay(tape, 2, false).edges[0].weight).toBe(2)
  expect(replay(tape, 1, false)).toEqual(first)
  expect(db.graph()).toEqual(atlas)
})
it('exportiert nur gewählte Ereignisse und behandelt Fremdtext als Daten', () => {
  db.begin(
    { prompt: '=1+2\n<script>alert(1)</script>', author: 'claude', mode: 'direct' },
    () => true,
  )
  const tape = snapshot(db.graph().facts)
  expect(JSON.parse(serialize(tape, 'json'))).toEqual(tape)
  expect(serialize(tape, 'html')).not.toContain('<script>')
  expect(serialize(tape, 'csv')).toContain("'=1+2")
  expect(serialize(tape, 'md')).toContain('    <script>')
})
