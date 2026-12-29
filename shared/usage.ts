import type { Provider } from './api'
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
export type Reading = {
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
