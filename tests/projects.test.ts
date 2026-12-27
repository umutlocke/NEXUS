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
it('begrenzt Größe und Kodierung', () => {
  const { p, id } = setup()
  for (const data of [Buffer.from([255]), Buffer.from([0]), Buffer.alloc(262145, 65)]) {
    writeFileSync(join(root, 'too'), data)
    expect(() => p.source({ id, path: 'too' })).toThrow()
  }
})
