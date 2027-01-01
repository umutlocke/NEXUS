import { afterEach, describe, expect, it, vi } from 'vitest'
import { localChat } from '../core/local'
import { LocalTimeoutError, type LocalTimeoutConfig } from '../core/local-timeouts'
import {
  FakeStream,
  closeStores,
  info,
  observe,
  ollamaLine,
  settle,
  sse,
  stubFetch,
} from './local-models-helpers'
import type { Local } from '../shared/models'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  closeStores()
})

describe('Antwortformate und Zeitlimits bei Schrägstrich-Kennungen', () => {
  it('verarbeitet LM-Studio-SSE mit Rollen-, leeren, Nutzungs- und Abschlussereignissen', async () => {
    stubFetch((call) => {
      if (call.path === '/api/v1/models')
        return Response.json({
          models: [{ type: 'llm', loaded_instances: [{ id: 'qwen/qwen3-8b' }] }],
        })
      if (call.path === '/v1/chat/completions')
        return new Response(
          ': keep-alive\n\n' +
            sse({ choices: [{ delta: { role: 'assistant' } }] }) +
            sse({ choices: [{ delta: { content: '' } }] }) +
            sse({ choices: [{ delta: { content: 'Ant' } }] }) +
            sse({ choices: [{ delta: { content: 'wort' } }] }) +
            sse({ choices: [{ delta: {}, finish_reason: 'stop' }] }) +
            sse({ choices: [], usage: { total_tokens: 9 } }) +
            'data: [DONE]\n\n',
          { status: 200 },
        )
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const publish = vi.fn()
    const report = vi.fn()
    const text = await localChat(
      'studio',
      'qwen/qwen3-8b',
      'Test',
      new AbortController().signal,
      publish,
      report,
    )
    expect(text).toBe('Antwort')
    expect(publish.mock.calls).toEqual([['Ant'], ['Antwort']])
    expect(report).toHaveBeenCalledWith({ tokens: 9 })
  })

  it('verarbeitet Ollama-NDJSON mit Denkblock, leerem Inhalt und Zählern', async () => {
    const body =
      ollamaLine({ message: { role: 'assistant', thinking: 'intern', content: '' } }) +
      ollamaLine({ message: { content: 'Teil ' } }) +
      ollamaLine({ message: { content: 'zwei' } }) +
      ollamaLine({
        message: { content: '' },
        done: true,
        prompt_eval_count: 4,
        eval_count: 5,
      })
    stubFetch((call) => {
      if (call.path === '/api/tags')
        return Response.json({ models: [{ name: 'qwen/qwen3-8b', size: 10 }] })
      if (call.path === '/api/show') return Response.json(info)
      if (call.path === '/api/chat') return new Response(body, { status: 200 })
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const report = vi.fn()
    const text = await localChat(
      'ollama',
      'qwen/qwen3-8b',
      'Test',
      new AbortController().signal,
      () => {},
      report,
    )
    expect(text).toBe('Teil zwei')
    expect(report).toHaveBeenCalledWith({ tokens: 9 })
  })

  it('weist manipulierte Kennungen vor jedem Netzzugriff und ohne Timer ab', async () => {
    vi.useFakeTimers()
    const calls = stubFetch(() => {
      throw Error('Netzzugriff darf nicht stattfinden.')
    })
    for (const [provider, name] of [
      ['studio', '../qwen3-8b'],
      ['studio', 'qwen/qwen3-8b/extra'],
      ['studio', 'qwen/qwen3-cloud'],
      ['ollama', 'http://127.0.0.1:11434/api/chat'],
      ['ollama', 'qwen/qwen3-8b\n'],
      ['ollama', 'x'.repeat(101)],
    ] as const) {
      const result = observe(
        localChat(provider as Local, name, 'Test', new AbortController().signal, () => {}),
      )
      await settle()
      expect(result.done, provider + ' ' + JSON.stringify(name)).toBe(true)
      expect(result.error).toMatchObject({ message: 'Ungültige lokale Modellkennung.' })
      expect(result.error).not.toBeInstanceOf(LocalTimeoutError)
    }
    expect(calls).toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('begrenzt die Erkennung einer Schrägstrich-Kennung mit dem Verbindungslimit', async () => {
    vi.useFakeTimers()
    const calls = stubFetch(
      (_call, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
        }),
    )
    const limits: Partial<LocalTimeoutConfig> = {
      connectMs: 500,
      firstContentMs: 1_000,
      idleMs: 1_000,
      totalMs: 10_000,
    }
    const state = observe(
      localChat(
        'studio',
        'qwen/qwen3-8b',
        'Test',
        new AbortController().signal,
        () => {},
        undefined,
        undefined,
        limits,
      ),
    )
    await vi.advanceTimersByTimeAsync(499)
    expect(state.done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    expect(state.done).toBe(true)
    expect(state.error).toBeInstanceOf(LocalTimeoutError)
    expect(state.error).toMatchObject({ stage: 'connect', limitMs: 500 })
    expect(calls).toHaveLength(1)
    expect(calls[0].path).toBe('/api/v1/models')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('hält parallele Schrägstrich-Modelle getrennt: Inaktivität beendet nur das pausierende Modell', async () => {
    vi.useFakeTimers()
    const models = [
      { type: 'llm', key: 'qwen/qwen3-8b', loaded_instances: [{ id: 'qwen/qwen3-8b' }] },
      {
        type: 'llm',
        key: 'google/gemma-4-26b-a4b',
        loaded_instances: [{ id: 'google/gemma-4-26b-a4b' }],
      },
    ]
    const a = new FakeStream()
    const b = new FakeStream()
    const calls = stubFetch((call, init) => {
      if (call.path === '/api/v1/models') return Response.json({ models })
      if (call.path === '/v1/chat/completions') {
        const target = call.body.model === 'qwen/qwen3-8b' ? a : b
        target.attach((init.signal ?? undefined) as AbortSignal | undefined)
        return target.response()
      }
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const limits: Partial<LocalTimeoutConfig> = {
      connectMs: 1_000,
      firstContentMs: 1_000,
      idleMs: 2_000,
      totalMs: 10_000,
    }
    const publishA = vi.fn()
    const reportA = vi.fn()
    const stateA = observe(
      localChat(
        'studio',
        'qwen/qwen3-8b',
        'A',
        new AbortController().signal,
        publishA,
        reportA,
        undefined,
        limits,
      ),
    )
    const stateB = observe(
      localChat(
        'studio',
        'google/gemma-4-26b-a4b',
        'B',
        new AbortController().signal,
        () => {},
        undefined,
        undefined,
        limits,
      ),
    )
    await vi.advanceTimersByTimeAsync(0)
    await settle()
    expect(stateA.done).toBe(false)
    expect(stateB.done).toBe(false)
    a.send(sse({ choices: [{ delta: { content: 'A1' } }] }))
    b.send(sse({ choices: [{ delta: { content: 'B1' } }] }))
    await settle()
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(1_500)
      a.send(sse({ choices: [{ delta: { content: 'A' } }] }))
      b.send(': keep-alive\n\n' + sse({ choices: [{ delta: { content: '' } }] }))
      await settle()
    }
    expect(stateB.done).toBe(true)
    expect(stateB.error).toBeInstanceOf(LocalTimeoutError)
    expect(stateB.error).toMatchObject({ stage: 'idle', limitMs: 2_000 })
    expect(stateA.done).toBe(false)
    expect(publishA).toHaveBeenCalled()
    a.send(
      sse({ choices: [{ delta: { content: '!' } }] }) +
        sse({ choices: [{ delta: {}, finish_reason: 'stop' }] }) +
        sse({ choices: [], usage: { total_tokens: 12 } }) +
        'data: [DONE]\n\n',
    )
    await settle()
    expect(stateA.error).toBeUndefined()
    expect(stateA.value).toBe('A1' + 'A'.repeat(5) + '!')
    expect(reportA).toHaveBeenCalledWith({ tokens: 12 })
    expect(a.locked).toBe(false)
    expect(b.locked).toBe(false)
    expect(calls.filter((call) => call.path === '/v1/chat/completions')).toHaveLength(2)
    expect(vi.getTimerCount()).toBe(0)
  })
})
