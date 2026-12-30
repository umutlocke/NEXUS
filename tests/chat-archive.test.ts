import { it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
// @ts-ignore independent local Node utility
import { archive, parse } from '../chat-archive.mjs'
it('limits transcripts to visible text', () => {
  const row = (type: string) =>
    JSON.stringify({
      type: 'assistant',
      timestamp: 0,
      message: { role: 'assistant', content: [{ type, text: 'private' }] },
    })
  expect(parse(row('thinking'), 'Claude')).toBeUndefined()
  expect(parse(row('tool_use'), 'Claude')).toBeUndefined()
  expect(parse(row('text'), 'Claude').body).toBe('private')
  expect(
    parse(JSON.stringify({ type: 'event_msg', payload: { type: 'user_message' } }), 'Codex'),
  ).toBeUndefined()
})
it('imports exports once, links tasks and reacts to Git history without overwriting edits', () => {
  const home = mkdtempSync(join(tmpdir(), 'nexus-chat-'))
  try {
    const v = join(home, 'Documents', 'Vault')
    const tasks = join(v, 'Projektstände', '123456789abc', 'docs', 'ki-agenten')
    mkdirSync(tasks, { recursive: true })
    mkdirSync(join(v, 'Git-Verlauf'))
    writeFileSync(join(tasks, 'FREEBUFF.md'), '| J07 · offen |')
    const run = () => archive(home, v, home)
    run()
    const file = join(home, 'Documents', 'NEXUS Freebuff Import', 'NEXUS-J07.md')
    writeFileSync(file, 'abcdef1')
    expect(run().sessions).toBe(1)
    writeFileSync(join(v, 'Git-Verlauf', 'abcdef123456.md'), '# J07')
    expect(run().tasks).toBe(1)
    const f = join(v, 'NEXUS-Chats', 'Aufgaben', 'J07.md')
    expect(readFileSync(f, 'utf8')).toContain('[[Git-Verlauf/abcdef123456]]')
    writeFileSync(f, 'Eigene Notiz')
    expect(run().errors).toContain('Aufgaben/J07')
    expect(readFileSync(f, 'utf8')).toBe('Eigene Notiz')
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  }
})
it('legt keine Chats in einem Git-Ordner ab', () => {
  const home = mkdtempSync(join(tmpdir(), 'nexus-chat-'))
  try {
    const vault = join(home, 'Projekt', 'Vault')
    mkdirSync(vault, { recursive: true })
    mkdirSync(join(home, 'Projekt', '.git'))
    expect(() => archive(home, vault, home)).toThrow('Git-Ordner')
    expect(readdirSync(vault)).toEqual([])
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  }
})
