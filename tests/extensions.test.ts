import { expect, it } from 'vitest'
import { probeAll, geminiVersion } from '../core/extensions'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
it('isolates unavailable and stalled providers', async () => {
  const result = await probeAll(async (p) => {
    if (p === 'codex') throw Error()
    if (p === 'studio') return new Promise<never>(() => {})
    return { ready: true, label: 'Test', version: '1' }
  }, 20)
  expect(result.codex.ready).toBe(false)
  expect(result.studio.ready).toBe(false)
  expect(result.claude.ready && result.ollama.ready).toBe(true)
})
it('only reports official npm metadata without executing commands', async () => {
  const root = mkdtempSync(join(tmpdir(), 'nexus-ext-'))
  try {
    const dir = join(root, 'node_modules', '@google', 'gemini-cli')
    mkdirSync(dir, { recursive: true })
    expect(await geminiVersion([root])).toBe('')
    const file = join(dir, 'package.json')
    writeFileSync(file, JSON.stringify({ name: 'other', version: '1.2.3' }))
    expect(await geminiVersion([root])).toBe('')
    writeFileSync(file, JSON.stringify({ name: '@google/gemini-cli', version: '1.2.3' }))
    expect(await geminiVersion([root])).toBe('1.2.3')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
