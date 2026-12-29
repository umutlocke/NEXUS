import { z } from 'zod'
import type { Provider } from './api'
export const scope = z.union([z.enum(['all', 'none', 'each']), z.uuid()])
export const period = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(24),
  z.literal(168),
  z.literal(720),
])
export const usageQuery = z.strictObject({ scope, hours: period })
export const usageRule = usageQuery
  .extend({
    calls: z.int().min(0).max(10000000),
    tokens: z.int().min(0).max(10000000000),
    usd: z.number().min(0).max(1000000),
  })
  .refine((r) => r.scope !== 'each' || r.hours === 0)
export type Rule = z.infer<typeof usageRule>
export type UsageQuery = z.infer<typeof usageQuery>
export type Overview = {
  groups: import('./ratings').Group[]
  totals: Totals
  recent: Reading[]
  rule: Rule
  blocked: string
}
export type Source =
  | 'Direkt'
  | 'Entwurf'
  | 'Prüfung'
  | 'Chat'
  | 'Übergabe'
  | 'Aufgabe'
  | 'Abstimmung'
  | 'Erhöhung'
  | 'Review'
  | 'Dateivorschlag'
export type Reading = import('./ratings').Rating & {
  id: number
  source: Source
  provider: Provider
  model: string
  started: number
  ms: number | null
  state: 'läuft' | 'beendet' | 'abgebrochen' | 'Fehler' | 'unterbrochen'
  tokens: number | null
  usd: number | null
}
export type Totals = {
  calls: number
  tokens: number
  usd: number
  missingTokens: number
  missingUsd: number
}
