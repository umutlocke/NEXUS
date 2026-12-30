import { z } from 'zod'
/** Fixed texts only. No title or content of an order may reach the notification centre. */
export const alertKind = z.enum(['done', 'failed', 'decision', 'test'])
export type AlertKind = z.infer<typeof alertKind>
export const alertTexts: Record<AlertKind, string> = {
  done: 'Ein Auftrag ist fertig.',
  failed: 'Ein Auftrag ist fehlgeschlagen.',
  decision: 'Eine Aufgabe wartet auf deine Entscheidung.',
  test: 'Benachrichtigungen funktionieren.',
}
/** One alert per occasion within this time. Jobs that end together need only one. */
export const alertPause = 5000
export function limiter(now: () => number = Date.now) {
  const last = new Map<AlertKind, number>()
  return (kind: AlertKind) => {
    const time = now()
    if (time - (last.get(kind) ?? -Infinity) < alertPause) return false
    last.set(kind, time)
    return true
  }
}
