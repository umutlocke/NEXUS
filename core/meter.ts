import type { Provider } from '../shared/api'
import type { Form, Meter, Usage } from '../shared/tasks'

const count = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
export function usage(provider: Provider, out: string): Usage {
  try {
    const rows = out
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line))
    const row = rows.findLast(
      (r) => r?.type === (provider === 'codex' ? 'turn.completed' : 'result'),
    )
    const u = row?.usage,
      usd = row?.total_cost_usd
    const parts = [u?.input_tokens, u?.output_tokens]
    if (provider === 'claude')
      parts.push(u?.cache_creation_input_tokens ?? 0, u?.cache_read_input_tokens ?? 0)
    return {
      tokens: parts.every(count) ? parts.reduce((a, b) => a + b, 0) : undefined,
      usd: provider === 'claude' && Number.isFinite(usd) && usd >= 0 ? usd : undefined,
    }
  } catch {
    return {}
  }
}
export const empty = (): Meter => ({ calls: 0, ms: 0, tokens: 0, usd: 0 })
export function charge(m: Meter, u: Usage) {
  for (const key of ['tokens', 'usd'] as const) {
    const a = m[key],
      b = u[key]
    m[key] = a === undefined || b === undefined ? undefined : a + b
  }
}
export function limit(t: Form, m: Meter) {
  if (t.tokens && m.tokens === undefined) return 'Tokenverbrauch unbekannt'
  if (t.usd && m.usd === undefined) return 'Kosten unbekannt'
  if (t.tokens && m.tokens! >= t.tokens) return 'Tokenlimit erreicht'
  if (t.usd && m.usd! >= t.usd) return 'Kostenlimit erreicht'
  if (m.ms >= t.seconds * 1000) return 'Zeitlimit erreicht'
  if (m.calls >= t.calls) return 'Aufruflimit erreicht'
  return ''
}
