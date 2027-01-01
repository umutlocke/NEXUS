import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import type { Found } from '../shared/chat'
import { plain } from './errors'

/** Search inside one chat. The list of letters receives only the text and the chosen match. */
export function LetterSearch({
  room,
  thread,
  latest,
  show,
  close,
}: {
  room: string
  thread: string
  /** Newest letter of the room. A new one may contain the text as well. */
  latest: string
  /** `jump` is set when somebody moves to a match, not when the list only grows. */
  show: (query: string, id: string | undefined, jump: boolean) => void
  close: () => void
}) {
  const [text, edit] = useState('')
  const [found, set] = useState<Found & { query: string }>()
  const [id, choose] = useState<string>()
  const chosen = useRef<string>(undefined)
  const [error, warn] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const asked = useRef('')
  const query = text.trim()
  function pick(query: string, id: string | undefined, jump: boolean) {
    chosen.current = id
    choose(id)
    show(query, id, jump)
  }
  useEffect(() => input.current?.focus(), [])
  useEffect(() => {
    warn('')
    if (query.length < 2) {
      asked.current = ''
      set(undefined)
      pick('', undefined, false)
      return
    }
    let alive = true
    const timer = setTimeout(() => {
      window.nexus
        .findLetters({ room, thread: thread || undefined, query })
        .then((next) => {
          if (!alive) return
          const again = asked.current === query
          asked.current = query
          set({ ...next, query })
          const old = chosen.current
          const keep = again && old && next.ids.includes(old)
          pick(query, keep ? old : next.ids[0], !keep)
        })
        .catch((e) => alive && warn(plain(e)))
    }, 180)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [query, room, thread, latest])
  const ids = found?.ids ?? []
  const at = id ? ids.indexOf(id) : -1
  /** Matches are sorted from new to old, so a larger number is further up in the chat. */
  function step(by: number) {
    if (!ids.length) return
    pick(query, ids[(at + by + ids.length) % ids.length], true)
  }
  const waiting = query.length > 1 && found?.query !== query && !error
  return (
    <div
      className="letterSearch"
      role="search"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        close()
      }}
    >
      <input
        ref={input}
        type="search"
        aria-label="Nachrichten in diesem Chat suchen"
        placeholder={thread ? 'In diesem Thread suchen' : 'In diesem Chat suchen'}
        maxLength={200}
        value={text}
        onChange={(e) => edit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          step(e.shiftKey ? -1 : 1)
        }}
      />
      <small role="status" className={error ? 'failed' : ''}>
        {error ||
          (query.length < 2
            ? 'Mindestens 2 Zeichen'
            : waiting
              ? 'Sucht …'
              : ids.length
                ? `${at + 1} von ${ids.length}${found?.more ? '+' : ''} Nachrichten`
                : 'Keine Treffer')}
      </small>
      <button
        title="Älterer Treffer (Eingabetaste)"
        aria-label="Älterer Treffer"
        disabled={!ids.length}
        onClick={() => step(1)}
      >
        <ChevronUp />
      </button>
      <button
        title="Neuerer Treffer (Umschalt+Eingabetaste)"
        aria-label="Neuerer Treffer"
        disabled={!ids.length}
        onClick={() => step(-1)}
      >
        <ChevronDown />
      </button>
      <button title="Suche schließen (Esc)" aria-label="Suche schließen" onClick={close}>
        <X />
      </button>
    </div>
  )
}
