import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Reply } from 'lucide-react'
import type { Snapshot } from '../shared/api'
import type { LetterRow, Member, Room, RoomPage } from '../shared/chat'
import { CopyButton, MessageText } from './message'

const labels = {
  queued: 'Wartet',
  running: 'Arbeitet …',
  done: 'Beantwortet',
  failed: 'Fehler',
  stopped: 'Gestoppt',
  paused: 'Unterbrochen',
}
/** Pixels before the edge of the loaded part at which the next part is read. */
const margin = 900
export type LetterActions = {
  loaded: () => void
  thread: (m: LetterRow) => void
  reply: (m: LetterRow) => void
  answer: (m: LetterRow) => void
  forward: (m: LetterRow, to: Member) => void
  fail: (e: unknown) => void
}

/**
 * Shows a bounded part of a room or thread and moves it along while scrolling.
 * Actions arrive as a ref, so typing in the composer does not draw the letters again.
 */
export const Letters = memo(function Letters({
  room,
  thread,
  place,
  target,
  data,
  sent,
  actions,
}: {
  room: Room
  thread: string
  place?: string
  target?: string
  /** Every change of the profile delivers a new snapshot and refreshes the visible part. */
  data: Snapshot
  /** Changes after an own message and leads to the newest letter. */
  sent: number
  actions: RefObject<LetterActions>
}) {
  const [anchor, move] = useState(place)
  const [page, setPage] = useState<RoomPage>()
  const [atEnd, settle] = useState(true)
  const [, redraw] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const goal = useRef<string | undefined>(place ?? 'end')
  const spot = useRef<{ id: string; top: number; scroll: number }>(undefined)
  const stick = useRef(!place)
  const loading = useRef(false)
  useEffect(() => {
    let valid = true
    loading.current = true
    window.nexus
      .readWindow({ room: room.id, thread: thread || undefined, anchor })
      .then((next) => {
        if (!valid) return
        loading.current = false
        // The browser reports scrolling later. Without this the new letters would undo it.
        if (spot.current && box.current?.scrollTop !== spot.current.scroll) note.current()
        flushSync(() =>
          setPage((old) => (old && JSON.stringify(old) === JSON.stringify(next) ? old : next)),
        )
      })
      .catch((e) => {
        if (!valid) return
        loading.current = false
        actions.current.fail(e)
      })
    return () => {
      valid = false
    }
  }, [room.id, thread, anchor, data])
  const jump = (to: 'start' | 'end') => {
    goal.current = to
    if (page && !(to === 'start' ? page.older : page.newer)) {
      goal.current = undefined
      box.current!.scrollTop = to === 'start' ? 0 : box.current!.scrollHeight
    } else move(to === 'start' ? 'start' : undefined)
  }
  const known = useRef(sent)
  useEffect(() => {
    if (sent === known.current) return
    known.current = sent
    stick.current = true
    jump('end')
  }, [sent])
  /** Remembers the first visible letter and whether the end of the room is in view. */
  const note = useRef(() => {})
  note.current = () => {
    const el = box.current
    if (!el || !page) return
    const top = el.getBoundingClientRect().top
    for (const row of el.querySelectorAll<HTMLElement>('.letter')) {
      const rect = row.getBoundingClientRect()
      if (rect.bottom > top) {
        spot.current = {
          id: row.id.slice('letter-'.length),
          top: rect.top - top,
          scroll: el.scrollTop,
        }
        break
      }
    }
    const below = el.scrollHeight - el.scrollTop - el.clientHeight
    // The end of the loaded part is not the end of the room.
    stick.current = below < 40 && !page.newer
  }
  /** Reads on when an edge of the loaded part comes close. */
  function follow() {
    const el = box.current
    if (!el || !page) return
    note.current()
    settle(stick.current)
    const below = el.scrollHeight - el.scrollTop - el.clientHeight
    if (loading.current || goal.current) return
    if ((page.older && el.scrollTop < margin) || (page.newer && below < margin))
      move(spot.current?.id)
    else if (stick.current) move(undefined)
  }
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !page) return
    const find = (id: string) => document.getElementById('letter-' + id)
    if (goal.current === 'start') {
      if (!page.older) {
        el.scrollTop = 0
        goal.current = undefined
      }
    } else if (goal.current === 'end' || (!goal.current && stick.current)) {
      if (!page.newer) {
        el.scrollTop = el.scrollHeight
        goal.current = undefined
      }
    } else if (goal.current) {
      const row = find(goal.current)
      if (row) row.scrollIntoView({ block: 'center' })
      else el.scrollTop = el.scrollHeight
      goal.current = undefined
    } else if (spot.current) {
      const row = find(spot.current.id)
      if (row)
        el.scrollTop +=
          row.getBoundingClientRect().top - el.getBoundingClientRect().top - spot.current.top
    }
    follow()
  }, [page])
  const ready = !!page
  useEffect(() => {
    if (ready) actions.current.loaded()
  }, [ready])
  const name = (id: string) => room.members.find((m) => m.id === id)?.name
  return (
    <>
      {page && (page.older || page.newer) && (
        <div className="mentions jumps">
          <button disabled={!page.older} onClick={() => jump('start')}>
            Zum Anfang
          </button>
          <button disabled={atEnd} onClick={() => jump('end')}>
            Zu den neuesten Nachrichten
          </button>
        </div>
      )}
      <div className="letters" ref={box} onScroll={follow}>
        {page && !page.letters.length && (
          <p>
            Noch keine Nachrichten. Mit „Antworten“ kannst du später eine einzelne Nachricht als
            Kontext mitsenden.
          </p>
        )}
        {page?.letters.map((m) => (
          <div
            key={m.id}
            id={'letter-' + m.id}
            className={m.id === target ? 'letter resultTarget' : 'letter'}
          >
            <div className="bar">
              <b>{m.name}</b>
              <small>
                {new Date(m.created).toLocaleString('de-DE')}{' '}
                {m.priority === 'high' ? ' · Hoch' : ''} {m.model}
              </small>
              <div className="spacer" />
              <CopyButton text={m.body} label="Nachricht kopieren">
                Kopieren
              </CopyButton>
              {!thread && <button onClick={() => actions.current.thread(m)}>Thread</button>}
              <button onClick={() => actions.current.reply(m)}>
                <Reply />
                Antworten
              </button>
            </div>
            {m.reply && <small>↳ {m.quote}</small>}
            {m.plan && (
              <small className="route">
                Aufgabe · {m.plan.targets.map(name).join(' → ')} · maximal {m.plan.maxCalls} Aufrufe
                · {m.plan.seconds} s
              </small>
            )}
            {m.kind === 'handoff' && <small className="route">Automatische Übergabe</small>}
            <MessageText text={m.body} />
            <div className="mentions" aria-label="Lokale Reaktionen">
              {['👍', '❤️', '✅'].map((symbol) => {
                const key = 'reaction:' + m.id
                const active = localStorage.getItem(key) === symbol
                return (
                  <button
                    key={symbol}
                    title="Nur auf diesem Gerät"
                    aria-pressed={active}
                    onClick={() => {
                      if (active) localStorage.removeItem(key)
                      else localStorage.setItem(key, symbol)
                      redraw((v) => v + 1)
                    }}
                  >
                    {symbol}
                  </button>
                )
              })}
            </div>
            {m.kind === 'manual' && !m.answered && (
              <button className="manualReply" onClick={() => actions.current.answer(m)}>
                Antwort einfügen
              </button>
            )}
            {m.sender !== 'user' && room.members.length > 1 && (
              <div className="mentions">
                {room.members
                  .filter((a) => a.id !== m.sender)
                  .map((a) => (
                    <button key={a.id} onClick={() => actions.current.forward(m, a)}>
                      An {a.name} weitergeben
                    </button>
                  ))}
              </div>
            )}
            {m.receipts.map((r) => (
              <small key={r.target} className={r.state === 'failed' ? 'failed' : ''}>
                {name(r.target)} · {labels[r.state]} {r.error}
              </small>
            ))}
          </div>
        ))}
      </div>
    </>
  )
})
