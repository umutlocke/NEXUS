import { it, expect, vi, afterEach } from 'vitest'
import { discover, localChat } from '../core/local'
afterEach(() => {
  vi.unstubAllGlobals()
})
const tags = {
  models: [
    { name: 'mini', size: 10 },
    { name: 'model:cloud', size: 1 },
    { name: 'remote', size: 3, remote_host: 'cloud' },
  ],
}
const info = {
  details: { format: 'gguf' },
  model_info: { architecture: 'test' },
  capabilities: ['completion'],
  thinking: { values: [true, false] },
}
function stub(...values: unknown[]) {
  const fn = vi.fn(async () => {
    const v = values.shift()
    if (!v) throw Error('offline')
    return typeof v === 'string' ? new Response(v) : Response.json(v)
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
it('schließt Cloud und unbekannte Modelle aus', async () => {
  stub(tags, { ...info, remote_model: 'cloud' }, tags, {}, tags, info)
  expect(await discover('ollama')).toEqual([])
  expect(await discover('ollama')).toEqual([])
  expect(await discover('ollama')).toEqual([{ name: 'mini', levels: [true, false] }])
})
it('liest nur Text und verfügbare Zähler', async () => {
  const publish = vi.fn(),
    usage = vi.fn()
  stub(
    tags,
    info,
    [
      { message: { thinking: 'intern', content: 'A' } },
      { message: { content: 'B' }, done: true, prompt_eval_count: 3, eval_count: 2 },
    ]
      .map((v) => JSON.stringify(v))
      .join('\n'),
  )
  expect(
    await localChat('ollama', 'mini', 'Test', new AbortController().signal, publish, usage, false),
  ).toBe('AB')
  expect(publish.mock.calls).toEqual([['A'], ['AB']])
  expect(usage).toHaveBeenCalledWith({ tokens: 5 })
})
it('verwendet nur geladene LM Studio Instanzen und meldet fehlende Messwerte', async () => {
  const report = vi.fn()
  stub(
    { models: [{ type: 'llm', loaded_instances: [{ id: 'mini' }] }] },
    'data: {"choices":[{"delta":{"content":"OK"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n',
  )
  expect(
    await localChat('studio', 'mini', 'Test', new AbortController().signal, () => {}, report),
  ).toBe('OK')
  expect(report.mock.calls[0][0].tokens).toBeUndefined()
})
it('stoppt bei Abbruch, fehlendem Dienst, leerem Katalog und ungültiger Stufe', async () => {
  const fn = stub({ models: [] }, tags, info)
  const call = (signal: AbortSignal, level?: 'high') =>
    localChat('ollama', 'mini', 'Test', signal, () => {}, undefined, level)
  await expect(call(AbortSignal.abort())).rejects.toThrow()
  expect(fn).not.toHaveBeenCalled()
  await expect(call(new AbortController().signal)).rejects.toThrow()
  await expect(call(new AbortController().signal, 'high')).rejects.toThrow()
  await expect(discover('ollama')).rejects.toThrow()
})
