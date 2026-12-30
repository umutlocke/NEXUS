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
