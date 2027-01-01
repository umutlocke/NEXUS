import { afterEach, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { Exchange, knowledgeRevision, skillRevision, type ExchangeSkillSource } from '../core/exchange'
import { fields } from '../shared/memory'
import type { ExchangeImportPreview, ExchangePreviewItem } from '../shared/exchange'

const opened: History[] = []
afterEach(() => {
  for (const db of opened.splice(0)) db.close()
})

const baseline = (): ExchangeSkillSource => ({
  id: 'review',
  name: 'Codeprüfung',
  description: 'Änderungen und Risiken prüfen',
  version: '1.0.0',
  keywords: ['review', 'code'],
  body: 'Prüfe Fehlerfälle und Seiteneffekte.',
  updated: 1767000000000,
})

function install(skills?: ExchangeSkillSource[]) {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-exchange-'))
  const history = new History(':memory:')
  opened.push(history)
  const list = skills ?? [baseline()]
  const exchange = new Exchange(history.memory, dir, () =>
    list.map((skill) => ({ ...skill, keywords: [...skill.keywords] })),
  )
  return { history, exchange, dir, skills: list }
}

function createNote(history: History, extra: Record<string, unknown> = {}) {
  return history.memory.edit({
    type: 'save',
    form: {
      title: 'Geteilt',
      body: 'Inhalt der ersten Fassung',
      summary: 'Kurzfassung',
      source: 'Teambericht',
      tags: ['planung'],
      ...extra,
    },
  })!
}

function decision(item: ExchangePreviewItem, action: 'import' | 'take' | 'keep') {
  return { kind: item.kind, id: item.id, revision: item.revision, action } as const
}

function conflictItem(preview: ExchangeImportPreview) {
  const item = preview.items[0]
  expect(item.status).toBe('conflict')
  return item
}

it('tauscht ausgewählte Wissenseinträge mit Vorschau, Herkunft, Datum und Duplikaterkennung aus', () => {
  const a = install(),
    b = install()
  const position = a.history.team.save({
    type: 'position',
    name: 'Planung',
    unit: null,
    policy: { online: 'allow', review: 'allow', context: 'allow', contact: 'allow' },
  })
  const agent = a.history.team.save({
    type: 'agent',
    name: 'Atlas',
    position,
    provider: 'codex',
    instructions: '',
    model: '',
  })
  const privateNote = createNote(a.history, { title: 'Bleibt lokal' })
  const created = createNote(a.history, {
    scope: 'Agent',
    owner: agent,
    grants: [agent],
    visible: true,
  })
  const note = a.history.memory.edit({
    type: 'save',
    base: { id: created.id, version: 1 },
    form: { ...fields(created), body: 'Inhalt der zweiten Fassung' },
  })!
  expect(note.version).toBe(2)
  const text = a.exchange.exportText({
    notes: [{ id: note.id, version: 2 }],
    skills: [],
    projectStable: null,
  })
  const pkg = JSON.parse(text)
  expect(pkg).toMatchObject({
    format: 'nexus-exchange',
    version: 1,
    project: null,
  })
  expect(pkg.items).toHaveLength(1)
  const item = pkg.items[0]
  const installationA = a.exchange.inventory().installation
  expect(item).toMatchObject({
    kind: 'knowledge',
    id: note.id,
    version: 2,
    updated: note.updated,
    revision: knowledgeRevision(item.data),
    origin: { installation: installationA, project: null },
  })
  expect(Object.keys(item.data).sort()).toEqual(['body', 'scope', 'source', 'summary', 'tags', 'title'])
  expect(item.data.scope).toBe('Projekt')
  expect(text).not.toContain(agent)
  expect(text).not.toContain(privateNote.id)
  expect(text).not.toContain('Bleibt lokal')
  expect(text).not.toMatch(/grants|owner|visible|links|archived|rights|policy/)

  const first = b.exchange.importPreview(text, { projectStable: null, projectContext: false })
  expect(first.counts).toEqual({ new: 1, duplicate: 0, conflict: 0 })
  expect(first.project).toMatchObject({ origin: null, checked: false, match: true, blocked: false })
  expect(first.items[0]).toMatchObject({ status: 'new', local: null, duplicate: null })
  expect(b.history.memory.list()).toHaveLength(0)
  const skipped = b.exchange.importApply({
    reference: first.reference,
    decisions: [],
    target: { projectStable: null, projectContext: false },
  })
  expect(skipped).toMatchObject({ knowledgeImported: 0, knowledgeUpdated: 0 })
  expect(b.history.memory.list()).toHaveLength(0)

  const second = b.exchange.importPreview(text, { projectStable: null, projectContext: false })
  const imported = b.exchange.importApply({
    reference: second.reference,
    decisions: [decision(second.items[0], 'import')],
    target: { projectStable: null, projectContext: false },
  })
  expect(imported).toMatchObject({ knowledgeImported: 1, knowledgeUpdated: 0, duplicates: 0 })
  const copy = b.history.memory.read(note.id)
  expect(copy).toMatchObject({
    id: note.id,
    version: 1,
    title: 'Geteilt',
    body: 'Inhalt der zweiten Fassung',
    summary: 'Kurzfassung',
    source: 'Teambericht',
    tags: ['planung'],
    scope: 'Projekt',
    owner: '',
    grants: [],
    visible: false,
    links: [],
    archived: false,
  })
  expect(copy.updated).not.toBe(note.updated)

  const back = b.exchange.exportText({
    notes: [{ id: copy.id, version: 1 }],
    skills: [],
    projectStable: null,
  })
  const backItem = JSON.parse(back).items[0]
  expect(backItem).toMatchObject({
    id: note.id,
    version: 1,
    updated: copy.updated,
    revision: item.revision,
    origin: item.origin,
  })
  const duplicate = a.exchange.importPreview(back, { projectStable: null, projectContext: false })
  expect(duplicate.counts).toEqual({ new: 0, duplicate: 1, conflict: 0 })
  expect(duplicate.items[0]).toMatchObject({
    status: 'duplicate',
    duplicate: 'id',
    local: { id: note.id, version: 2, revision: item.revision },
  })
  expect(() =>
    a.exchange.importApply({
      reference: duplicate.reference,
      decisions: [decision(duplicate.items[0], 'import')],
      target: { projectStable: null, projectContext: false },
    }),
  ).toThrow(/Duplikat/)
  expect(a.history.memory.read(note.id).version).toBe(2)

  const edited = b.history.memory.edit({
    type: 'save',
    base: { id: copy.id, version: 1 },
    form: { ...fields(copy), body: 'Unabhängige Fassung aus Installation B' },
  })!
  expect(edited.version).toBe(2)
  const changedText = b.exchange.exportText({
    notes: [{ id: edited.id, version: 2 }],
    skills: [],
    projectStable: null,
  })
  const conflict = a.exchange.importPreview(changedText, {
    projectStable: null,
    projectContext: false,
  })
  const itemConflict = conflictItem(conflict)
  expect(itemConflict).toMatchObject({
    kind: 'knowledge',
    status: 'conflict',
    version: 2,
    duplicate: null,
    data: { body: 'Unabhängige Fassung aus Installation B' },
    local: {
      id: note.id,
      version: 2,
      data: { body: 'Inhalt der zweiten Fassung' },
    },
  })
  expect(itemConflict.local!.revision).not.toBe(itemConflict.revision)
  expect(() =>
    a.exchange.importApply({
      reference: conflict.reference,
      decisions: [{ ...decision(itemConflict, 'take'), revision: 'f'.repeat(64) }],
      target: { projectStable: null, projectContext: false },
    }),
  ).toThrow(/Entscheidung/)
  expect(a.history.memory.read(note.id).body).toBe('Inhalt der zweiten Fassung')

  const fresh = a.exchange.importPreview(changedText, {
    projectStable: null,
    projectContext: false,
  })
  const taken = a.exchange.importApply({
    reference: fresh.reference,
    decisions: [decision(conflictItem(fresh), 'take')],
    target: { projectStable: null, projectContext: false },
  })
  expect(taken).toMatchObject({ knowledgeImported: 0, knowledgeUpdated: 1, kept: 0 })
  const current = a.history.memory.read(note.id)
  expect(current.version).toBe(3)
  expect(current.body).toBe('Unabhängige Fassung aus Installation B')
  expect(a.history.memory.read(note.id, 2).body).toBe('Inhalt der zweiten Fassung')
  expect(current.grants).toEqual([])

  // Inhaltliches Duplikat unter anderer Kennung wird erkannt und nicht still angelegt.
  const c = install()
  createNote(c.history, { title: 'Geteilt', body: 'Unabhängige Fassung aus Installation B' })
  const cText = c.exchange.exportText({
    notes: c.history.memory.list().map((entry) => ({ id: entry.id, version: entry.version })),
    skills: [],
    projectStable: null,
  })
  const contentDuplicate = a.exchange.importPreview(cText, {
    projectStable: null,
    projectContext: false,
  })
  expect(contentDuplicate.counts).toEqual({ new: 0, duplicate: 1, conflict: 0 })
  expect(contentDuplicate.items[0]).toMatchObject({
    status: 'duplicate',
    duplicate: 'content',
    local: { id: note.id, version: 3 },
  })
})

it('tauscht Skills aus, ohne den lokalen Katalog zu verändern oder Anweisungen automatisch zu übernehmen', () => {
  const a = install(),
    b = install([])
  const text = a.exchange.exportText({ notes: [], skills: ['review'], projectStable: null })
  const pkg = JSON.parse(text)
  expect(pkg.items[0]).toMatchObject({
    kind: 'skill',
    id: 'review',
    version: '1.0.0',
    updated: baseline().updated,
    origin: { installation: a.exchange.inventory().installation, project: null },
    data: {
      name: 'Codeprüfung',
      description: 'Änderungen und Risiken prüfen',
      keywords: ['review', 'code'],
      body: 'Prüfe Fehlerfälle und Seiteneffekte.',
    },
  })
  expect(pkg.items[0].revision).toBe(skillRevision(pkg.items[0]))

  const preview = b.exchange.importPreview(text, { projectStable: null, projectContext: false })
  expect(preview.items[0]).toMatchObject({ kind: 'skill', status: 'new', local: null })
  expect(b.exchange.inventory().skills).toEqual([])
  expect(b.skills).toEqual([])
  const result = b.exchange.importApply({
    reference: preview.reference,
    decisions: [decision(preview.items[0], 'import')],
    target: { projectStable: null, projectContext: false },
  })
  expect(result.skillsImported).toBe(1)
  const inventory = b.exchange.inventory()
  expect(inventory.skills[0]).toMatchObject({
    id: 'review',
    source: 'imported',
    versions: 1,
    version: '1.0.0',
    body: 'Prüfe Fehlerfälle und Seiteneffekte.',
    origin: pkg.items[0].origin,
  })
  expect(b.skills).toEqual([])

  const backText = b.exchange.exportText({ notes: [], skills: ['review'], projectStable: null })
  const backItem = JSON.parse(backText).items[0]
  expect(backItem).toMatchObject({ revision: pkg.items[0].revision, origin: pkg.items[0].origin })
  const duplicate = a.exchange.importPreview(backText, {
    projectStable: null,
    projectContext: false,
  })
  expect(duplicate.items[0]).toMatchObject({ status: 'duplicate', duplicate: 'id' })
  // Neustart mit demselben Profilordner erhält Kennung und importierte Fassung.
  const restarted = new Exchange(b.history.memory, b.dir, () => b.skills)
  expect(restarted.inventory().installation).toBe(inventory.installation)
  expect(restarted.inventory().skills[0]).toMatchObject({
    source: 'imported',
    body: inventory.skills[0].body,
  })
  expect(b.skills).toEqual([])
})

it('zeigt gleichzeitige Bearbeitung desselben Skills als Konflikt und übernimmt erst nach manueller Auswahl', () => {
  const left = install(),
    right = install()
  left.skills[0] = {
    ...left.skills[0],
    version: '1.1.0',
    body: 'Fassung von Installation links',
    updated: 1767000001000,
  }
  right.skills[0] = {
    ...right.skills[0],
    version: '1.1.0',
    body: 'Fassung von Installation rechts',
    updated: 1767000002000,
  }
  const leftText = left.exchange.exportText({ notes: [], skills: ['review'], projectStable: null })
  const leftItem = JSON.parse(leftText).items[0]
  expect(left.skills[0].body).toBe('Fassung von Installation links')
  expect(right.skills[0].body).toBe('Fassung von Installation rechts')

  const first = right.exchange.importPreview(leftText, {
    projectStable: null,
    projectContext: false,
  })
  const conflict = conflictItem(first)
  expect(conflict).toMatchObject({
    kind: 'skill',
    id: 'review',
    version: '1.1.0',
    data: { body: 'Fassung von Installation links' },
    local: {
      source: 'built-in',
      version: '1.1.0',
      data: { body: 'Fassung von Installation rechts' },
    },
  })
  expect(conflict.revision).not.toBe(conflict.local!.revision)
  expect(right.exchange.inventory().skills[0]).toMatchObject({
    source: 'built-in',
    versions: 1,
    body: 'Fassung von Installation rechts',
  })
  const keptByDefault = right.exchange.importApply({
    reference: first.reference,
    decisions: [],
    target: { projectStable: null, projectContext: false },
  })
  expect(keptByDefault).toMatchObject({ skillsUpdated: 0, kept: 1 })
  expect(right.exchange.inventory().skills[0].body).toBe('Fassung von Installation rechts')

  const keepPreview = right.exchange.importPreview(leftText, {
    projectStable: null,
    projectContext: false,
  })
  const keep = right.exchange.importApply({
    reference: keepPreview.reference,
    decisions: [decision(conflictItem(keepPreview), 'keep')],
    target: { projectStable: null, projectContext: false },
  })
  expect(keep).toMatchObject({ skillsUpdated: 0, kept: 1 })
  expect(right.exchange.inventory().skills[0].body).toBe('Fassung von Installation rechts')

  const takePreview = right.exchange.importPreview(leftText, {
    projectStable: null,
    projectContext: false,
  })
  const take = right.exchange.importApply({
    reference: takePreview.reference,
    decisions: [decision(conflictItem(takePreview), 'take')],
    target: { projectStable: null, projectContext: false },
  })
  expect(take).toMatchObject({ skillsImported: 0, skillsUpdated: 1, kept: 0 })
  const selected = right.exchange.inventory().skills[0]
  expect(selected).toMatchObject({
    id: 'review',
    source: 'imported',
    versions: 2,
    version: '1.1.0',
    body: 'Fassung von Installation links',
    revision: leftItem.revision,
    origin: leftItem.origin,
  })
  // Der lokale Katalog bleibt unverändert; die importierte Fassung wird nur als Daten geführt.
  expect(right.skills[0].body).toBe('Fassung von Installation rechts')
  const rightText = right.exchange.exportText({ notes: [], skills: ['review'], projectStable: null })
  expect(JSON.parse(rightText).items[0].revision).toBe(leftItem.revision)
  const back = left.exchange.importPreview(rightText, {
    projectStable: null,
    projectContext: false,
  })
  expect(back.items[0]).toMatchObject({ status: 'duplicate', duplicate: 'id' })
})

it('verwirft veraltete Vorschauen nach gleichzeitiger lokaler Änderung', () => {
  const source = install(),
    target = install()
  const note = createNote(source.history)
  const noteText = source.exchange.exportText({
    notes: [{ id: note.id, version: 1 }],
    skills: [],
    projectStable: null,
  })
  const skillText = source.exchange.exportText({ notes: [], skills: ['review'], projectStable: null })

  const notePreview = target.exchange.importPreview(noteText, {
    projectStable: null,
    projectContext: false,
  })
  createNote(target.history, { title: 'Dazwischen angelegt' })
  expect(() =>
    target.exchange.importApply({
      reference: notePreview.reference,
      decisions: [decision(notePreview.items[0], 'import')],
      target: { projectStable: null, projectContext: false },
    }),
  ).toThrow(/Bestand seit der Vorschau geändert/)
  expect(target.history.memory.list().some((entry) => entry.id === note.id)).toBe(false)

  target.history.memory.list().forEach(() => {})
  const clean = install()
  const skillPreview = clean.exchange.importPreview(skillText, {
    projectStable: null,
    projectContext: false,
  })
  clean.skills[0] = { ...clean.skills[0], body: 'Zwischenzeitlich lokal geändert' }
  expect(() =>
    clean.exchange.importApply({
      reference: skillPreview.reference,
      decisions: [decision(skillPreview.items[0], 'import')],
      target: { projectStable: null, projectContext: false },
    }),
  ).toThrow(/Bestand seit der Vorschau geändert/)
  expect(clean.exchange.inventory().skills[0].body).toBe('Zwischenzeitlich lokal geändert')
})
