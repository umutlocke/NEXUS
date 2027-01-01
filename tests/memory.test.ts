import { it, expect, afterEach } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { fields } from '../shared/memory'
let db: History
afterEach(() => db.close())
function create(extra = {}) {
  return db.memory.edit({
    type: 'save',
    form: { title: 'Planung', body: 'Überblick über Bereiche', ...extra },
  })!
}
it('erhält Versionen beim Neustart, schützt vor Überschreiben und löscht den Verlauf', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'nexus-memory-')), 'db')
  db = new History(path)
  const n = create({ tags: ['test'], source: 'Bericht' })
  const base = { id: n.id, version: 1 }
  const op = { type: 'save', base, form: { ...fields(n), body: 'Neu' } }
  db.memory.edit(op)
  db.close()
  db = new History(path)
  expect(db.memory.read(n.id, 1)).toEqual(n)
  expect(db.memory.read(n.id).body).toBe('Neu')
  expect(() => db.memory.edit(op)).toThrow(/Veraltete/)
  db.memory.edit({ type: 'delete', base: { ...base, version: 2 } })
  expect(() => db.memory.read(n.id, 1)).toThrow()
  expect(db.memory.list({ query: 'Bericht' })).toHaveLength(0)
})
it('sucht Präfixe und Umlaute in den aktuellen Volltexten, auch im Archiv', () => {
  db = new History(':memory:')
  create({ tags: ['Archiv'], archived: true })
  create({ tags: ['Reise'], summary: 'Test', source: 'Fakten' })
  expect(db.memory.list({ query: 'uberb Reise Test Fak' })).toHaveLength(1)
  expect(db.memory.list({ query: '" OR *' })).toHaveLength(0)
  expect(db.memory.list({ archived: true, query: 'Archiv' })).toHaveLength(1)
  expect(db.memory.list()[0]).not.toHaveProperty('body')
})
it('verweigert ungültige Zuordnungen und Rechte', () => {
  db = new History(':memory:')
  for (const f of [
    { grants: [randomUUID()] },
    { scope: 'Agent' },
    { owner: randomUUID() },
    { links: [randomUUID()] },
  ])
    expect(() => create(f)).toThrow()
  expect(db.memory.list()).toHaveLength(0)
})
it('verknüpft sichtbare Titel ohne Inhalte und bereinigt Links bei Löschung', () => {
  db = new History(':memory:')
  const a = create({ visible: true, body: 'Vertraulicher Inhalt' }),
    b = create({ title: 'Notiz B', links: [a.id], visible: true })
  create({ title: 'Privater Titel', links: [a.id] })
  const graph = db.graph()
  expect(graph.links.some((l) => l.relation === 'Verweist auf')).toBe(true)
  expect(JSON.stringify(graph)).not.toMatch(/Privater Titel|Vertraulicher Inhalt/)
  db.memory.edit({ type: 'delete', base: { id: a.id, version: 1 } })
  expect(db.memory.read(b.id).links).toEqual([])
})
it('importiert mit neuen IDs und ohne Freigaben, verwirft defekte Pakete vollständig', () => {
  db = new History(':memory:')
  const a = create({ visible: true }),
    b = create({ title: 'B', links: [a.id] })
  const text = db.memory.exportFile([a, b].map(({ id, version }) => ({ id, version })))
  const broken = JSON.parse(text)
  broken.items[1].links = [randomUUID()]
  expect(() => db.memory.importFile(JSON.stringify(broken))).toThrow(/Verweis/)
  expect(db.memory.list()).toHaveLength(2)
  expect(db.memory.importFile(text)).toBe(2)
  const copy = db.memory.list().find((n) => n.title === 'B' && n.id !== b.id)!
  expect(copy.links).toHaveLength(1)
  expect(copy.links[0]).not.toBe(a.id)
  expect(db.memory.read(copy.links[0])).toMatchObject({
    title: a.title,
    grants: [],
    visible: false,
  })
  expect(() => db.memory.importFile('x'.repeat(5242881))).toThrow(/5 MiB/)
})
import { Harness } from '../core/harness'
import type { Request } from '../shared/api'
function setup(deny = false) {
  db = new History(':memory:')
  const position = db.team.save({
    type: 'position',
    name: 'Planung',
    unit: null,
    policy: {
      context: deny ? 'deny' : 'allow',
      online: 'allow',
      review: 'allow',
      contact: 'allow',
    },
  })
  const [a, b] = (['codex', 'claude'] as const).map(
    (provider) =>
      db.team.save({
        type: 'agent',
        provider,
        name: provider,
        position,
        model: '',
        instructions: '',
      }) as string,
  )
  const n = create({ grants: [a], scope: 'Position', owner: position, summary: 'Kompakt' })
  const req: Request = {
    mode: 'direct',
    prompt: 'Frage',
    author: 'codex',
    agents: { codex: a },
    knowledge: [{ id: n.id, version: 1, summary: true }],
  }
  return { a, b, n, req }
}
it('schickt nur die gewählte Kurzfassung und schreibt sie nicht in die Frage', async () => {
  const { req } = setup()
  let prompt = ''
  const h = new Harness(
    db,
    async (_p, input) => {
      prompt = input
      return 'Antwort'
    },
    () => {},
    (details) => details.some((x) => x.includes('Ausgewähltes Wissen')),
  )
  const id = h.start(req, () => true)
  await Promise.resolve()
  expect(prompt).toContain('Kompakt')
  expect(prompt).not.toContain('Überblick')
  expect(db.messages(id)[0].body).toBe('Frage')
})
it('verhindert Weitergabe an Standardprofile und nicht freigegebene Reviewer', () => {
  const { req, a, b } = setup()
  expect(() => db.begin({ ...req, agents: undefined })).toThrow(/Profil/)
  expect(() =>
    db.begin({ ...req, mode: 'review', agents: { codex: a, claude: b } }, () => true),
  ).toThrow(/freigegeben/)
  expect(db.runs()).toEqual([])
})
it('prüft Kontextverbote auch für neue Aufträge', () => {
  const { req } = setup(true)
  expect(() => db.begin(req)).toThrow(/verbietet/)
})
it('behält Wissen beim Modellwechsel und sperrt veraltete Folgefragen nach Widerruf', () => {
  const { req, a, n } = setup()
  const agent = db.team.list().agents.find((v) => v.id === a)!
  db.team.save({ ...agent, type: 'agent', model: 'new' })
  expect(() => db.begin(req)).toThrow('nicht freigegeben')
  const source = db.begin(req, () => true)
  db.add(source, 'codex', 'Antwort')
  db.finish(source, 'done')
  db.memory.edit({
    type: 'save',
    base: { id: n.id, version: 1 },
    form: { ...fields(n), grants: [] },
  })
  expect(() =>
    db.begin(
      {
        ...req,
        knowledge: undefined,
        agents: undefined,
        context: { source, senders: ['codex'] },
      },
      () => true,
    ),
  ).toThrow(/freigegeben/)
  expect(db.runs()).toHaveLength(1)
})
