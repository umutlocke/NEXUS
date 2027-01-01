import { it, expect, afterEach } from 'vitest'
import { History } from '../core/history'
import { Harness } from '../core/harness'
import { teamAction, type Request } from '../shared/api'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const stores: History[] = []
function storage(path = ':memory:') {
  const db = new History(path)
  stores.push(db)
  return db
}
afterEach(() => {
  for (const db of stores.splice(0)) db.close()
})

function seed(db: History) {
  const position = db.team.save({
    type: 'position',
    name: 'Technik',
    unit: null,
    policy: { online: 'allow', review: 'allow', context: 'allow' },
  })
  const profile = {
    type: 'agent',
    name: 'Atlas',
    provider: 'codex',
    position,
    instructions: 'Hinweis-A',
    model: '',
  } as const
  const codex = db.team.save(profile)
  const claude = db.team.save({
    ...profile,
    name: 'Nova',
    provider: 'claude',
    instructions: 'Hinweis-B',
  })
  const input: Request = {
    mode: 'review',
    author: 'codex',
    prompt: 'Frage',
    agents: { codex, claude },
  }
  return { input, position, profile, codex, claude }
}

it('trennt Rollenhinweise in Entwurf und Prüfung', async () => {
  const db = storage()
  const { input } = seed(db)
  const calls: string[] = []
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const harness = new Harness(
    db,
    async (_p, prompt) => {
      calls.push(prompt)
      return 'Text'
    },
    () => {
      if (!harness.active) finish()
    },
  )
  harness.start(input, () => true)
  await done
  expect(calls[0]).toContain('Hinweis-A')
  expect(calls[0]).not.toContain('Hinweis-B')
  expect(calls[1]).toContain('Hinweis-B')
  expect(calls[1]).not.toContain('Hinweis-A')
  expect(db.runs()[0].cast?.claude?.name).toBe('Nova')
})
it('hält Namen und Hinweise trotz Neubesetzung und Neustart fest', () => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  const db = storage(path)
  const { input, position, profile, codex } = seed(db)
  const source = db.begin(input)
  db.add(source, 'codex', 'Antwort')
  db.add(source, 'claude', 'Kritik')
  db.finish(source, 'done')
  db.team.save({
    ...profile,
    id: codex,
    name: 'Neuer Name',
    position,
    instructions: 'Geändert',
  })
  db.team.save({
    id: position,
    type: 'position',
    name: 'Leitung',
    unit: null,
    policy: { online: 'allow', review: 'allow', context: 'allow' },
  })
  db.close()
  const next = storage(path)
  expect(next.team.list().positions[0].name).toBe('Leitung')
  expect(next.runs()[0].cast?.codex).toMatchObject({
    name: 'Atlas',
    role: 'Technik',
    instructions: 'Hinweis-A',
  })
  const context = { source, senders: ['codex'] } as const
  const { cast } = next.beginWithContext(
    {
      ...input,
      agents: undefined,
      context: { source, senders: ['codex'] },
    },
    () => true,
  )
  expect(cast.codex?.name).toBe('Atlas')
  expect(() =>
    next.begin({ ...input, context: { source: context.source, senders: ['user'] } }),
  ).toThrow('Profilwechsel')
  next.team.save({ ...profile, id: codex, position: null })
  expect(() => next.begin(input)).toThrow('Profil')
})
it('weist ungültige Zuordnungen ohne halben Auftrag ab', () => {
  const db = storage()
  const { input, codex, claude, profile } = seed(db)
  expect(() => db.begin({ ...input, agents: { codex: claude } })).toThrow()
  expect(() => db.begin({ ...input, agents: { claude: codex } })).toThrow()
  expect(() => db.begin({ ...input, mode: 'direct' })).toThrow()
  expect(() => db.team.save({ ...profile, name: 'X', position: randomUUID() })).toThrow()
  expect(() => db.team.save({ ...profile, name: 'atlas' })).toThrow('vergeben')
  expect(db.runs()).toEqual([])
})
it('validiert Profile einschließlich Größenlimit und unbekannter Felder', () => {
  expect(() => teamAction.parse({ type: 'position', name: '   ' })).toThrow()
  const { profile } = seed(storage())
  expect(() => teamAction.parse({ ...profile, instructions: 'x'.repeat(2001) })).toThrow()
  expect(() => teamAction.parse({ ...profile, tools: ['shell'] })).toThrow()
})
