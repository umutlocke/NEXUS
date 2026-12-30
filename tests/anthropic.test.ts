import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createServer } from 'node:http'
import { anthropic } from '../core/anthropic'
import type { Secrets } from '../core/secrets'

const real = globalThis.fetch
const p = {} as { api: Pick<Secrets, 'use'> }
const key = 'dummy-private-value'

const frame = (type: string, data = {}) =>
  'data: ' + JSON.stringify({ type, index: 0, ...data }) + '\r\n\r\n'
const delta = (text: string) =>
  frame('content_block_delta', { delta: { type: 'text_delta', text } })
const start =
  frame('message_start', {
    message: {
      usage: {
        input_tokens: 3,
        cache_creation_input_tokens: 2,
        cache_read_input_tokens: 5,
        output_tokens: 1,
      },
    },
  }) +
  frame('ping') +
  frame('content_block_start', { content_block: { type: 'text' } })
const end = (output_tokens?: number, stop_reason = 'end_turn') =>
  frame('content_block_stop') +
  frame('message_delta', { delta: { stop_reason }, usage: { output_tokens } }) +
  frame('message_stop')
let status = 200,
  body = '',
  hang = false,
  received: any,
  requests = 0
const server = createServer(async (req, res) => {
  requests++
  let input = ''
  for await (const part of req) input += part
  received = { body: JSON.parse(input), auth: req.headers['x-api-key'] }
  res.writeHead(status, { 'Content-Type': 'text/event-stream', Location: '/bad' })
  res.write(body.slice(0, 8))
  if (!hang) res.end(body.slice(8))
})
beforeEach(async () => {
  status = 200
  body = start + delta('Grüße') + delta('!') + end(7)
  hang = false
  requests = 0
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error()
  vi.stubGlobal('fetch', (url: string, options: RequestInit) => {
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    return real('http://127.0.0.1:' + address.port, options)
  })
  p.api = {
    use: async (slot, work) => {
      expect(slot).toBe('anthropic')
      return work(key)
    },
  }
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})
function call(controller = new AbortController(), publish = vi.fn(), report = vi.fn()) {
  return anthropic(p.api, 'Test', controller.signal, publish, 'claude-sonnet-4-6', report)
}
it('streamt kumulativ und meldet nur gemessene Tokens', async () => {
  const publish = vi.fn(),
    report = vi.fn()
  expect(await call(undefined, publish, report)).toBe('Grüße!')
  expect(publish.mock.calls).toEqual([['Grüße'], ['Grüße!']])
  expect(report.mock.calls).toEqual([[{ tokens: 17 }]])
  expect(received).toEqual({
    auth: key,
    body: {
      messages: [{ role: 'user', content: 'Test' }],
      model: 'claude-sonnet-4-6',
      stream: true,
      max_tokens: 4096,
    },
  })
})
it.each([
  [401, 'Schlüssel'],
  [429, 'Kontingent'],
  [307, 'Verbindung'],
  [500, 'Verbindung'],
] as const)('HTTP %i ohne Wiederholung', async (code, msg) => {
  status = code
  body = key
  await expect(call()).rejects.toThrow(msg)
  expect(requests).toBe(1)
})
it('bricht bei fehlendem Abschluss ab', async () => {
  body = start + delta('Teil')
  await expect(call()).rejects.toThrow('Verbindung')
})
it('fehlender Verbrauch bleibt unbekannt', async () => {
  body = start + delta('OK') + end()
  const report = vi.fn()
  await call(undefined, undefined, report)
  expect(report).toHaveBeenCalledWith({})
})
it.each(['Nutzer', 'Zeitlimit'])('beendet offenen Stream bei %s', async (reason) => {
  hang = true
  const c = new AbortController()
  if (reason === 'Zeitlimit') vi.spyOn(AbortSignal, 'timeout').mockReturnValue(c.signal)
  const task = call(reason === 'Nutzer' ? c : undefined)
  const check = expect(task).rejects.toThrow(reason)
  await vi.waitFor(() => expect(requests).toBe(1))
  c.abort(Error(reason))
  await check
})

it('meldet gemessene Token bei abgeschnittener Ausgabe', async () => {
  body = start + delta('Teil') + end(4, 'max_tokens')
  const report = vi.fn()
  await expect(call(undefined, undefined, report)).rejects.toThrow('vollständig')
  expect(report.mock.calls).toEqual([[{ tokens: 14 }]])
})
it('verwirft einen Streamfehler ohne interne Details', async () => {
  body = start + delta('Teil') + frame('error', { error: { message: key } })
  await expect(call()).rejects.toThrow('Verbindung')
  expect(requests).toBe(1)
})
