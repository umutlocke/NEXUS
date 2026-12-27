import { plan } from '../shared/plan'
import { History } from '../core/history'
import { TaskRunner } from '../core/runner'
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
it('liefert beiden Profilen dieselbe freigegebene Anleitung', async () => {
  const h = new History(':memory:')
  try {
    const position = h.team.save({
      type: 'position',
      name: 'Test',
      unit: null,
      policy: { online: 'allow', review: 'allow', context: 'allow', contact: 'allow' },
    })
    const ids = ['Atlas', 'Nova'].map((name) =>
      h.team.save({
        type: 'agent',
        name,
        position,
        provider: 'codex',
        instructions: '',
        model: '',
      }),
    )
    const task = h.tasks.save({
      form: {
        title: 'Test',
        criteria: 'ok',
        owner: ids[0],
        reviewer: ids[1],
        skillIds: ['summary'],
      },
    })
    const runtime = catalog('skills')
    const prompts: string[] = []
    const runner = new TaskRunner(
      h,
      async (_, prompt) => {
        prompts.push(prompt)
        return 'OK'
      },
      () => {},
      () => true,
      () => true,
      runtime,
    )
    await runner.start({
      type: 'start',
      id: task.id,
      version: task.version,
      plan: JSON.stringify(plan(task, h.team.list(), () => true, runtime)),
    })
    expect(prompts.map((p) => JSON.parse(p).skills.map((s: { id: string }) => s.id))).toEqual([
      ['summary'],
      ['summary'],
    ])
  } finally {
    h.close()
  }
})
