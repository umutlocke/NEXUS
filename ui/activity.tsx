import { useEffect, useRef, useState } from 'react'
import type { Snapshot } from '../shared/api'
import type { AlertKind } from '../shared/alerts'
import type { Job } from '../shared/queue'
import { usePrefs } from './prefs'

type State = Pick<Snapshot, 'runs' | 'queue'>
/** Jobs that ran before and do not run now. A finished job leaves the queue. */
export function ended(before: Job[], now: State): { job: Job; kind?: AlertKind }[] {
  return before
    .filter((j) => j.state === 'läuft')
    .flatMap((job) => {
      const next = now.queue.jobs.find((j) => j.id === job.id)
      if (next?.state === 'läuft' || next?.state === 'wartet') return []
      if (next) return next.state === 'Fehler' ? [{ job, kind: 'failed' as const }] : []
      if (job.kind !== 'Auftrag') return [{ job }]
      const state = now.runs.find((r) => r.id === job.item)?.state
      return state === 'done' || state === 'failed' ? [{ job, kind: state }] : []
    })
}

/** The main process shows an alert only while the window is in the background. */
export function useAlerts(data: Snapshot | undefined) {
  const { notify } = usePrefs()
  const before = useRef<Job[]>([])
  useEffect(() => {
    if (!data) return
    const list = ended(before.current, data)
    before.current = data.queue.jobs
    if (!notify) return
    for (const { job, kind } of list)
      void (async () => {
        const waits =
          job.kind === 'Aufgabe' &&
          (await window.nexus.readTask(job.item)).state === 'Wartet auf Benutzer'
        await window.nexus.notify(kind ?? (waits ? 'decision' : 'done'))
      })().catch(() => {})
  }, [data, notify])
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
/** Outside the component, so a change of view does not restart the clock. */
const since = new Map<string, number>()
/** Time since the longest running job was first seen. NEXUS cannot know how long a model needs. */
export function Elapsed({ jobs }: { jobs: Job[] }) {
  const [, tick] = useState(0)
  const live = jobs.filter((j) => j.state === 'läuft')
  for (const id of since.keys()) if (!live.some((j) => j.id === id)) since.delete(id)
  for (const { id } of live) if (!since.has(id)) since.set(id, Date.now())
  const on = !!live.length
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [on])
  if (!on) return null
  return (
    <small className="elapsed" title="Laufzeit" aria-hidden="true">
      {clock(Date.now() - Math.min(...since.values()))}
    </small>
  )
}
