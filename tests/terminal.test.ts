import { it, expect } from 'vitest'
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
