import { afterEach, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { factIds, preview, type Fact } from '../shared/graph'

const allow = {
  online: 'allow',
  review: 'allow',
  context: 'allow',
  contact: 'allow',
  delegation: 'allow',
} as const
let h: History
afterEach(() => h.close())
const long = (name: string) => name + ' ' + 'Text '.repeat(200) + name + ' Ende'

function fill() {
  h = new History(':memory:')
  const position = h.team.save({ type: 'position', name: 'Alle', unit: null, policy: allow })
  for (const name of ['Ada', 'Ben'])
    h.team.save({
      type: 'agent',
      name,
      provider: 'codex',
      position,
      model: '',
      instructions: '',
    })
  const members = h.team.list().agents
  const room = h.bus.create('Raum', members)
  const id = randomUUID()
  h.bus.post({
    id,
    room,
    targets: members.map((m) => m.id),
    body: long('Frage'),
    priority: 'normal',
  })
  h.bus.complete(h.bus.claim(id), members[0], long('Antwort'))
  const task = h.tasks.save({ form: { title: 'Karte', result: 'Geheimes Ergebnis' } })
  h.tasks.record(task, 'Schritt', { kind: 'Beitrag', body: long('Beitrag') })
  h.tasks.record(h.tasks.get(task.id), 'Kurz')
  const run = h.begin({ mode: 'direct', author: 'codex', prompt: long('Auftrag') }, () => true)
  h.add(run, 'codex', long('Entwurf'))
  h.finish(run, 'done')
  return { id, task: task.id, run }
}
const cut = () => h.graph().facts.filter((f) => f.cut)

it('kürzt lange Texte im Graph und lädt sie vollständig nach', () => {
  fill()
  const facts = cut()
  expect(new Set(facts.map((f) => f.relation))).toEqual(
    new Set(['Nachricht', 'Antwort', 'Beitrag', 'Auftrag', 'Entwurf']),
  )
  const texts = h.graphTexts(facts.map((f) => f.id))
  for (const f of facts) {
    expect(f.text).toHaveLength(preview)
    expect(texts[f.id].startsWith(f.text)).toBe(true)
    expect(texts[f.id]).toMatch(/Ende$/)
  }
  const short = h.graph().facts.find((f: Fact) => f.text === 'Kurz')!
  expect(short.cut).toBeUndefined()
})

it('liefert nur Texte, die der Graph selbst zeigt', () => {
  const { id, task, run } = fill()
  h.memory.edit({ type: 'save', form: { title: 'Notiz', body: 'Vertraulich' } })
  h.db.prepare("UPDATE letters SET kind='notice' WHERE id=?").run(id)
  const ids = [
    id + ':Agent:x',
    task + ':99',
    task + ":0' OR 1=1",
    'run:' + run + ':claude',
    'run:' + run,
    'run',
    String(h.memory.list()[0].id),
    '',
  ]
  expect(h.graphTexts(ids)).toEqual({})
})

it('begrenzt die Anzahl der Anfragen und lässt Gelöschtes aus', () => {
  fill()
  const facts = cut()
  h.db.exec('DELETE FROM tasks')
  const texts = h.graphTexts(facts.map((f) => f.id))
  expect(Object.keys(texts)).toHaveLength(facts.filter((f) => f.relation !== 'Beitrag').length)
  expect(factIds.safeParse([]).success).toBe(false)
  expect(factIds.safeParse(Array(201).fill('x')).success).toBe(false)
  expect(factIds.safeParse(['x'.repeat(161)]).success).toBe(false)
})
