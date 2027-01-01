import { it, expect } from 'vitest'
import { binary, isolated, result, runGemini } from '../core/gemini'
import { endpoint } from '../core/compatible'
import { geminiBase } from '../shared/compatible'
const cfg = { base: geminiBase, key: true, model: 'gemini-flash-latest' }
it('binds Gemini to explicit key, model and fixed transport', () => {
  expect(endpoint(cfg).gemini).toBe(true)
  expect(() => endpoint({ ...cfg, key: false })).toThrow()
  expect(() => endpoint({ ...cfg, model: 'gemini-other/command' })).toThrow()
  expect(() => endpoint({ ...cfg, base: 'gemini-api:agent' })).toThrow()
  expect(endpoint({ ...cfg, model: 'gemini-test' }).id).not.toBe(endpoint(cfg).id)
})
it('rejects unknown binaries and early abort', async () => {
  await expect(binary('package.json')).rejects.toThrow()
  await expect(runGemini(cfg.model, 'test', 'only-test', AbortSignal.abort())).rejects.toThrow()
})
it('isolates inherited settings and credentials', () => {
  const env = isolated('empty', 'test-only')
  expect(env.HOME).toBe('empty')
  expect(env.GEMINI_API_KEY).toBe('test-only')
  for (const k of [
    'PATH',
    'GOOGLE_API_KEY',
    'GOOGLE_APPLICATION_CREDENTIALS',
    'NODE_OPTIONS',
    'HTTPS_PROXY',
  ])
    expect(env).not.toHaveProperty(k)
})
it('publishes only completed text without tools or secrets', () => {
  const step = { type: 'model_output', content: [{ type: 'text', text: 'Antwort' }] }
  const data = { status: 'completed', steps: [step], usage: { total_tokens: 7 } }
  expect(result(JSON.stringify(data), 'test-only')).toEqual({ text: 'Antwort', tokens: 7 })
  expect(() => result(JSON.stringify(data), 'Antwort')).toThrow()
  for (const extra of [
    { steps: [step, { type: 'function_call' }] },
    { status: 'failed' },
    { steps: [] },
    { steps: [{ ...step, content: [{ type: 'image' }] }] },
  ])
    expect(() => result(JSON.stringify({ ...data, ...extra }), 'test-only')).toThrow()
})
