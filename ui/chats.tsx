import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Plus, Users, MessageSquare, X } from 'lucide-react'
import type { Snapshot } from '../shared/api'
import type { Letter } from '../shared/chat'
import './chats.css'
import { Manual } from './manual'
import { Letters, type LetterActions } from './letters'
import { mention, route } from '../shared/routing'

export function Chats({
  initial,
  target,
  data,
  hidden,
  manage,
}: {
  initial?: string
  target?: string
  data: Snapshot
  hidden: boolean
  manage: () => void
}) {
  const { rooms, team } = data
  const [id, choose] = useState(initial || rooms[0]?.id || '')
  const [selected, select] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [text, edit] = useState('')
  const [reply, respond] = useState<Letter>()
  const [thread, focus] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const [place, goTo] = useState(target)
  const [sent, follow] = useState(0)
  const [loaded, load] = useState('')
  const [manual, showManual] = useState<{ request?: Letter }>()
  const [notice, info] = useState('')
  const [high, prioritize] = useState(false)
  const [chain, auto] = useState(false)
  const [maxCalls, limit] = useState(4)
  const [seconds, duration] = useState(180)
  const room = rooms.find((r) => r.id === id)
  const [query, search] = useState('')
  const [filter, show] = useState('')
  const [, redraw] = useState(0)
  function remember(key: string, value: string) {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
    redraw((v) => v + 1)
  }
  const pinned = (key: string) => localStorage.getItem('pin:' + key) === '1'
  function unread(r: typeof room) {
    if (!r) return false
    const seen = localStorage.getItem('read:' + r.id)
    return seen === 'unread' || (!!r.latest && seen !== r.latest)
  }
  const matches = rooms
    .filter((r) => {
      const names = [r.title, ...r.members.map((m) => m.name)]
      return (
        names.some((n) => n.toLowerCase().includes(query.trim().toLowerCase())) &&
        (!filter ||
          (filter === 'direct' && r.members.length === 1) ||
          (filter === 'group' && r.members.length > 1) ||
          (filter === 'unread' && unread(r)) ||
          (filter === 'pin' && pinned(r.id)))
      )
    })
    .sort((a, b) => Number(pinned(b.id)) - Number(pinned(a.id)))
  const latest = loaded === id && !hidden ? room?.latest : undefined
  useEffect(() => {
    if (latest) remember('read:' + id, latest)
  }, [id, latest])
  const routing = route(text, room?.members ?? [])
  const conflict = chain && (routing.targets.length < 2 || routing.targets.length > maxCalls)
  const describe = (ids: string[]) =>
    ids.map((id) => room?.members.find((m) => m.id === id)?.name).join(' → ')
  function address(name: string) {
    edit((previous) => previous.trimEnd() + (previous.trim() ? ' ' : '') + mention(name) + ' ')
    input.current?.focus()
  }
  const agents = team.agents.filter((a) => a.position && a.state === 'active')
  const fail = (e: unknown) => warn(String(e).split('Error: ').pop() || 'Fehler')
  const actions = useRef<LetterActions>(null!)
  actions.current = {
    loaded: () => load(id),
    thread: (m) => {
      goTo(m.id)
      focus(m.id)
    },
    reply: (m) => {
      respond(m)
      input.current?.focus()
    },
    answer: (m) => showManual({ request: m }),
    forward: (m, to) => {
      respond(m)
      auto(false)
      edit(mention(to.name) + ' Bitte prüfe die weitergeleitete Antwort von ' + m.name + '.')
      input.current?.focus()
    },
    fail,
  }
  /** Leaves a thread and shows the newest letter. */
  function toEnd() {
    goTo(undefined)
    focus('')
    follow((v) => v + 1)
  }
  function open(next: string) {
    if (next !== id) load('')
    goTo(undefined)
    info('')
    choose(next)
    focus('')
    auto(false)
    select([])
    setTitle('')
    edit('')
    respond(undefined)
    warn('')
    prioritize(false)
  }
  async function create() {
    lock(true)
    try {
      open(
        await window.nexus.createRoom({
          title: title.trim() || agents.find((a) => a.id === selected[0])!.name,
          members: selected,
        }),
      )
    } catch (e) {
      fail(e)
    } finally {
      lock(false)
    }
  }
  async function send() {
    if (!room || busy || data.active || !text.trim() || routing.error || conflict) return
    lock(true)
    warn('')
    try {
      await window.nexus.post({
        room: id,
        id: crypto.randomUUID(),
        targets: routing.targets,
        chain: chain ? { maxCalls, seconds } : undefined,
        body: text,
        reply: reply?.id,
        priority: high ? 'high' : 'normal',
      })
      edit('')
      auto(false)
      if (thread && !reply) toEnd()
      else follow((v) => v + 1)
      respond(undefined)
      prioritize(false)
    } catch (e) {
      fail(e)
    } finally {
      lock(false)
    }
  }
  return (
    <div className="chats" hidden={hidden}>
      <div className="rooms">
        <button className="new" onClick={() => open('')}>
          <Plus />
          Neuer Chat
        </button>
        <input
          aria-label="Chats und Mitglieder suchen"
          placeholder="Chat oder Mitglied"
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Chats filtern" value={filter} onChange={(e) => show(e.target.value)}>
          <option value="">Alle Chats</option>
          <option value="pin">Angeheftet</option>
          <option value="unread">Ungelesen</option>
          <option value="direct">Direkt</option>
          <option value="group">Gruppen</option>
        </select>
        {!matches.length && rooms.length > 0 && <small>Keine passenden Chats</small>}
        {matches.map((r) => (
          <button
            key={r.id}
            className={id === r.id ? 'selected' : ''}
            onClick={() => {
              if (id !== r.id) open(r.id)
            }}
          >
            {r.members.length === 1 ? <MessageSquare /> : <Users />}
            <span>
              {pinned(r.id) ? '★ ' : ''}
              {r.title}
              {unread(r) ? ' •' : ''}
              <small>{r.members.length === 1 ? 'Direkt' : r.members.length + ' Profile'}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="conversation">
        {!room ? (
          <form
            className="createChat"
            onSubmit={(e) => {
              e.preventDefault()
              void create()
            }}
          >
            <h2>Neuer Chat</h2>
            <p>Ein Profil für eine Direktnachricht oder bis zu acht für eine Gruppe auswählen.</p>
            <input
              aria-label="Chatname"
              placeholder="Chatname"
              required={selected.length > 1}
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            {agents.map((a) => (
              <label key={a.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(a.id)}
                  disabled={selected.length >= 8 && !selected.includes(a.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked ? [...selected, a.id] : selected.filter((s) => s !== a.id),
                    )
                  }
                />
                {a.name}{' '}
                <small>
                  {a.provider} · {a.model || 'CLI-Standard'}
                </small>
              </label>
            ))}
            {!agents.length && (
              <button type="button" className="new" onClick={manage}>
                Aktives Profil mit Position anlegen
              </button>
            )}
            <button
              className="primary"
              disabled={busy || !selected.length || (selected.length > 1 && !title.trim())}
            >
              Chat erstellen
            </button>
          </form>
        ) : (
          <>
            {manual && (
              <Manual
                catalog={data.skills ?? []}
                room={room}
                team={team}
                request={manual.request}
                close={(message) => {
                  if (message) {
                    toEnd()
                    info(message)
                  }
                  showManual(undefined)
                }}
              />
            )}
            <div className="roomTitle">
              <button className="manualLaunch" onClick={() => showManual({})}>
                Freebuff · Übergabe vorbereiten
              </button>
              <h3>{room.title}</h3>
              <div className="mentions">
                <button onClick={() => remember('pin:' + id, pinned(id) ? '' : '1')}>
                  {pinned(id) ? 'Lösen' : 'Anheften'}
                </button>
                <button
                  onClick={() =>
                    remember('read:' + id, unread(room) ? room.latest || 'empty' : 'unread')
                  }
                >
                  {unread(room) ? 'Als gelesen markieren' : 'Als ungelesen markieren'}
                </button>
              </div>
              <div className="mentions">
                {room.members.map((m) => (
                  <button key={m.id} title={m.provider} onClick={() => address(m.name)}>
                    {mention(m.name)}
                  </button>
                ))}
              </div>
              {thread && (
                <button className="new" onClick={() => focus('')}>
                  Alle Nachrichten anzeigen
                </button>
              )}
            </div>
            {notice && (
              <div className="bar manualNotice" role="status">
                {notice}
                <button title="Hinweis schließen" onClick={() => info('')}>
                  <X />
                </button>
              </div>
            )}
            <Letters
              key={id + thread}
              room={room}
              thread={thread}
              place={place}
              target={id === initial ? target : undefined}
              data={data}
              sent={sent}
              actions={actions}
            />
            {reply && (
              <div className="bar">
                <small>
                  Zitat von {reply.name} · {reply.body.slice(0, 65)}
                </small>
                <button title="Zitat entfernen" onClick={() => respond(undefined)}>
                  <X />
                </button>
              </div>
            )}
            <div className="composer">
              {room.members.length > 1 && (
                <div className="chain">
                  <label>
                    <input
                      type="checkbox"
                      checked={chain}
                      onChange={(e) => auto(e.target.checked)}
                    />{' '}
                    Automatische Übergabe
                  </label>
                  {chain && (
                    <>
                      <label>
                        Max. Aufrufe{' '}
                        <select value={maxCalls} onChange={(e) => limit(Number(e.target.value))}>
                          {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Zeitlimit{' '}
                        <select value={seconds} onChange={(e) => duration(Number(e.target.value))}>
                          {[30, 60, 180, 300, 600, 900].map((n) => (
                            <option key={n} value={n}>
                              {n} s
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                </div>
              )}
              <textarea
                placeholder="Nachricht schreiben …"
                ref={input}
                maxLength={12000}
                value={text}
                onChange={(e) => edit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send()
                }}
              />
              <div className="bar">
                <label>
                  <input
                    type="checkbox"
                    checked={high}
                    onChange={(e) => prioritize(e.target.checked)}
                  />{' '}
                  Hohe Priorität
                </label>
                <div className="spacer" />
                <button
                  className="primary"
                  disabled={busy || !!data.active || !text.trim() || !!routing.error || conflict}
                  onClick={send}
                >
                  {chain ? 'Übergabe starten' : 'Senden'}
                  <ArrowUp />
                </button>
              </div>
            </div>
            <small className="notice">
              {routing.error ||
                (chain
                  ? conflict
                    ? 'Wähle 2 bis ' + maxCalls + ' Profile per @ aus.'
                    : 'Aufgabe und jeweils letzte Antwort · ' +
                      describe(routing.targets) +
                      ' · Kontingentverbrauch möglich'
                  : 'Online an ' +
                    room.members
                      .filter((m) => routing.targets.includes(m.id))
                      .map((m) => m.name)
                      .join(', ') +
                    ' · Kontingentverbrauch möglich')}
            </small>
          </>
        )}
        {error && (
          <p className="hint" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
