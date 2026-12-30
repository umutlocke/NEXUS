import { z } from 'zod'

export const queueSettings = z.strictObject({
  /** Jobs that may run at the same time. */
  parallel: z.int().min(1).max(4),
  /** Model calls one job and its automatic follow-ups may make without new user input. */
  rounds: z.int().min(1).max(20),
  /** Upper limit for the duration of one job. Shorter limits of a job still apply. */
  seconds: z.int().min(60).max(3600),
  /** Automatic repeats of a failed call. Local models only. */
  retries: z.int().min(0).max(3),
})
export type QueueSettings = z.infer<typeof queueSettings>
export const initialQueue: QueueSettings = { parallel: 1, rounds: 20, seconds: 3600, retries: 1 }

/** May be used during an emergency stop. Releasing only starts what the lock allows. */
export const queueAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('hold') }),
  z.strictObject({ type: z.literal('release') }),
  z.strictObject({ type: z.literal('cancel'), id: z.uuid() }),
  queueSettings.extend({ type: z.literal('settings') }),
])
export type QueueAction = z.infer<typeof queueAction>

export type JobKind = 'Auftrag' | 'Chat' | 'Aufgabe'
export type JobState = 'wartet' | 'läuft' | 'pausiert' | 'Fehler' | 'fertig' | 'abgebrochen'
export type Job = {
  id: string
  kind: JobKind
  /** Run, first letter or task the job works on. */
  item: string
  title: string
  state: JobState
  reason: string
  created: number
  attempts: number
}
export type QueueView = {
  /** Waiting jobs do not start until the user releases the queue. */
  held: boolean
  settings: QueueSettings
  /** Everything that is not finished, in the order it was added. */
  jobs: Job[]
}
