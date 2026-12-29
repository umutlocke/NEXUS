import { it, expect } from 'vitest'
import { capabilities, connections } from '../shared/capabilities'
import { cliCapabilities } from '../core/cli-contract'
const ok = { ready: true, version: '1', label: 'Test' }
it('reads only advertised CLI levels and ignores references to flags', () => {
  expect(
    cliCapabilities(
      '  --effort <LEVEL>\r\n          (for example, high)\r\n  --other <value> low\n  -m, --model <MODEL>',
    ),
  ).toEqual({ effort: true, effortLevels: ['high'], customModel: true })
  expect(
    cliCapabilities('  --effort <level>\n      (low, medium, high, xhigh, max)').effortLevels,
  ).toEqual(['low', 'medium', 'high'])
  expect(cliCapabilities('Use --model <model> and --effort <level> low')).toEqual({
    effort: false,
    effortLevels: [],
    customModel: false,
  })
})
it('keeps old model IDs and limits unsupported CLI versions to defaults', () => {
  expect(capabilities('codex', { ...ok, effort: true }, 'old-id').levels).toEqual([
    'low',
    'medium',
    'high',
  ])
  const status = { ...ok, ...cliCapabilities('--effort <level> auto') }
  expect(capabilities('codex', status, 'old-id').available).toBe(false)
  expect(capabilities('codex', status)).toMatchObject({
    available: true,
    levels: [],
    usd: false,
    models: 'default',
  })
})
it('checks local models individually and discards stale capabilities', () => {
  const status = { ...ok, models: [{ name: 'mini', levels: [false, true] }] }
  expect(capabilities('ollama', status, 'mini')).toMatchObject({
    available: true,
    login: 'none',
    levels: [false, true],
    usd: false,
  })
  expect(capabilities('ollama', status, 'gone').available).toBe(false)
  expect(capabilities('studio', { ...status, ready: false }, 'mini')).toMatchObject({
    available: false,
    levels: [],
    streaming: false,
    abort: false,
  })
})
it('separates subscriptions from API keys and provider sessions', () => {
  expect(connections.api.enabled).toBe(false)
  expect(capabilities('claude', ok)).toMatchObject({
    access: 'subscription',
    usd: true,
    nativeSession: false,
    resume: 'context',
  })
  expect(capabilities('claude', { ...ok, ready: false, effort: true })).toMatchObject({
    available: false,
    usd: false,
    levels: [],
    login: 'unconfirmed',
  })
})
