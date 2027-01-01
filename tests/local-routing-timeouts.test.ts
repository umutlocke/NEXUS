import { afterEach, describe, expect, it, vi } from 'vitest'
import { LOCAL_TIMEOUT_DEFAULTS } from '../core/local-timeouts'
import { FakeStream, sse } from './local-models-helpers'
import { closeBeds, createBed } from './local-routing-fixtures'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  closeBeds()
})

async function timeoutSetup(extra: Record<string, unknown> = {}) {
  const bed = createBed()
  bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
  await bed.refresh()
  const owner = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
    name: 'Studio Langsam',
    tier: 'low',
  })
  const fallback = bed.add('codex', 'codex-mini', {
    name: 'Codex Reserve',
    tier: 'low',
  })
  const task = bed.task('Antwort', 'Kurz', {
    owner: owner.id,
    ...extra,
    routing: {
      localOnly: false,
      pool: [owner.entry, fallback.entry],
      fallback: fallback.id,
    },
  })
  bed.queueRetries(3)
  bed.services.resetCalls()
  const runner = bed.runner()
  return { bed, owner, fallback, task, runner }
}

describe('LOCAL-ROUTING · K09 mit lokalen Zeit- und Auftragslimits', () => {
  it('behält die dokumentierten Standard-Zeitlimits unverändert', () => {
    expect(LOCAL_TIMEOUT_DEFAULTS).toEqual({
      discoveryMs: 6_000,
      connectMs: 180_000,
      firstContentMs: 180_000,
      idleMs: 90_000,
      totalMs: 1_800_000,
    })
  })

  it('pausiert bei Verbindungs-Timeout der lokalen Anbindung mit Zeitüberschreitung', async () => {
    const { bed, task, runner } = await timeoutSetup()
    vi.stubEnv('NEXUS_LOCAL_CONNECT_TIMEOUT_MS', '1000')
    vi.useFakeTimers()
    bed.services.chat = ({ init }) =>
      new Promise<Response>((_, reject) => {
        const signal = init.signal as AbortSignal | undefined
        const abort = () => reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'))
        if (signal?.aborted) abort()
        else signal?.addEventListener('abort', abort, { once: true })
      })
    const run = bed.run(runner, task)
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(1000)
    await run
    let current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.checkpoint?.outage).toBe('Zeitüberschreitung')
    expect(current.checkpoint?.active).toBe(false)
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.usage()[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'studio',
      model: 'qwen/qwen3-8b@q4_k_m',
      state: 'Fehler',
      tokens: null,
    })

    vi.useRealTimers()
    await bed.run(runner, task, 'resume')
    current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.[0].name).toBe('Codex Reserve')
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(1)
    expect(current.meter?.calls).toBe(2)
    expect(current.meter?.tokens).toBeUndefined()
  })

  it('pausiert bei fehlender erster Antwort mit Zeitüberschreitung statt Anbieterfehler', async () => {
    const { bed, task, runner } = await timeoutSetup()
    vi.stubEnv('NEXUS_LOCAL_FIRST_CONTENT_TIMEOUT_MS', '1000')
    vi.useFakeTimers()
    bed.services.chat = ({ init }) => {
      const stream = new FakeStream()
      stream.attach(init.signal as AbortSignal)
      return stream.response()
    }
    const run = bed.run(runner, task)
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(1000)
    await run
    let current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.checkpoint?.outage).toBe('Zeitüberschreitung')
    expect(current.checkpoint?.active).toBe(false)
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.usage()[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'studio',
      model: 'qwen/qwen3-8b@q4_k_m',
      state: 'Fehler',
      tokens: null,
    })

    vi.useRealTimers()
    await bed.run(runner, task, 'resume')
    current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.[0].name).toBe('Codex Reserve')
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(1)
    expect(current.meter?.calls).toBe(2)
    expect(current.meter?.tokens).toBeUndefined()
  })

  it('pausiert bei Inaktivitäts-Timeout trotz Keep-alive mit Zeitüberschreitung', async () => {
    const { bed, task, runner } = await timeoutSetup()
    vi.stubEnv('NEXUS_LOCAL_IDLE_TIMEOUT_MS', '1000')
    vi.useFakeTimers()
    let stream: FakeStream | undefined
    bed.services.chat = ({ init }) => {
      stream = new FakeStream()
      stream.attach(init.signal as AbortSignal)
      return stream.response()
    }
    const run = bed.run(runner, task)
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(0)
    expect(stream).toBeDefined()
    stream!.send(sse({ choices: [{ delta: { content: 'Anfang' } }] }))
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(600)
    stream!.send(': ping\n\n')
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(500)
    await run
    const current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.checkpoint?.outage).toBe('Zeitüberschreitung')
    expect(current.checkpoint?.active).toBe(false)
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.usage()[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'studio',
      model: 'qwen/qwen3-8b@q4_k_m',
      state: 'Fehler',
      tokens: null,
    })
  })

  it('pausiert beim Auftragszeitlimit mit Ausfallpause und verweigert die Fortsetzung ohne neue Grenzen', async () => {
    const { bed, task, runner } = await timeoutSetup({ seconds: 1 })
    vi.useFakeTimers()
    let stream: FakeStream | undefined
    bed.services.chat = ({ init }) => {
      stream = new FakeStream()
      stream.attach(init.signal as AbortSignal)
      return stream.response()
    }
    const run = bed.run(runner, task)
    await vi.advanceTimersByTimeAsync(500)
    expect(stream).toBeDefined()
    await vi.advanceTimersByTimeAsync(500)
    await run
    let current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.checkpoint?.outage).toBe('Zeitüberschreitung')
    expect(current.checkpoint?.active).toBe(false)
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(1)
    expect(bed.usage()[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'studio',
      model: 'qwen/qwen3-8b@q4_k_m',
      state: 'abgebrochen',
      tokens: null,
    })

    vi.useRealTimers()
    await expect(bed.run(runner, task, 'resume')).rejects.toThrow('Zeitlimit erreicht')
    current = bed.taskById(task.id)
    expect(current.checkpoint?.outage).toBe('Zeitüberschreitung')
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(1)
  })
})
