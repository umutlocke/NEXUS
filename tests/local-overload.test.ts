import { createServer, type ServerResponse } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { afterEach, expect, it, vi } from 'vitest'
import { localChat } from '../core/local'
import { LocalTimeoutError } from '../core/local-timeouts'

// The real connection of NEXUS against an artificial, overloaded LM Studio. Never uses port 1234.
let server: ReturnType<typeof createServer> | undefined
afterEach(async () => {
  vi.unstubAllGlobals()
  server?.closeAllConnections()
  await new Promise<void>((done) => (server ? server.close(() => done()) : done()))
  server = undefined
})
const data = (event: object) => 'data: ' + JSON.stringify(event) + '\n\n'
const text = (content: string) => data({ choices: [{ delta: { content } }] })
const finish = (reason: string) =>
  data({ choices: [{ delta: {}, finish_reason: reason }] }) + 'data: [DONE]\n\n'

async function studio(answer: (prompt: string, response: ServerResponse) => unknown) {
  let open = 0
  server = createServer(async (request, response) => {
    if (request.method === 'GET')
      return response.end(
        JSON.stringify({ models: [{ type: 'llm', loaded_instances: [{ id: 'qwen/test' }] }] }),
      )
    let body = ''
    for await (const part of request) body += part
    await answer(JSON.parse(body).messages[0].content, response)
  })
  server.on('connection', (socket) => {
    open++
    socket.once('close', () => open--)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const real = globalThis.fetch
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
    const url = new URL(input)
    if (url.origin !== 'http://127.0.0.1:1234') throw Error('Unerwartetes Ziel')
    return real(origin + url.pathname, init)
  })
  return { open: () => open }
}
const call = (prompt: string, timeouts = {}) => {
  const seen: string[] = []
  const answer = localChat(
    'studio',
    'qwen/test',
    prompt,
    new AbortController().signal,
    (part) => seen.push(part),
    undefined,
    undefined,
    { connectMs: 2000, firstContentMs: 2000, idleMs: 2000, totalMs: 5000, ...timeouts },
  )
  return { answer, seen }
}

/** One free place, as with "parallel: 1". Further requests wait without response headers. */
const onePlace = (ms: number) => {
  let before = Promise.resolve()
  return (prompt: string, response: ServerResponse) => {
    before = before.then(async () => {
      if (response.destroyed) return
      response.write(text('Antwort ' + prompt))
      await new Promise((done) => setTimeout(done, ms))
      response.end(finish('stop'))
    })
    return before
  }
}

it('beantwortet wartende Aufrufe nacheinander, wenn das Modell nur einen Platz hat', async () => {
  const { open } = await studio(onePlace(50))
  const answers = await Promise.all(['A', 'B', 'C'].map((name) => call(name).answer))
  expect(answers).toEqual(['Antwort A', 'Antwort B', 'Antwort C'])
  await vi.waitFor(() => expect(open()).toBe(0))
})
it('bricht nur den wartenden Aufruf ab und lässt den laufenden zu Ende schreiben', async () => {
  const { open } = await studio(onePlace(600))
  const first = call('A')
  await vi.waitFor(() => expect(first.seen).toHaveLength(1))
  const second = call('B', { connectMs: 150 })
  const error = await second.answer.catch((e) => e)
  expect(error).toBeInstanceOf(LocalTimeoutError)
  expect(error.stage).toBe('connect')
  expect(second.seen).toEqual([])
  expect(await first.answer).toBe('Antwort A')
  await vi.waitFor(() => expect(open()).toBe(0))
})
it('meldet Speichermangel vor und während der Antwort als Fehler und gibt die Verbindung frei', async () => {
  const secret = 'failed to allocate C:/geheim/modell.gguf'
  const { open } = await studio((prompt, response) => {
    if (prompt === 'vorher') {
      response.statusCode = 500
      return response.end(JSON.stringify({ error: secret }))
    }
    response.write(text('Halbe Antw'))
    response.end(data({ error: { message: secret } }))
  })
  for (const prompt of ['vorher', 'mittendrin']) {
    const error = await call(prompt).answer.catch((e) => e)
    expect(error, prompt).toBeInstanceOf(Error)
    expect(error.message, 'keine Texte des Dienstes').not.toContain('geheim')
  }
  await vi.waitFor(() => expect(open()).toBe(0))
})
it('gibt eine am Kontextende gekürzte Antwort nicht als vollständig aus', async () => {
  const { open } = await studio((_, response) =>
    response.end(text('Nur der Anf') + finish('length')),
  )
  await expect(call('lang').answer).rejects.toThrow()
  await vi.waitFor(() => expect(open()).toBe(0))
})
