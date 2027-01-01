import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { LocalTools } from '../core/local-tools'
import { policy } from '../shared/api'
let db: History, tools: LocalTools, root: string, id: string, position: string
const signal = new AbortController().signal
beforeEach(() => {
  db = new History(':memory:')
  root = mkdtempSync(join(tmpdir(), 'nexus-k12-'))
  writeFileSync(join(root, 'a.txt'), 'Ä\r\nB')
  writeFileSync(join(root, 'mcp.json'), '{"enabled":true}')
  id = db.projects.add(root)[0].id
  position = db.team.save({
    type: 'position',
    name: 'Test',
    unit: null,
    policy: policy.parse({ filesRead: 'allow', context: 'allow', online: 'deny', review: 'deny' }),
  })
  const agent = db.team.save({
    type: 'agent',
    position,
    name: 'Ada',
    model: 'mini',
    provider: 'ollama',
    instructions: '',
  })
  tools = new LocalTools(db, id, agent)
})
afterEach(() => {
  vi.restoreAllMocks()
  db.close()
  rmSync(root, { recursive: true, force: true })
})
it('ignoriert Projektkonfiguration und trennt Freigaben', () => {
  const list = () => tools.call('project.list', { path: '' }, signal)
  expect(list).toThrow('gesperrt')
  tools.enable('project.list')
  expect(list()).toContainEqual({ name: 'a.txt', folder: false })
  expect(() => tools.call('project.stats', { path: 'a.txt' }, signal)).toThrow('gesperrt')
  tools.revoke()
  expect(list).toThrow('gesperrt')
})
it('gibt nur Statistik aus und prüft Rechte bei jedem Aufruf', () => {
  tools.enable('project.stats')
  const run = () => tools.call('project.stats', { path: 'a.txt' }, signal)
  expect(run()).toEqual({ lines: 2, bytes: 5 })
  for (const level of ['ask', 'deny'] as const) {
    db.rights.set(id, position, 'filesRead', level)
    expect(run).toThrow('Freigabe')
  }
})
it('verweigert fremde Parameter, Ausbrüche und abgebrochene Aufträge', () => {
  tools.enable('project.stats')
  for (const input of [{ id, path: 'a.txt' }, { path: '../a.txt' }, { path: '.env' }])
    expect(() => tools.call('project.stats', input, signal)).toThrow()
  expect(() => tools.call('shell', {}, signal)).toThrow()
  expect(() => tools.call('project.stats', { path: 'a.txt' }, AbortSignal.abort())).toThrow()
})
it('verwirft ungültige oder verspätete Ergebnisse', () => {
  tools.enable('project.list')
  const list = () => tools.call('project.list', { path: '' }, signal)
  vi.spyOn(db.projects, 'entries').mockReturnValueOnce([{ name: '', folder: false }])
  expect(list).toThrow()
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.spyOn(db.projects, 'entries').mockImplementation(() => {
    now = 3000
    return []
  })
  expect(list).toThrow('Zeitlimit')
})
