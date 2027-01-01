import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { localChat } from '../core/local'
import type { LocalTimeoutConfig } from '../core/local-timeouts'

const info = {
  details: { format: 'gguf' },
  model_info: { architecture: 'test' },
  capabilities: ['completion'],
  thinking: { values: [true, false] },
}
const line = (value: object) => JSON.stringify(value) + '\n'
const content = (text: string, extra: object = {}) =>
  line({ message: { role: 'assistant', content: text }, ...extra })
const timeouts: Partial<LocalTimeoutConfig> = {
  connectMs: 1_000,
  firstContentMs: 1_000,
  idleMs: 250,
  totalMs: 4_000,
}

let openServer: ReturnType<typeof createServer> | undefined
afterEach(async () => {
  vi.unstubAllGlobals()
  if (!openServer) return
  const server = openServer
  openServer = undefined
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

async function waitFor(check: () => boolean, ms = 2_000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (check()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw Error('Bedingung nicht innerhalb des Testlimits erreicht.')
}

/** A real localhost HTTP server that imitates Ollama; port 11434 is never used. */
async function start() {
  let active = 0
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const part of req) chunks.push(Buffer.from(part))
    const body = Buffer.concat(chunks).toString()
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'mini', size: 10 }] }))
    if (req.url === '/api/show') return res.end(JSON.stringify(info))
    if (req.url !== '/api/chat') {
      res.statusCode = 404
      return res.end('{}')
    }
    const prompt = String(JSON.parse(body).messages[0].content)
    res.setHeader('Content-Type', 'application/x-ndjson')
    res.setHeader('Connection', 'close')
    if (prompt === 'Erfolg' || prompt === 'Parallel-Erfolg') {
      res.write(content('A'))
      setTimeout(() => {
        if (!res.destroyed) res.end(content('B', { done: true }))
      }, 25)
      return
    }
    if (prompt === 'Bruch') {
      res.write(content('A'))
      setTimeout(() => res.socket?.destroy(), 25)
      return
    }
    // Hält die Antwort offen und sendet nur leere Keep-alive-Zeilen.
    res.write(content('A'))
    const timer = setInterval(() => {
      if (!res.destroyed)
        res.write(line({ message: { role: 'assistant', content: '' } }))
    }, 25)
    res.once('close', () => clearInterval(timer))
  })
  server.on('connection', (socket) => {
    active++
    socket.once('close', () => active--)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  openServer = server
  const origin = 'http://127.0.0.1:' + (server.address() as { port: number }).port
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.origin !== 'http://127.0.0.1:11434') throw Error('Unerwarteter Ursprung: ' + url.origin)
    return realFetch(origin + url.pathname, init)
  })
  return { activeConnections: () => active }
}

describe('lokale Zeitlimits mit echtem HTTP-Server', () => {
  it('gibt Streams und Verbindungen nach Erfolg, Inaktivität, Abbruch und Bruch frei', async () => {
    const server = await start()
    const call = (
      prompt: string,
      signal: AbortSignal,
      publish: (text: string) => void = () => {},
    ) => localChat('ollama', 'mini', prompt, signal, publish, undefined, undefined, timeouts)

    expect(await call('Erfolg', new AbortController().signal)).toBe('AB')
    await waitFor(() => server.activeConnections() === 0)

    const paused = call('Pause', new AbortController().signal)
    await expect(paused).rejects.toMatchObject({ stage: 'idle', limitMs: 250 })
    await expect(paused).rejects.toThrow('ohne neue Textausgabe')
    await waitFor(() => server.activeConnections() === 0)

    const manual = new AbortController()
    const publish = vi.fn()
    const aborted = call('Abbruch', manual.signal, publish)
    await vi.waitFor(() => expect(publish).toHaveBeenCalledWith('A'), { timeout: 1_000 })
    manual.abort()
    await expect(aborted).rejects.toThrow('Lokaler Modellaufruf abgebrochen.')
    await waitFor(() => server.activeConnections() === 0)

    await expect(call('Bruch', new AbortController().signal)).rejects.toThrow(
      'Verbindung während der Antwort unterbrochen',
    )
    await waitFor(() => server.activeConnections() === 0)
  }, 8_000)

  it('beendet parallele echte Aufrufe unabhängig und schließt beide Verbindungen', async () => {
    const server = await start()
    const results = await Promise.allSettled([
      localChat(
        'ollama',
        'mini',
        'Parallel-Erfolg',
        new AbortController().signal,
        () => {},
        undefined,
        undefined,
        timeouts,
      ),
      localChat(
        'ollama',
        'mini',
        'Parallel-Pause',
        new AbortController().signal,
        () => {},
        undefined,
        undefined,
        timeouts,
      ),
    ])
    expect(results[0]).toMatchObject({ status: 'fulfilled', value: 'AB' })
    expect(results[1].status).toBe('rejected')
    if (results[1].status === 'rejected')
      expect(results[1].reason).toMatchObject({ stage: 'idle', limitMs: 250 })
    await waitFor(() => server.activeConnections() === 0)
  }, 8_000)
})
