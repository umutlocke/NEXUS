import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Pin, PinOff, Reply } from 'lucide-react'
import type { Snapshot } from '../shared/api'
import type { LetterRow, Member, Room, RoomPage } from '../shared/chat'
import { CopyButton, MessageText } from './message'
import { excerpt } from './markdown'
import { mark, matches } from './letter-marks'
import { dayOf, origin, When } from './letter-parts'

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
/** Where somebody stopped reading. Kept until NEXUS ends, also if the view is closed. */
type Spot = { id: string; top: number }
const places = new Map<string, Spot & { seen?: string | null }>()
/** Every order is a new object, so the same letter can be shown again. */
export type Jump = { id: string }
export type LetterActions = {
  loaded: () => void
  thread: (m: LetterRow) => void
  reply: (m: LetterRow) => void
  pin: (m: LetterRow) => void
  answer: (m: LetterRow) => void
  forward: (m: LetterRow, to: Member) => void
  /** Leads to a letter of the same room, for example a quoted one. */
  show: (id: string) => void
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
  jump,
  query = '',
  current,
  data,
  sent,
  actions,
}: {
  room: Room
  thread: string
  place?: string
  target?: string
  /** Leads to one letter of this room or thread. */
  jump?: Jump
  /** Marks matches of the search, `current` is the chosen one. */
  query?: string
  current?: string
  /** Every change of the profile delivers a new snapshot and refreshes the visible part. */
  data: Snapshot
  /** Changes after an own message and leads to the newest letter. */
  sent: number
  actions: RefObject<LetterActions>
}) {
  const key = room.id + thread
  const [left] = useState(() => (place ? undefined : places.get(key)))
  const [anchor, move] = useState(place ?? left?.id)
  const [page, setPage] = useState<RoomPage>()
  const [atEnd, settle] = useState(!place && !left)
  const [back, keep] = useState<Spot | 'end'>()
  const [, redraw] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const goal = useRef<string | undefined>(place ?? (left ? undefined : 'end'))
  const spot = useRef<(Spot & { scroll: number }) | undefined>(left && { ...left, scroll: 0 })
  const stick = useRef(!place && !left)
  /** Newest letter of the room at the time its end was in view. */
  const seen = useRef(left ? left.seen : room.latest)
  const find = (id: string) => box.current?.querySelector<HTMLElement>('#letter-' + CSS.escape(id))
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
  const travel = (to: 'start' | 'end') => {
    goal.current = to
    if (to === 'end') keep(undefined)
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
    travel('end')
  }, [sent])
  useEffect(() => {
    if (!jump) return
    note.current()
    const from = spot.current
    const end = stick.current
    keep((old) => old ?? (end ? 'end' : from && { id: from.id, top: from.top }))
    goal.current = jump.id
    stick.current = false
    if (find(jump.id)) hold.current()
    else move(jump.id)
  }, [jump])
  function goBack() {
    keep(undefined)
    if (!back || !box.current) return
    if (back === 'end') return travel('end')
    goal.current = undefined
    stick.current = false
    spot.current = { ...back, scroll: box.current.scrollTop }
    if (find(back.id)) hold.current()
    else move(back.id)
  }
  const size = useRef([0, 0])
  /**
   * After a change of size the text wraps anew, and the browser may report scrolling before
   * `hold` has put the letters back. A hidden view has no size at all. Neither is a new place.
   */
  const settled = () => {
    const el = box.current!
    return (
      el.clientHeight > 0 &&
      el.clientWidth === size.current[0] &&
      el.clientHeight === size.current[1]
    )
  }
  /** Remembers the first visible letter and whether the end of the room is in view. */
  const note = useRef(() => {})
  note.current = () => {
    const el = box.current
    if (!el || !page || !settled()) return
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
    if (!el || !page || !settled()) return
    note.current()
    settle(stick.current)
    const below = el.scrollHeight - el.scrollTop - el.clientHeight
    if (loading.current || goal.current) return
    if ((page.older && el.scrollTop < margin) || (page.newer && below < margin))
      move(spot.current?.id)
    else if (stick.current) move(undefined)
  }
  /** Shows a letter, or the first match in it. */
  function reveal(row: HTMLElement) {
    const el = box.current!
    const body = query && row.querySelector('.md')
    const range = body && matches(body, query, 1)[0]
    if (range) {
      const wide = range.startContainer.parentElement?.closest('pre, .mdTable')
      if (wide)
        wide.scrollLeft +=
          range.getBoundingClientRect().left - wide.getBoundingClientRect().left - 60
    }
    const view = el.getBoundingClientRect()
    const rect = (range || row).getBoundingClientRect()
    // The fixed head of the letter covers the upper part of the list.
    const head = range ? row.querySelector<HTMLElement>('.bar')!.offsetHeight : 0
    // A letter taller than the view starts at its head.
    const spare = Math.max(0, (el.clientHeight - head - rect.height) / 2)
    el.scrollTop += rect.top - view.top - head - spare
  }
  /** Brings the view to its goal or keeps what is on screen in place. */
  const hold = useRef(() => {})
  hold.current = () => {
    const el = box.current
    if (!el?.clientHeight || !page) return
    size.current = [el.clientWidth, el.clientHeight]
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
      if (row) reveal(row)
      else el.scrollTop = el.scrollHeight
      goal.current = undefined
    } else if (spot.current) {
      const row = find(spot.current.id)
      if (row)
        el.scrollTop +=
          row.getBoundingClientRect().top - el.getBoundingClientRect().top - spot.current.top
    }
    follow()
  }
  useLayoutEffect(() => hold.current(), [page])
  // Panels, a narrower window and a tab that becomes visible again change the size.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const el = box.current
      if (!el) return
      const { scrollTop, scrollHeight, clientWidth, clientHeight } = el
      const was = size.current
      size.current = [clientWidth, clientHeight]
      // Somebody may have scrolled in the same frame. That counts more than the old place.
      // A smaller value at the very end comes from the browser, because the list got shorter.
      const from = was[1] && !goal.current ? spot.current?.scroll : undefined
      if (
        from !== undefined &&
        (scrollTop > from || (scrollTop < from && scrollTop < scrollHeight - clientHeight - 1))
      )
        note.current()
      hold.current()
    })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(
    () => () => {
      note.current()
      if (stick.current) places.delete(key)
      else if (spot.current)
        places.set(key, { id: spot.current.id, top: spot.current.top, seen: seen.current })
    },
    [],
  )
  useEffect(() => {
    if (page && atEnd) seen.current = room.latest
  }, [page, atEnd, room.latest])
  const news = !thread && !atEnd && !!room.latest && room.latest !== seen.current
  useEffect(
    () => (query && box.current ? mark(box.current, query, current) : undefined),
    [page, query, current],
  )
  const ready = !!page
  useEffect(() => {
    if (ready) actions.current.loaded()
  }, [ready])
  const name = (id: string) => room.members.find((m) => m.id === id)?.name
  return (
    <>
      {page && (page.older || page.newer || back || news) && (
        <div className="mentions jumps">
          <button disabled={!page.older} onClick={() => travel('start')}>
            Zum Anfang
          </button>
          <button disabled={atEnd} onClick={() => travel('end')}>
            Zu den neuesten Nachrichten
          </button>
          <small role="status">{news && 'Neue Nachrichten'}</small>
          {back && <button onClick={goBack}>Zurück zur vorherigen Stelle</button>}
        </div>
      )}
      <div
        className="letters"
        ref={box}
        onScroll={follow}
        role="region"
        aria-label="Nachrichten"
        tabIndex={0}
      >
        {page && !page.letters.length && (
          <p>
            Noch keine Nachrichten. Mit „Antworten“ kannst du später eine einzelne Nachricht als
            Kontext mitsenden.
          </p>
        )}
        {page?.letters.map((m, i) => (
          <Fragment key={m.id}>
            {(!i || dayOf(page.letters[i - 1].created) !== dayOf(m.created)) && (
              <div className="day">{dayOf(m.created)}</div>
            )}
            <div
              id={'letter-' + m.id}
              className={
                'letter' +
                (m.id === target ? ' resultTarget' : '') +
                (query && m.id === current ? ' hitNow' : '')
              }
            >
              <div className="bar">
                <b>{m.name}</b>
                <small>
                  {origin(m, room.members) && <span>{origin(m, room.members)} · </span>}
                  <When at={m.created} />
                  {m.priority === 'high' ? ' · Hoch' : ''}
                </small>
                <div className="spacer" />
                <CopyButton text={m.body} label="Nachricht kopieren">
                  Kopieren
                </CopyButton>
                <button
                  className={m.pinned ? 'pinned' : undefined}
                  title={m.pinned ? 'Nachricht lösen' : 'Nachricht anheften'}
                  aria-label={m.pinned ? 'Nachricht lösen' : 'Nachricht anheften'}
                  onClick={() => actions.current.pin(m)}
                >
                  {m.pinned ? <PinOff /> : <Pin />}
                </button>
                {!thread && <button onClick={() => actions.current.thread(m)}>Thread</button>}
                <button title="Zitieren und beantworten" onClick={() => actions.current.reply(m)}>
                  <Reply />
                  Antworten
                </button>
              </div>
              {m.reply && (
                <button
                  className="quoted"
                  title="Zur zitierten Nachricht"
                  onClick={() => actions.current.show(m.reply!)}
                >
                  <span>↳ {excerpt(m.quote!, 120)}</span>
                  <small>
                    {m.quoteName} · <When at={m.quoteTime!} />
                  </small>
                </button>
              )}
              {m.plan && (
                <small className="route">
                  Aufgabe · {m.plan.targets.map(name).join(' → ')} · maximal {m.plan.maxCalls}{' '}
                  Aufrufe · {m.plan.seconds} s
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
          </Fragment>
        ))}
      </div>
    </>
  )
})
