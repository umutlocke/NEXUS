import { it, expect, vi } from 'vitest'
import { terminalAction } from '../shared/api'
import { randomUUID } from 'node:crypto'
import { Terminals } from '../core/terminals'
const id = randomUUID()
it('akzeptiert keine Dateipfade oder Startargumente aus dem Renderer', () => {
  const sessions = new Terminals(process.cwd(), () => {})
  expect(() => sessions.dispatch({ type: 'open', id, shell: '../user.exe' })).toThrow('Shell')
  expect(() =>
    terminalAction.parse({ type: 'open', id, shell: 'CMD', args: ['/c', 'echo'] }),
  ).toThrow()
})
it('begrenzt Terminalgröße und Eingabe', () => {
  expect(() => terminalAction.parse({ type: 'resize', id, cols: 0, rows: 24 })).toThrow()
  expect(() => terminalAction.parse({ type: 'write', id, data: 'x'.repeat(65537) })).toThrow()
  expect(() => terminalAction.parse({ type: 'write', id: 'unbekannt', data: 'x' })).toThrow()
})
it('isoliert Sitzungen und erlaubt wiederholtes Schließen', () => {
  const sessions = new Terminals(process.cwd(), () => {})
  expect(() => sessions.dispatch({ type: 'write', id, data: 'x' })).toThrow('Sitzung')
  sessions.dispatch({ type: 'close', id })
  sessions.dispose()
})
it.runIf(process.platform === 'win32')(
  'gibt nach dem Ende einer Shell alle Pipes und Threads frei',
  async () => {
    const ended = new Set<string>()
    const sessions = new Terminals(process.cwd(), (e) => {
      if ('exitCode' in e) ended.add(e.id)
    })
    const held = () =>
      process.getActiveResourcesInfo().filter((x) => /^(PipeWrap|MessagePort)$/.test(x)).length
    const before = held()
    const ids = Array.from({ length: 4 }, () => randomUUID())
    for (const id of ids) sessions.dispatch({ type: 'open', id, shell: 'CMD' })
    await vi.waitFor(() => expect(held()).toBeGreaterThan(before))
    // Two shells end themselves, two are closed.
    for (const id of ids.slice(0, 2)) sessions.dispatch({ type: 'write', id, data: 'exit\r' })
    for (const id of ids.slice(2)) sessions.dispatch({ type: 'close', id })
    await vi.waitFor(() => expect(ended.size).toBeGreaterThanOrEqual(2), { timeout: 15000 })
    await vi.waitFor(() => expect(held()).toBeLessThanOrEqual(before), { timeout: 15000 })
  },
  // Starting and draining real shells takes seconds on Windows.
  40000,
)
