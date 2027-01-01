export const halted = 'Notstopp aktiv. Zuerst den Notstopp aufheben.'
export type Interrupted = { kind: string; title: string }
/**
 * A process that verifiably comes from NEXUS and is no longer under its control.
 * `earlier`: from a session before a restart. `stray`: its order has ended, the process has not.
 * `stuck`: NEXUS tried to end it, and the system did not do it.
 */
export type Leftover = {
  pid: number
  name: string
  began: number
  kind: 'earlier' | 'stray' | 'stuck'
}
export type Emergency = {
  since: number | null
  /** False if the lock could not be stored and would be gone after a restart. */
  stored: boolean
  items: Interrupted[]
  running: number
  terminals: number
  left: Leftover[]
  /** False if the system did not answer the question about these processes. */
  checked: boolean
}
