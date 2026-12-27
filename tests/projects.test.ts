import { it, expect, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, linkSync, symlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
let root: string, db: History
function setup() {
  root = mkdtempSync(join(tmpdir(), 'nexus-project-'))
  db = new History(':memory:')
  mkdirSync(join(root, 'src'))
  writeFileSync(join(root, 'src', 'a.ts'), 'Ä\r\n')
  const p = db.projects
  const { id } = p.add(root)[0]
  return { p, id, ref: { id, path: 'src/a.ts' } }
}
afterEach(() => {
  db.close()
  rmSync(root, { recursive: true, force: true })
})
it('verwaltet mehrere Projekte und vergisst nur den Verweis', () => {
  const { p, id, ref } = setup()
  p.add(root)
  expect(p.add(join(root, 'src'))).toHaveLength(2)
  expect(p.source(ref).text).toBe('Ä\r\n')
  expect(p.forget(id)).toHaveLength(1)
  expect(() => p.source(ref)).toThrow()
  expect(p.entries({ id: p.list()[0].id, path: '' })[0].name).toBe('a.ts')
})
it('sperrt Ausbrüche, sensible Dateien und Verknüpfungen', () => {
  const { p, id } = setup()
  writeFileSync(join(root, '.env'), 'privat')
  symlinkSync(join(root, 'src'), join(root, 'link'), 'junction')
  linkSync(join(root, 'src', 'a.ts'), join(root, 'hard'))
  for (const path of [
    '../test',
    '/src',
    'src\\a.ts',
    'src/a.ts:stream',
    '.env',
    'link/a.ts',
    'hard',
    'src/a.ts',
  ])
    expect(() => p.source({ id, path })).toThrow()
  expect(p.entries({ id, path: '' }).map((x) => x.name)).not.toContain('.env')
})
it('bindet Schreibrechte an Projekt und Sitzung und verhindert Überschreiben', () => {
  const { p, id, ref } = setup()
  const version = p.source(ref).version
  expect(() => p.write({ ...ref, version, text: 'x' })).toThrow()
  p.permit(id, () => false)
  expect(() => p.create(ref)).toThrow()
  p.permit(id, () => true)
  expect(() => p.create(ref)).toThrow()
  expect(() => p.create({ id, path: '../test' })).toThrow()
  expect(p.create({ id, path: 'src/neu.md' }).text).toBe('')
  const edited = p.write({ ...ref, version, text: 'neu' })
  expect(edited.undo).toBe(true)
  expect(() => p.write({ ...ref, version, text: 'zweiter Agent' })).toThrow(/extern/)
  expect(p.write({ ...ref, version: edited.version }).text).toBe('Ä\r\n')
  p.permit(id, () => true)
  expect(() => p.write({ ...ref, version, text: 'x' })).toThrow()
})
it('verwirft Rücknahme nach externer Änderung', () => {
  const { p, id, ref } = setup()
  p.permit(id, () => true)
  const edited = p.write({ ...ref, version: p.source(ref).version, text: 'neu' })
  writeFileSync(join(root, 'src', 'a.ts'), 'extern')
  expect(p.source(ref).undo).toBe(false)
  expect(() => p.write({ ...ref, version: edited.version })).toThrow()
  expect(p.source(ref).text).toBe('extern')
})
it('begrenzt Größe und Kodierung', () => {
  const { p, id } = setup()
  for (const data of [Buffer.from([255]), Buffer.from([0]), Buffer.alloc(262145, 65)]) {
    writeFileSync(join(root, 'too'), data)
    expect(() => p.source({ id, path: 'too' })).toThrow()
  }
})
