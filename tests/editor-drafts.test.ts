import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdtempSync, readdirSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { EditorDrafts } from '../core/editor-drafts'
import type { EditorDraftInput } from '../shared/editor'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-drafts-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const draft = (project: string, path: string, text: string): EditorDraftInput => ({
  project,
  path,
  text,
  baseText: 'alt',
  baseRaw: 'alt',
  baseVersion: 'a'.repeat(64),
  cursor: { line: 1, column: 2, offset: 1 },
  encoding: 'utf-8',
  bom: false,
  eol: 'lf',
})

it('speichert, listet und entfernt Entwürfe je Projekt getrennt', () => {
  const store = new EditorDrafts(root)
  const projectA = randomUUID()
  const projectB = randomUUID()
  const first = store.saveDraft(draft(projectA, 'src/a.ts', 'Entwurf A'))
  store.saveDraft(draft(projectA, 'src/b.ts', 'Entwurf B'))
  store.saveDraft(draft(projectB, 'src/a.ts', 'Entwurf B-Projekt'))
  expect(first.updated).toBeGreaterThan(0)
  expect(
    store
      .list(projectA)
      .map((d) => d.path)
      .sort(),
  ).toEqual(['src/a.ts', 'src/b.ts'])
  expect(store.list(projectB)).toMatchObject([{ path: 'src/a.ts', text: 'Entwurf B-Projekt' }])
  store.removeDraft({ project: projectA, path: 'src/a.ts' })
  expect(store.list(projectA).map((d) => d.path)).toEqual(['src/b.ts'])
  expect(store.list(projectB)).toHaveLength(1)
  // Metadata and cursor survive a restart with a new store instance.
  const reopened = new EditorDrafts(root)
  expect(reopened.list(projectA)[0]).toMatchObject({
    baseVersion: 'a'.repeat(64),
    cursor: { line: 1, column: 2, offset: 1 },
    baseText: 'alt',
  })
})

it('überlebt Abstürze ohne halbe Dateien und ignoriert beschädigte oder fremde Entwürfe', () => {
  const store = new EditorDrafts(root)
  const project = randomUUID()
  store.saveDraft(draft(project, 'a.ts', 'sicher'))
  const dir = join(root, project)
  // Simulate an interrupted write and corrupt files.
  writeFileSync(join(dir, 'a.ts.' + randomUUID() + '.tmp'), '{"halb":')
  writeFileSync(join(dir, 'beschädigt.json'), '{')
  writeFileSync(
    join(dir, 'c'.repeat(64) + '.json'),
    JSON.stringify({ ...draft(project, 'b.ts', 'falscher Name') }),
  )
  writeFileSync(
    join(dir, 'd'.repeat(64) + '.json'),
    JSON.stringify({ ...draft(randomUUID(), 'c.ts', 'fremd') }),
  )
  const listed = store.list(project)
  expect(listed).toMatchObject([{ path: 'a.ts', text: 'sicher' }])
  // A second write replaces atomically; no temporary file stays behind.
  store.saveDraft(draft(project, 'a.ts', 'neu'))
  const names = readdirSync(dir)
  expect(names.filter((name) => name.endsWith('.tmp'))).toHaveLength(1)
  const savedFile = join(dir, createHash('sha256').update('a.ts').digest('hex') + '.json')
  expect(JSON.parse(readFileSync(savedFile, 'utf8')).text).toBe('neu')
})

it('weist ungültige Projekte und Pfade ab', () => {
  const store = new EditorDrafts(root)
  expect(() => store.list('../../fremd')).toThrow(/Projekt/)
  const project = randomUUID()
  expect(() => store.saveDraft({ ...draft(project, 'a.ts', 'x'), project: 'kein-uuid' })).toThrow()
  expect(() => store.removeDraft({ project: 'kein-uuid', path: 'a.ts' })).toThrow()
  const outside = join(root, 'ausserhalb')
  mkdirSync(outside)
  expect(() => store.saveDraft(draft(project, '../ausserhalb/a.ts', 'x'))).not.toThrow()
  expect(() => readdirSync(outside)).not.toThrow()
  expect(readdirSync(outside)).toHaveLength(0)
})

it('speichert und liest die Editor-Sitzung je Projekt', () => {
  const store = new EditorDrafts(root)
  const project = randomUUID()
  const other = randomUUID()
  expect(store.readSession(project)).toBeNull()
  const saved = store.saveSession({
    project,
    tabs: [{ path: 'a.ts', cursor: { line: 2, column: 3, offset: 5 }, scrollTop: 42 }],
    active: 'a.ts',
    closed: ['b.ts'],
  })
  expect(saved.updated).toBeGreaterThan(0)
  expect(store.readSession(project)).toMatchObject({
    tabs: [{ path: 'a.ts', cursor: { line: 2, column: 3 }, scrollTop: 42 }],
    active: 'a.ts',
    closed: ['b.ts'],
  })
  expect(new EditorDrafts(root).readSession(project)?.active).toBe('a.ts')
  expect(store.readSession(other)).toBeNull()
  writeFileSync(join(root, project, 'session.json'), '{kaputt')
  expect(store.readSession(project)).toBeNull()
})
