import { it, expect } from 'vitest'
import { Preview } from '../core/preview'
import { parse } from '../core/providers'

const delta = (text: string, type = 'text_delta') =>
  JSON.stringify({
    type: 'stream_event',
    event: { type: 'content_block_delta', delta: { type, text } },
  }) + '\n'
it('setzt getrennte Claude-Pakete zusammen und zeigt nur Text', () => {
  const seen: string[] = []
  const stream = new Preview('claude', (s) => seen.push(s))
  const packet = delta('Grüße')
  stream.push(packet.slice(0, 12))
  expect(seen).toEqual([])
  stream.push(packet.slice(12))
  stream.push(delta('intern', 'thinking_delta') + delta('!'))
  expect(seen).toEqual(['Grüße', 'Grüße!'])
})
it('liest nur das bestätigte Claude-Endergebnis', () => {
  const end = JSON.stringify({ type: 'result', subtype: 'success', result: 'fertig' })
  expect(parse('claude', delta('vorläufig') + end + '\n{"type":"system"}\n')).toBe('fertig')
  expect(() => parse('claude', delta('vorläufig'))).toThrow()
})
it('ersetzt Codex-Zwischenstände und ignoriert Werkzeugausgaben', () => {
  const seen: string[] = []
  const stream = new Preview('codex', (s) => seen.push(s))
  const line = (type: string, text: string) =>
    JSON.stringify({ type: 'item.updated', item: { type, text } }) + '\r\n'
  stream.push(line('agent_message', 'Start'))
  stream.push(line('command_execution', 'nicht anzeigen'))
  stream.push(line('agent_message', 'Start und Ende'))
  expect(seen).toEqual(['Start', 'Start und Ende'])
})
it('begrenzt auch die vorläufige Anzeige', () => {
  let seen = ''
  const stream = new Preview('claude', (text) => {
    seen = text
  })
  stream.push(delta('a'.repeat(50000)))
  expect(seen).toHaveLength(48000)
})
