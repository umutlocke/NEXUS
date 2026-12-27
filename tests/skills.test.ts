import { it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { catalog } from '../core/skills'
import { selectSkills } from '../shared/skills'
it('isoliert ungültige Dateien und doppelte Kennungen', () => {
  const root = mkdtempSync(join(tmpdir(), 'nexus-catalog-'))
  const valid = readFileSync('skills/math/SKILL.md')
  for (const [dir, bytes] of Object.entries({
    math: valid,
    copy: valid,
    bad: Buffer.from([255]),
    huge: Buffer.alloc(8200),
    'bad name': valid,
  })) {
    mkdirSync(join(root, dir))
    writeFileSync(join(root, dir, 'SKILL.md'), bytes)
  }
  expect(catalog(root).skills.map((s) => s.id)).toEqual(['math'])
  expect(catalog(root).rejected.length).toBe(4)
})
it('verwendet nur explizite oder passende Skills', () => {
  const { skills } = catalog('skills')
  expect(skills.length).toBeGreaterThanOrEqual(3)
  expect(selectSkills([], false, 'Code prüfen', skills)).toEqual([])
  expect(selectSkills([], true, 'Code prüfen', skills).some((s) => s.id === 'review')).toBe(true)
  expect(() => selectSkills(['weg'], false, '', skills)).toThrow()
})
