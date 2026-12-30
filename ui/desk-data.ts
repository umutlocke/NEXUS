import { useEffect, useRef, useState } from 'react'
import { labels, paidApi } from '../shared/models'
import type { Agent, Provider, Snapshot } from '../shared/api'
import { group, type Card, type Dashboard } from '../shared/dashboard'
import type { Room } from '../shared/chat'
import type { Hit } from '../shared/results'
import type { Tab } from './desk-layout'

export { plain as reason } from './errors'
/** What a click on an entry opens. A run lives on the order page outside the tabs. */
export type Goal = { tab: Tab; item?: string } | { run: string }
export const goalOf = (hit: Hit): Goal =>
  hit.kind === 'Auftrag'
    ? { run: hit.id }
    : hit.kind === 'Chat'
      ? { tab: `room:${hit.room}`, item: hit.id }
      : { tab: hit.kind === 'Aufgabe' ? 'board' : 'library', item: hit.id }
export type Entry = {
  key: string
  time: number
  kind: 'Auftrag' | 'Aufgabe' | 'Chat' | 'Oberfläche'
  title: string
  text: string
  bad: boolean
  goal?: Goal
}
export type Problem = { time: number; text: string }

/** Tasks and chat activity. The pause grows with the time one reading takes. */
export function useSummary(data: Snapshot, hidden: boolean, fail: (e: unknown) => void) {
  const [summary, set] = useState<Dashboard>()
  const due = useRef(0)
  const report = useRef(fail)
  report.current = fail
  useEffect(() => {
    if (hidden) return
    let alive = true
    const load = async () => {
      const start = performance.now()
      try {
        const next = await window.nexus.dashboard()
        if (alive) set(next)
      } catch (e) {
        if (alive) report.current(e)
      }
      const end = performance.now()
      due.current = end + 4 * (end - start)
    }
    const timer = setTimeout(load, Math.max(0, due.current - performance.now()))
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [data, hidden])
  return summary
}

const runStates = {
  done: 'Abgeschlossen',
  running: 'In Arbeit',
  failed: 'Fehlgeschlagen',
  stopped: 'Gestoppt',
}
/** One timeline from orders, tasks and chats, newest first. */
export function timeline(
  runs: Snapshot['runs'],
  summary: Dashboard | undefined,
  problems: Problem[],
): Entry[] {
  const list: Entry[] = [
    ...runs.map((r) => ({
      key: 'run' + r.id,
      time: r.created,
      kind: 'Auftrag' as const,
      title: r.title,
      text: runStates[r.state] + (r.error ? ' · ' + r.error : ''),
      bad: r.state === 'failed',
      goal: { run: r.id },
    })),
    ...(summary?.cards ?? []).map((c) => ({
      key: 'task' + c.id,
      time: c.updated,
      kind: 'Aufgabe' as const,
      title: c.title,
      text: c.action ?? c.state,
      bad: c.state === 'Blockiert',
      goal: { tab: 'board' as const, item: c.id },
    })),
    ...(summary?.activity.rooms ?? []).map((r) => ({
      key: 'room' + r.id,
      time: r.latest,
      kind: 'Chat' as const,
      title: r.title,
      text:
        (r.count === 1 ? '1 Nachricht' : r.count + ' Nachrichten') +
        ' in 24 Stunden' +
        (r.issues ? ' · ' + r.issues + ' nicht zugestellt' : ''),
      bad: r.issues > 0,
      goal: { tab: ('room:' + r.id) as Tab },
    })),
    ...problems.map((p, i) => ({
      key: 'ui' + i,
      time: p.time,
      kind: 'Oberfläche' as const,
      title: 'Aktion fehlgeschlagen',
      text: p.text,
      bad: true,
    })),
  ]
  return list.sort((a, b) => b.time - a.time)
}
export const decisions = (summary?: Dashboard): Card[] =>
  (summary?.cards ?? []).filter((c) => group(c) === 'Entscheidungen')

/** The direct chat that still matches the current position and provider of a profile. */
export const direct = (rooms: Room[], a: Agent) =>
  rooms.find(
    (r) =>
      r.members.length === 1 &&
      r.members[0].id === a.id &&
      r.members[0].position === a.position &&
      r.members[0].provider === a.provider,
  )
/** Profiles of a billed API only answer orders. Chats refuse them. */
export const chats = (a: Agent) => !paidApi(a.provider)
export const usable = (a: Agent) => a.state === 'active' && !!a.position
export function condition(data: Snapshot, a: Agent): { text: string; tone: string } {
  if (a.state !== 'active') return { text: 'Inaktiv', tone: '' }
  if (!a.position) return { text: 'Ohne Position', tone: 'stopped' }
  // Jobs name their chat, not the profile. A unique title of the direct chat tells them apart.
  const title = direct(data.rooms, a)?.title
  if (title && data.rooms.filter((r) => r.title === title).length === 1) {
    const own = data.queue.jobs.filter((j) => j.kind === 'Chat' && j.title === title)
    if (own.some((j) => j.state === 'läuft')) return { text: 'Arbeitet', tone: 'live' }
    if (own.some((j) => j.state === 'wartet')) return { text: 'Wartet', tone: 'stopped' }
  }
  // Otherwise only the provider is known.
  if (data.active === a.provider) return { text: labels[a.provider] + ' arbeitet', tone: 'live' }
  const status = data.providers[a.provider]
  return status.ready ? { text: 'Bereit', tone: 'ok' } : { text: status.label, tone: 'stopped' }
}
/** Two profiles to show side by side, from different providers if possible. */
export function pair(agents: Agent[]): Agent[] {
  const ready = agents.filter((a) => usable(a) && chats(a))
  const rank: Provider[] = ['claude', 'codex']
  const first = ready.find((a) => a.provider === rank[0]) ?? ready[0]
  if (!first) return []
  const second =
    ready.find((a) => a !== first && a.provider === rank[1]) ??
    ready.find((a) => a.provider !== first.provider) ??
    ready.find((a) => a !== first)
  return second ? [first, second] : [first]
}
export const folder = (root: string) => root.split(/[\\/]/).filter(Boolean).at(-1) ?? root

export const running = (data: Snapshot) => data.queue.jobs.filter((j) => j.state === 'läuft')
