import { vi } from 'vitest'
import { History } from '../core/history'

export const info = {
  details: { format: 'gguf' },
  model_info: { architecture: 'test' },
  capabilities: ['completion'],
  thinking: { values: [true, false] },
}
export const encode = (text: string) => new TextEncoder().encode(text)
export const sse = (value: object) => 'data: ' + JSON.stringify(value) + '\n\n'
export const sseReply = (text: string, usage?: number) =>
  sse({ choices: [{ delta: { role: 'assistant' } }] }) +
  sse({ choices: [{ delta: { content: '' } }] }) +
  sse({ choices: [{ delta: { content: text } }] }) +
  sse({ choices: [{ delta: {}, finish_reason: 'stop' }] }) +
  (usage === undefined ? '' : sse({ choices: [], usage: { total_tokens: usage } })) +
  'data: [DONE]\n\n'
export const ollamaLine = (value: object) => JSON.stringify(value) + '\n'

export type Captured = {
  url: string
  origin: string
  path: string
  method: string
  redirect: RequestRedirect | undefined
  headers: Headers
  body: any
}
export function stubFetch(
  handler: (call: Captured, init: RequestInit) => Response | Promise<Response>,
) {
  const calls: Captured[] = []
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const call: Captured = {
      url: url.href,
      origin: url.origin,
      path: url.pathname,
      method: init.method ?? 'GET',
      redirect: init.redirect,
      headers: new Headers(init.headers),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    }
    calls.push(call)
    return handler(call, init)
  })
  vi.stubGlobal('fetch', fn)
  return calls
}

export function observe<T>(promise: Promise<T>) {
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

export async function settle() {
  for (let i = 0; i < 16; i++) await Promise.resolve()
}

const stores: History[] = []
export function store() {
  const db = new History(':memory:')
  stores.push(db)
  return db
}
export function position(db: History) {
  return db.team.save({
    type: 'position',
    name: 'Technik',
    unit: null,
    policy: { online: 'deny', review: 'allow', context: 'allow' },
  })
}
export function closeStores() {
  for (const db of stores.splice(0)) {
    try {
      db.close()
    } catch {
      /* Bereits geschlossen. */
    }
  }
}

/** Stream with controlled chunks and abort propagation, for deterministic timeout tests. */
export class FakeStream {
  canceled = 0
  readonly body: ReadableStream<Uint8Array>
  private controller!: ReadableStreamDefaultController<Uint8Array>
  private ended = false
  private signal?: AbortSignal
  private readonly onAbort = () => this.fail(this.signal?.reason)

  constructor() {
    this.body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.controller = controller
      },
      cancel: () => {
        this.canceled++
        this.detach()
      },
    })
  }

  get locked() {
    return this.body.locked
  }

  attach(signal?: AbortSignal) {
    this.signal = signal
    if (!signal) return
    if (signal.aborted) this.fail(signal.reason)
    else signal.addEventListener('abort', this.onAbort, { once: true })
  }

  response() {
    return new Response(this.body, { status: 200 })
  }

  send(text: string) {
    if (!this.ended) this.controller.enqueue(encode(text))
  }

  finish() {
    if (this.ended) return
    this.ended = true
    this.detach()
    try {
      this.controller.close()
    } catch {
      /* Stream war bereits beendet. */
    }
  }

  private fail(reason: unknown) {
    if (this.ended) return
    this.ended = true
    this.detach()
    try {
      this.controller.error(reason)
    } catch {
      /* Stream war bereits beendet. */
    }
  }

  private detach() {
    this.signal?.removeEventListener('abort', this.onAbort)
  }
}
