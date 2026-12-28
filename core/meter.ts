import type { Provider } from '../shared/api'
import type { Form, Meter, Usage } from '../shared/tasks'
import { CliOutput } from './preview'

export function usage(provider: Provider, out: string): Usage {
  const stream = new CliOutput(provider)
  stream.push(out)
  return stream.usage()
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
