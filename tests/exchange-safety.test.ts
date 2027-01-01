import { afterEach, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { Exchange, knowledgeRevision, type ExchangeSkillSource } from '../core/exchange'
import { catalog } from '../core/skills'
import { fields } from '../shared/memory'
import { exchangeStateFile } from '../shared/exchange'

const opened: History[] = []
afterEach(() => {
  for (const db of opened.splice(0)) db.close()
})

const skill = (): ExchangeSkillSource => ({
  id: 'summary',
  name: 'Zusammenfassung',
  description: 'Kernaussagen erfassen',
  version: '1.0.0',
  keywords: ['zusammenfass'],
  body: 'Fasse die Kernaussagen knapp zusammen.',
  updated: 1767000000000,
})

function install(skills?: ExchangeSkillSource[]) {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-exchange-safety-'))
  const history = new History(':memory:')
  opened.push(history)
  const list = skills ?? [skill()]
  const exchange = new Exchange(history.memory, dir, () => list)
  return { history, exchange, dir }
}

function note(history: History, extra: Record<string, unknown> = {}) {
  return history.memory.edit({
    type: 'save',
    form: { title: 'Wissen', body: 'Sicherer Inhalt', tags: ['test'], ...extra },
  })!
}

function sample() {
  const source = install()
  const created = note(source.history)
  const text = source.exchange.exportText({
    notes: [{ id: created.id, version: 1 }],
    skills: ['summary'],
    projectStable: null,
  })
  return { source, created, text, pkg: JSON.parse(text) }
}

it('weist unbekannte Felder, Rechte, private Inhalte und manipulierte Pakete ab', () => {
  const { source, created, text, pkg } = sample()
  const target = install([])
  const targetInfo = { projectStable: null, projectContext: false }
  const bad = (mutate: (copy: typeof pkg) => void) => {
    const copy = structuredClone(pkg)
    mutate(copy)
    return JSON.stringify(copy)
  }
  expect(() =>
    target.exchange.importPreview(bad((copy) => (copy.chats = [{ body: 'privat' }])), targetInfo),
  ).toThrow(/Ungültiges Austauschformat/)
  expect(() =>
    target.exchange.importPreview(bad((copy) => (copy.rights = { filesEdit: 'allow' })), targetInfo),
  ).toThrow(/Ungültiges Austauschformat/)
  expect(() =>
    target.exchange.importPreview(
      bad((copy) => (copy.items[0].data.grants = [randomUUID()])),
      targetInfo,
    ),
  ).toThrow(/Ungültiges Austauschformat/)
  expect(() =>
    target.exchange.importPreview(bad((copy) => (copy.items[0].data.owner = randomUUID())), targetInfo),
  ).toThrow(/Ungültiges Austauschformat/)
  expect(() =>
    target.exchange.importPreview(
      bad((copy) => (copy.items[0].data.scope = 'Agent')),
      targetInfo,
    ),
  ).toThrow(/Ungültiges Austauschformat/)
  expect(() =>
    target.exchange.importPreview(
      bad((copy) => (copy.items[0].data.body = 'Verändert')),
      targetInfo,
    ),
  ).toThrow(/Prüfsumme/)
  expect(() =>
    target.exchange.importPreview(bad((copy) => (copy.format = 'nexus-knowledge-1')), targetInfo),
  ).toThrow(/Unbekanntes Austauschformat/)
  expect(() =>
    target.exchange.importPreview(bad((copy) => (copy.version = 2)), targetInfo),
  ).toThrow(/neueren NEXUS-Version/)
  expect(() => target.exchange.importPreview('{kein json', targetInfo)).toThrow(/kein gültiges JSON/)
  expect(() => target.exchange.importPreview(' '.repeat(5 * 1024 * 1024 + 1), targetInfo)).toThrow(
    /5 MiB/,
  )
  expect(target.history.memory.list()).toHaveLength(0)

  const old = target.exchange.importPreview(text, targetInfo)
  expect(old.counts).toEqual({ new: 2, duplicate: 0, conflict: 0 })

  // Bekannte Schlüsselformen werden weder exportiert noch importiert.
  const secret = note(source.history, {
    title: 'Schlüssel',
    body: 'sk-abcdefghijklmnopqrstuvwxyzABCDEFGHIJ123',
  })
  expect(() =>
    source.exchange.exportText({
      notes: [{ id: secret.id, version: 1 }],
      skills: [],
      projectStable: null,
    }),
  ).toThrow(/Zugangsschlüssel/)
  const secretItem = structuredClone(pkg.items[0])
  secretItem.data.body = 'sk-abcdefghijklmnopqrstuvwxyzABCDEFGHIJ123'
  secretItem.revision = knowledgeRevision(secretItem.data)
  const secretPkg = { ...pkg, items: [secretItem] }
  expect(() => target.exchange.importPreview(JSON.stringify(secretPkg), targetInfo)).toThrow(
    /Nicht übertragen/,
  )
  expect(target.history.memory.list()).toHaveLength(0)
  expect(created.id).toMatch(/^[0-9a-f-]{36}$/)
  expect(text).not.toMatch(/obsidian|vault|sqlite|chat|credential|password|secret/i)
  expect(text).not.toContain(exchangeStateFile)
})

it('prüft Auswahl, Archiv, Projektbindung und überschreibt ohne Entscheidung nichts', () => {
  const a = install(),
    b = install([])
  expect(() => a.exchange.exportText({ notes: [], skills: [], projectStable: null })).toThrow(
    /Zwischen 1 und 500/,
  )
  expect(() =>
    a.exchange.exportText({
      notes: [{ id: randomUUID(), version: 1 }],
      skills: [],
      projectStable: null,
    }),
  ).toThrow()
  const archived = note(a.history, { archived: true })
  expect(() =>
    a.exchange.exportText({
      notes: [{ id: archived.id, version: 1 }],
      skills: [],
      projectStable: null,
    }),
  ).toThrow(/Archivierte/)
  expect(() =>
    a.exchange.exportText({ notes: [], skills: ['unbekannt'], projectStable: null }),
  ).toThrow(/Skill fehlt/)
  expect(() =>
    a.exchange.exportText({ notes: [], skills: ['summary'], projectStable: 'keine-uuid' }),
  ).toThrow(/Projektkennung/)

  const active = note(a.history)
  const project = randomUUID()
  const other = randomUUID()
  const projectText = a.exchange.exportText({
    notes: [{ id: active.id, version: 1 }],
    skills: ['summary'],
    projectStable: project,
  })
  const projectPkg = JSON.parse(projectText)
  expect(projectPkg.project).toBe(project)
  expect(projectPkg.items.every((item: { origin: { project: string } }) => item.origin.project === project)).toBe(
    true,
  )

  const mismatch = b.exchange.importPreview(projectText, {
    projectStable: other,
    projectContext: true,
  })
  expect(mismatch.project).toMatchObject({
    origin: project,
    target: other,
    checked: true,
    match: false,
    blocked: true,
  })
  expect(() =>
    b.exchange.importApply({
      reference: mismatch.reference,
      decisions: [],
      target: { projectStable: other, projectContext: true },
    }),
  ).toThrow(/anderen Projekt/)
  expect(b.history.memory.list()).toHaveLength(0)
  expect(b.exchange.inventory().skills).toEqual([])

  const unbound = b.exchange.importPreview(projectText, {
    projectStable: null,
    projectContext: true,
  })
  expect(unbound.project.blocked).toBe(true)
  const unchecked = b.exchange.importPreview(projectText, {
    projectStable: null,
    projectContext: false,
  })
  expect(unchecked.project).toMatchObject({ checked: false, match: false, blocked: false })
  const matched = b.exchange.importPreview(projectText, {
    projectStable: project,
    projectContext: true,
  })
  expect(matched.project).toMatchObject({ checked: true, match: true, blocked: false })
  const imported = b.exchange.importApply({
    reference: matched.reference,
    decisions: matched.items.map((item) => ({
      kind: item.kind,
      id: item.id,
      revision: item.revision,
      action: 'import' as const,
    })),
    target: { projectStable: project, projectContext: true },
  })
  expect(imported).toMatchObject({ knowledgeImported: 1, skillsImported: 1 })
  const copied = b.history.memory.read(active.id)
  expect(copied).toMatchObject({
    owner: '',
    grants: [],
    visible: false,
    links: [],
    archived: false,
  })
  expect(
    b.history.memory.edit({
      type: 'save',
      base: { id: active.id, version: 1 },
      form: { ...fields(copied), body: 'Lokal geändert' },
    })!.version,
  ).toBe(2)
})

it('weist beschädigten oder verknüpften Austauschbestand ab und ändert bei Vorschau keine Inhalte', () => {
  const { text } = sample()
  const target = install()
  target.exchange.inventory()
  writeFileSync(join(target.dir, exchangeStateFile), '{"format":"falsch"}')
  const reopened = new Exchange(target.history.memory, target.dir, () => [skill()])
  expect(() => reopened.inventory()).toThrow(/Austauschbestand/)
  expect(() =>
    reopened.importPreview(text, { projectStable: null, projectContext: false }),
  ).toThrow(/Austauschbestand/)
  expect(target.history.memory.list()).toHaveLength(0)
})

it('liefert weiterhin nur den geprüften Anwendungskatalog und keine importierten Anweisungen an den Lauf', () => {
  // K10 liefert weitere mitgelieferte Skills mit; der Laufzeitkatalog bleibt auf die gebündelten Dateien begrenzt.
  const bundled = [
    'code-review',
    'fehleranalyse',
    'math',
    'projektdokumentation',
    'projektplanung',
    'qualitaetskontrolle',
    'review',
    'summary',
    'uebersetzung',
  ]
  const { skills } = catalog('skills')
  expect(skills.map((entry) => entry.id)).toEqual(bundled)
  const { text } = sample()
  const target = install([])
  const preview = target.exchange.importPreview(text, {
    projectStable: null,
    projectContext: false,
  })
  const skillItem = preview.items.find((item) => item.kind === 'skill')!
  target.exchange.importApply({
    reference: preview.reference,
    decisions: [
      { kind: skillItem.kind, id: skillItem.id, revision: skillItem.revision, action: 'import' },
    ],
    target: { projectStable: null, projectContext: false },
  })
  const runtime = catalog('skills')
  expect(runtime.skills.map((entry) => entry.id)).toEqual(bundled)
  expect(runtime.skills.find((entry) => entry.id === 'summary')!.body).toBe(
    'Fasse die Kernaussagen knapp zusammen und trenne offene Fragen von Ergebnissen.',
  )
})
