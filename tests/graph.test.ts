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
import { initial, view, display, modes } from '../shared/views'
import { point, user, type Atlas, type Fact } from '../shared/graph'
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
it('hält gleichnamige Knoten zweier Projekte getrennt und filtert Punkte mit dem Projekt', () => {
  const atlasA = point('Agent', 'a1', 'Atlas'),
    novaA = point('Agent', 'a2', 'Nova'),
    atlasB = point('Agent', 'b1', 'Atlas'),
    novaB = point('Agent', 'b2', 'Nova'),
    docA = point('Dokument', 'a:Konzept.md', 'Konzept.md'),
    docB = point('Dokument', 'b:Konzept.md', 'Konzept.md'),
    projectA = point('Projekt', 'a', 'Projekt A'),
    projectB = point('Projekt', 'b', 'Projekt B')
  const data: Atlas = {
    points: [user, projectA, projectB, atlasA, novaA, atlasB, novaB, docA, docB],
    links: [
      { id: 's0', at: 0, from: projectA, to: atlasA, relation: 'Enthält', text: '', project: 'a' },
      { id: 's1', at: 0, from: projectA, to: docA, relation: 'Enthält', text: '', project: 'a' },
      { id: 's2', at: 0, from: projectB, to: atlasB, relation: 'Enthält', text: '', project: 'b' },
      { id: 's3', at: 0, from: projectB, to: docB, relation: 'Enthält', text: '', project: 'b' },
    ],
    facts: [
      {
        id: 'fa',
        at: 1000,
        from: atlasA,
        to: novaA,
        relation: 'Nachricht',
        text: 'A',
        project: 'a',
      },
      {
        id: 'fb',
        at: 2000,
        from: atlasB,
        to: novaB,
        relation: 'Nachricht',
        text: 'B',
        project: 'b',
      },
    ],
  }
  const all = view(data, initial).scene.points
  expect(
    all
      .filter((p) => p.name === 'Atlas')
      .map((p) => p.id)
      .sort(),
  ).toEqual(['Agent:a1', 'Agent:b1'])
  expect(
    all
      .filter((p) => p.name === 'Konzept.md')
      .map((p) => p.id)
      .sort(),
  ).toEqual(['Dokument:a:Konzept.md', 'Dokument:b:Konzept.md'])
  const a = view(data, { ...initial, project: 'a' })
  expect(a.scene.points.map((p) => p.id).sort()).toEqual([
    'Agent:a1',
    'Agent:a2',
    'Dokument:a:Konzept.md',
    'Projekt:a',
  ])
  expect(a.facts.map((f) => f.id)).toEqual(['fa'])
  const b = view(data, { ...initial, project: 'b' })
  expect(b.scene.points.map((p) => p.id).sort()).toEqual([
    'Agent:b1',
    'Agent:b2',
    'Dokument:b:Konzept.md',
    'Projekt:b',
  ])
  expect(b.facts.map((f) => f.id)).toEqual(['fb'])
  expect(modes).toEqual([
    'Global',
    'Agenten',
    'Organisation',
    'Aufgaben',
    'Wissen',
    'Live',
    'Lokal',
  ])
  const agents = view(data, { ...initial, mode: 'Agenten' }).scene
  expect(agents.points.every((p) => p.kind === 'Agent' || p.kind === 'Benutzer')).toBe(true)
  expect(agents.points.map((p) => p.id).sort()).toEqual([
    'Agent:a1',
    'Agent:a2',
    'Agent:b1',
    'Agent:b2',
    'Benutzer:user',
  ])
})

it('zeigt Nachrichten- und Entscheidungsknoten ohne doppelte Ereignisse', () => {
  const a = point('Agent', 'a', 'Atlas'),
    b = point('Agent', 'b', 'Nova'),
    task = { ...point('Aufgabe', 't', 'Planung'), state: 'Backlog' }
  const data: Atlas = {
    points: [a, b, task],
    links: [],
    facts: [
      {
        id: 'm1',
        at: 10,
        from: a,
        to: b,
        relation: 'Nachricht',
        text: 'Eins',
        project: 'a',
        message: 'm1',
      },
      {
        id: 'm2',
        at: 20,
        from: b,
        to: a,
        relation: 'Nachricht',
        text: 'Zwei',
        project: 'a',
        message: 'm2',
      },
      {
        id: 'd1',
        at: 30,
        from: b,
        to: task,
        relation: 'Entscheidung',
        text: 'Benutzer · Freigeben · ok',
        project: 'local',
      },
    ],
  }
  const plain = view(data, initial)
  expect(plain.facts.map((f) => f.id)).toEqual(['m1', 'm2', 'd1'])
  const decision = plain.scene.edges
    .filter((e) => e.source === 'Aufgabe:t' || e.target === 'Aufgabe:t')
    .flatMap((e) => e.items)
    .filter((f) => f.text.includes('Freigeben'))
  expect(decision).toHaveLength(1)
  expect(decision[0].to.id).toBe('Aufgabe:t')
  expect(decision[0].from.id).toBe('Entscheidung:d1')
  const withNodes = view(data, { ...initial, messages: true })
  expect(withNodes.facts.map((f) => f.id)).toEqual(['m1', 'm2', 'd1'])
  const direct = withNodes.scene.edges.filter(
    (e) => ['Agent:a', 'Agent:b'].includes(e.source) && ['Agent:a', 'Agent:b'].includes(e.target),
  )
  expect(direct).toHaveLength(0)
  const items = withNodes.scene.edges.flatMap((e) => e.items)
  expect(new Set(items.map((f) => f.id)).size).toBe(items.length)
  expect(items.filter((f) => f.message === 'm1').map((f) => [f.from.id, f.to.id])).toEqual([
    ['Agent:a', 'Nachricht:m1'],
    ['Nachricht:m1', 'Agent:b'],
  ])
  const detail = withNodes.scene.edges
    .filter((e) => e.source === 'Agent:a' || e.target === 'Agent:a')
    .flatMap((e) => e.items)
    .filter((f) => f.text === 'Eins' || f.text === 'Zwei')
    .map((f) => f.text)
    .sort()
  expect(detail).toEqual(['Eins', 'Zwei'])
  const tape = snapshot(withNodes.facts)
  const scene = replay(tape, tape.length, true)
  expect(scene.edges).toEqual(withNodes.scene.edges)
  const ids = scene.edges.flatMap((e) => e.items.map((f) => f.id))
  expect(new Set(ids).size).toBe(ids.length)
})

it('spielt vorwärts, rückwärts und nach einem Sprung identisch ab und erhält Richtungen', () => {
  const a = point('Agent', 'a', 'Atlas'),
    b = point('Agent', 'b', 'Nova'),
    c = point('Agent', 'c', 'Iris')
  const facts: Fact[] = [
    { id: 'e1', at: 100, from: a, to: b, relation: 'Nachricht', text: 'eins' },
    { id: 'e2', at: 100, from: b, to: a, relation: 'Nachricht', text: 'zwei' },
    { id: 'e3', at: 200, from: b, to: c, relation: 'Nachricht', text: 'drei' },
  ]
  const tape = snapshot(facts)
  expect(tape.map((f) => f.id)).toEqual(['e1', 'e2', 'e3'])
  const one = replay(tape, 1, false),
    two = replay(tape, 2, false),
    three = replay(tape, 3, false)
  expect(one.edges).toHaveLength(1)
  expect(one.edges[0].items.map((f) => [f.from.id, f.to.id])).toEqual([['Agent:a', 'Agent:b']])
  expect(two.edges).toHaveLength(1)
  expect(two.edges[0].weight).toBe(2)
  expect(two.edges[0].items.map((f) => [f.id, f.from.id, f.to.id])).toEqual([
    ['e1', 'Agent:a', 'Agent:b'],
    ['e2', 'Agent:b', 'Agent:a'],
  ])
  expect(three.edges).toHaveLength(2)
  expect(replay(tape, 2, false)).toEqual(two)
  expect(replay(tape, 1, false)).toEqual(one)
  expect(replay(tape, 3, false)).toEqual(three)
  expect(replay(tape, 2, false)).toEqual(two)
  const ids = three.edges.flatMap((e) => e.items.map((f) => f.id))
  expect(ids).toEqual(['e1', 'e2', 'e3'])
  expect(new Set(ids).size).toBe(ids.length)
  expect(facts.map((f) => f.id)).toEqual(['e1', 'e2', 'e3'])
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
