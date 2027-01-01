export const halted = 'Notstopp aktiv. Zuerst den Notstopp aufheben.'
export type Interrupted = { kind: string; title: string }
/** A managed process of an earlier session that is verifiably still running. */
export type Leftover = { pid: number; name: string; began: number }
export type Emergency = {
  since: number | null
  /** False if the lock could not be stored and would be gone after a restart. */
  stored: boolean
  items: Interrupted[]
  running: number
  terminals: number
  left: Leftover[]
  /** False if the system did not answer the question about earlier processes. */
  checked: boolean
}
