import { afterEach, describe, expect, it, vi } from 'vitest'
import { History } from '../core/history'
import { discover, localChat } from '../core/local'
import { LOCAL_TIMEOUT_DEFAULTS, LocalTimeoutError } from '../core/local-timeouts'
import type { Local } from '../shared/models'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const info = {
  details: { format: 'gguf' },
  model_info: { architecture: 'test' },
  capabilities: ['completion'],
  thinking: { values: [true, false] },
}
const encode = (text: string) => new TextEncoder().encode(text)
const ollamaLine = (value: object) => JSON.stringify(value) + '\n'
const ollamaContent = (text: string, extra: object = {}) =>
  ollamaLine({ message: { role: 'assistant', content: text }, ...extra })
const sse = (value: object) => 'data: ' + JSON.stringify(value) + '\n\n'

/** A programmable stand-in for Ollama or LM Studio; no real model or service is contacted. */
class SimSession {
  readonly prompt: string
  readonly response: Promise<Response>
  canceled = 0
  private readonly stream: ReadableStream<Uint8Array>
  private controller!: ReadableStreamDefaultController<Uint8Array>
  private resolveResponse!: (response: Response) => void
  private rejectResponse!: (error: unknown) => void
  private headersOpen = false
  private ended = false
  private readonly signal?: AbortSignal
  private readonly onAbort: () => void

  constructor(prompt: string, signal?: AbortSignal) {
    this.prompt = prompt
    this.signal = signal
    this.response = new Promise<Response>((resolve, reject) => {
      this.resolveResponse = resolve
      this.rejectResponse = reject
    })
    this.stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.controller = controller
      },
      cancel: () => {
        this.canceled++
        this.removeAbort()
      },
    })
    this.onAbort = () => {
      const reason: unknown = signal?.reason ?? new DOMException('Aborted', 'AbortError')
      if (!this.headersOpen) {
        this.headersOpen = true
        this.rejectResponse(reason)
        return
      }
      if (!this.ended) {
        this.ended = true
        try {
          this.controller.error(reason)
        } catch {
          /* Stream war bereits beendet. */
        }
      }
    }
    if (signal) {
      if (signal.aborted) this.onAbort()
      else signal.addEventListener('abort', this.onAbort, { once: true })
    }
  }

  get locked() {
    return this.stream.locked
  }

  open() {
    if (this.headersOpen) return
    this.headersOpen = true
    this.resolveResponse(new Response(this.stream, { status: 200 }))
  }

  fail(error: unknown = new TypeError('fetch failed')) {
    if (this.headersOpen) return
    this.headersOpen = true
    this.removeAbort()
    this.rejectResponse(error)
  }

  send(text: string) {
    if (this.ended) throw Error('Simulierter Stream ist bereits beendet.')
    this.controller.enqueue(encode(text))
  }

  end() {
    if (this.ended) return
    this.ended = true
    this.removeAbort()
    try {
      this.controller.close()
    } catch {
      /* Stream war bereits beendet. */
    }
  }

  drop() {
    if (this.ended) return
    this.ended = true
    this.removeAbort()
    this.controller.error(new TypeError('socket terminated'))
  }

  private removeAbort() {
    this.signal?.removeEventListener('abort', this.onAbort)
  }
}

function fakeServer(provider: Local) {
  const waiters = new Map<string, (session: SimSession) => void>()
  const ready = new Map<string, SimSession>()
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (provider === 'ollama' && url.pathname === '/api/tags')
      return Response.json({ models: [{ name: 'mini', size: 10 }] })
    if (provider === 'ollama' && url.pathname === '/api/show') return Response.json(info)
    if (provider === 'studio' && url.pathname === '/api/v1/models')
      return Response.json({ models: [{ type: 'llm', loaded_instances: [{ id: 'mini' }] }] })
    const chatPath = provider === 'ollama' ? '/api/chat' : '/v1/chat/completions'
    if (url.pathname !== chatPath) throw Error('Unerwarteter lokaler Pfad: ' + url.pathname)
    const body = init?.body ? JSON.parse(String(init.body)) : {}
    const prompt = String(body?.messages?.[0]?.content ?? '')
    const session = new SimSession(prompt, (init?.signal ?? undefined) as AbortSignal | undefined)
    const waiting = waiters.get(prompt)
    if (waiting) {
      waiters.delete(prompt)
      waiting(session)
    } else ready.set(prompt, session)
    return session.response
  })
  vi.stubGlobal('fetch', fetchMock)
  return {
    fetchMock,
    chat(prompt = 'Test') {
      const session = ready.get(prompt)
      if (session) {
        ready.delete(prompt)
        return Promise.resolve(session)
      }
      return new Promise<SimSession>((resolve) => waiters.set(prompt, resolve))
    },
  }
}

function observe<T>(promise: Promise<T>) {
  const state: { done: boolean; value?: T; error?: unknown } = { done: false }
  promise.then(
    (value) => {
      state.value = value
      state.done = true
    },
    (error) => {
      state.error = error
      state.done = true
    },
  )
  return state
}

async function settle() {
  for (let i = 0; i < 12; i++) await Promise.resolve()
}

describe('lokale Zeitphasen mit simuliertem Server', () => {
  it('begrenzt den Modellkatalog und gibt dessen Timer frei', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
        }),
    )
    const result = observe(discover('ollama', undefined, { discoveryMs: 50 }))
    await vi.advanceTimersByTimeAsync(49)
    expect(result.done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    expect(result.error).toMatchObject({ stage: 'discovery', limitMs: 50 })
    expect((result.error as Error).message).toContain('Modellkatalog')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('bricht vor Antwortheadern mit einem eigenen Verbindungsfehler ab', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const result = observe(
      localChat('ollama', 'mini', 'Test', new AbortController().signal, () => {}),
    )
    const session = await server.chat()
    await vi.advanceTimersByTimeAsync(LOCAL_TIMEOUT_DEFAULTS.connectMs - 1)
    expect(result.done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    expect(result.done).toBe(true)
    expect(result.error).toBeInstanceOf(LocalTimeoutError)
    expect(result.error).toMatchObject({
      stage: 'connect',
      limitMs: LOCAL_TIMEOUT_DEFAULTS.connectMs,
    })
    expect((result.error as Error).message).toContain('Verbindungsaufbau')
    expect(session.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('wartet auf die erste inhaltliche Antwort und ignoriert SSE-Keep-alives', async () => {
    vi.useFakeTimers()
    const server = fakeServer('studio')
    const result = observe(
      localChat('studio', 'mini', 'Test', new AbortController().signal, () => {}),
    )
    const session = await server.chat()
    session.open()
    await settle()
    await vi.advanceTimersByTimeAsync(150_000)
    session.send(': keep-alive\n\n')
    session.send('data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n')
    session.send('data: {"choices":[{"delta":{"content":""}}]}\n\n')
    session.send('data: {"choices":[],"usage":{"total_tokens":7}}\n\n')
    await settle()
    await vi.advanceTimersByTimeAsync(29_999)
    expect(result.done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    expect(result.error).toMatchObject({
      stage: 'first-content',
      limitMs: LOCAL_TIMEOUT_DEFAULTS.firstContentMs,
    })
    expect((result.error as Error).message).toContain('erste inhaltliche Antwort')
    expect(session.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('setzt den Inaktivitätszähler nicht durch leere Daten oder Leerzeichen zurück', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const publish = vi.fn()
    const result = observe(
      localChat('ollama', 'mini', 'Test', new AbortController().signal, publish),
    )
    const session = await server.chat()
    session.open()
    await settle()
    session.send(ollamaContent('A'))
    await settle()
    await vi.advanceTimersByTimeAsync(60_000)
    session.send(ollamaLine({ message: { role: 'assistant', content: '' } }))
    session.send(ollamaLine({ message: { thinking: 'nur intern', content: '' } }))
    session.send(ollamaContent('   '))
    session.send('\n')
    await settle()
    await vi.advanceTimersByTimeAsync(29_999)
    expect(result.done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    expect(result.error).toMatchObject({
      stage: 'idle',
      limitMs: LOCAL_TIMEOUT_DEFAULTS.idleMs,
    })
    expect((result.error as Error).message).toContain('ohne neue Textausgabe')
    expect(publish).toHaveBeenCalledWith('A')
    expect(publish).not.toHaveBeenCalledWith('AB')
    expect(session.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('lässt kontinuierliche Ausgabe länger als 180 s laufen und gibt den Stream frei', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const publish = vi.fn()
    const report = vi.fn()
    const result = observe(
      localChat('ollama', 'mini', 'Test', new AbortController().signal, publish, report),
    )
    const session = await server.chat()
    session.open()
    await settle()
    session.send(ollamaContent('a'))
    await settle()
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(60_000)
      session.send(ollamaContent('a'))
      await settle()
    }
    expect(result.done).toBe(false)
    session.send(ollamaContent('!', { done: true, prompt_eval_count: 2, eval_count: 3 }))
    await settle()
    expect(result.done).toBe(true)
    expect(result.error).toBeUndefined()
    expect(result.value).toBe('a'.repeat(21) + '!')
    expect(publish).toHaveBeenCalledTimes(22)
    expect(report).toHaveBeenCalledWith({ tokens: 5 })
    expect(session.canceled).toBe(1)
    expect(session.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('beendet auch kontinuierliche Ausgabe an der absoluten Gesamtlaufzeit', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const result = observe(
      localChat('ollama', 'mini', 'Test', new AbortController().signal, () => {}),
    )
    const session = await server.chat()
    session.open()
    await settle()
    session.send(ollamaContent('a'))
    await settle()
    for (let i = 0; i < 29; i++) {
      await vi.advanceTimersByTimeAsync(60_000)
      session.send(ollamaContent('a'))
      await settle()
    }
    await vi.advanceTimersByTimeAsync(60_000)
    await settle()
    expect(result.error).toMatchObject({
      stage: 'total',
      limitMs: LOCAL_TIMEOUT_DEFAULTS.totalMs,
    })
    expect((result.error as Error).message).toContain('Gesamtlaufzeit')
    expect(session.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('meldet Verbindungsfehler, Abbruch und vorzeitiges Ende unterscheidbar', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')

    const refused = observe(
      localChat('ollama', 'mini', 'Abgelehnt', new AbortController().signal, () => {}),
    )
    const refusedSession = await server.chat('Abgelehnt')
    refusedSession.fail()
    await settle()
    expect((refused.error as Error).message).toBe(
      'Ollama ist nicht erreichbar. Verbindung zum lokalen Dienst fehlgeschlagen.',
    )
    expect(refused.error).not.toBeInstanceOf(LocalTimeoutError)

    const publish = vi.fn()
    const dropped = observe(
      localChat('ollama', 'mini', 'Abbruch', new AbortController().signal, publish),
    )
    const droppedSession = await server.chat('Abbruch')
    droppedSession.open()
    await settle()
    droppedSession.send(ollamaContent('A'))
    await settle()
    droppedSession.drop()
    await settle()
    expect((dropped.error as Error).message).toBe(
      'Ollama hat die Verbindung während der Antwort unterbrochen.',
    )
    expect(publish).toHaveBeenCalledWith('A')
    expect(droppedSession.locked).toBe(false)

    const ended = observe(
      localChat('ollama', 'mini', 'Ende', new AbortController().signal, () => {}),
    )
    const endedSession = await server.chat('Ende')
    endedSession.open()
    await settle()
    endedSession.send(ollamaContent('A'))
    await settle()
    endedSession.end()
    await settle()
    expect((ended.error as Error).message).toBe(
      'Ollama hat die Verbindung vor dem Ende der Antwort geschlossen.',
    )
    expect(endedSession.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('gibt den Stream frei, wenn direkt nach den Antwortheadern abgebrochen wird', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const controller = new AbortController()
    const publish = vi.fn()
    const result = observe(localChat('ollama', 'mini', 'Rand', controller.signal, publish))
    const session = await server.chat('Rand')
    session.open()
    controller.abort()
    await settle()
    expect((result.error as Error).message).toBe('Lokaler Modellaufruf abgebrochen.')
    expect(publish).not.toHaveBeenCalled()
    expect(session.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('erhält manuellen Abbruch und das übergeordnete Auftragslimit', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const manual = new AbortController()
    const publish = vi.fn()
    const aborted = observe(localChat('ollama', 'mini', 'Hand', manual.signal, publish))
    const abortedSession = await server.chat('Hand')
    abortedSession.open()
    await settle()
    abortedSession.send(ollamaContent('A'))
    await settle()
    manual.abort()
    await settle()
    expect((aborted.error as Error).message).toBe('Lokaler Modellaufruf abgebrochen.')
    expect(aborted.error).not.toBeInstanceOf(LocalTimeoutError)
    expect(publish).toHaveBeenCalledTimes(1)
    expect(abortedSession.locked).toBe(false)

    const limited = new AbortController()
    const timedOut = observe(localChat('ollama', 'mini', 'Zeit', limited.signal, () => {}))
    const limitedSession = await server.chat('Zeit')
    limitedSession.open()
    await settle()
    limitedSession.send(ollamaContent('B'))
    await settle()
    limited.abort('zeit')
    await settle()
    expect((timedOut.error as Error).message).toBe('Zeitlimit des Auftrags erreicht.')
    expect(timedOut.error).not.toBeInstanceOf(LocalTimeoutError)
    expect(limitedSession.locked).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('beendet laufende lokale Aufrufe durch den globalen Notstopp', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const db = new History(':memory:')
    let message = ''
    try {
      const added = db.queue.add(
        { kind: 'Aufgabe', item: 'notstopp' },
        {
          run: async (signal) => {
            try {
              await localChat('ollama', 'mini', 'Notstopp', signal, () => {})
              return { state: 'fertig' }
            } catch (error) {
              message = error instanceof Error ? error.message : String(error)
              return { state: 'pausiert', reason: message }
            }
          },
        },
      )
      const session = await server.chat('Notstopp')
      session.open()
      await settle()
      session.send(ollamaContent('A'))
      await settle()
      db.queue.halt()
      await added.done
      await settle()
      expect(message).toBe('Durch Notstopp beendet.')
      const job = db.queue.view().jobs.find((entry) => entry.id === added.id)
      expect(job).toMatchObject({ state: 'pausiert' })
      expect(job?.reason).toContain('Notstopp')
      expect(session.locked).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      db.close()
    }
  })

  it('führt parallele Aufträge mit unabhängigen Zeitlimits und Abbruchsgründen', async () => {
    vi.useFakeTimers()
    const server = fakeServer('ollama')
    const abortC = new AbortController()
    const a = observe(localChat('ollama', 'mini', 'A', new AbortController().signal, () => {}))
    const b = observe(localChat('ollama', 'mini', 'B', new AbortController().signal, () => {}))
    const c = observe(localChat('ollama', 'mini', 'C', abortC.signal, () => {}))
    const [sa, sb, sc] = await Promise.all([server.chat('A'), server.chat('B'), server.chat('C')])
    for (const session of [sa, sb, sc]) {
      session.open()
      await settle()
      session.send(ollamaContent('x'))
      await settle()
    }
    await vi.advanceTimersByTimeAsync(30_000)
    abortC.abort()
    await settle()
    expect((c.error as Error).message).toBe('Lokaler Modellaufruf abgebrochen.')
    expect(a.done).toBe(false)
    expect(b.done).toBe(false)

    await vi.advanceTimersByTimeAsync(30_000)
    sa.send(ollamaContent('y'))
    await settle()
    await vi.advanceTimersByTimeAsync(30_000)
    await settle()
    expect(b.error).toMatchObject({ stage: 'idle', limitMs: LOCAL_TIMEOUT_DEFAULTS.idleMs })
    expect(a.done).toBe(false)

    sa.send(ollamaContent('z'))
    await settle()
    await vi.advanceTimersByTimeAsync(60_000)
    sa.send(ollamaContent('!', { done: true }))
    await settle()
    expect(a.error).toBeUndefined()
    expect(a.value).toBe('xyz!')
    expect(sa.canceled).toBe(1)
    expect([sa, sb, sc].every((session) => !session.locked)).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })
})
