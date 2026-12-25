import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Plus, Reply, Users, MessageSquare, X } from 'lucide-react'
import type { Snapshot } from '../shared/api'
import type { Letter } from '../shared/chat'
import './chats.css'
import { mention, route, threadRoots } from '../shared/routing'
const labels = {
  queued: 'Wartet',
  running: 'Arbeitet …',
  done: 'Beantwortet',
  failed: 'Fehler',
  stopped: 'Gestoppt',
  paused: 'Unterbrochen',
}

export function Chats({
  data,
  hidden,
  manage,
}: {
  data: Snapshot
  hidden: boolean
  manage: () => void
}) {
  const { rooms, team } = data
  const [id, choose] = useState(rooms[0]?.id ?? '')
  const [selected, select] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [text, edit] = useState('')
  const [reply, respond] = useState<Letter>()
  const [thread, focus] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const [items, setItems] = useState<Letter[]>([])
  const [high, prioritize] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const room = rooms.find((r) => r.id === id)
  const routing = route(text, room?.members ?? [])
  const roots = threadRoots(items)
  const visible = thread ? items.filter((m) => roots.get(m.id) === thread) : items
  function address(name: string) {
    edit((previous) => mention(name) + ' ' + previous)
    input.current?.focus()
  }
  const agents = team.agents.filter((a) => a.position && a.state === 'active')
  const fail = (e: unknown) => warn(String(e).split('Error: ').pop() || 'Fehler')
  useEffect(() => {
    let valid = true
    if (id)
      void window.nexus
        .readRoom(id)
        .then((rows) => {
          if (valid) setItems(rows)
        })
        .catch(fail)
    return () => {
      valid = false
    }
  }, [id, data])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [items.length, id, hidden])
  function open(next: string) {
    if (next !== id) setItems([])
    choose(next)
    focus('')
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
    if (!room || busy || data.active || !text.trim() || routing.error) return
    lock(true)
    warn('')
    try {
      await window.nexus.post({
        room: id,
        id: crypto.randomUUID(),
        targets: routing.targets,
        body: text,
        reply: reply?.id,
        priority: high ? 'high' : 'normal',
      })
      edit('')
      if (thread && !reply) focus('')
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
        {rooms.map((r) => (
          <button
            key={r.id}
            className={id === r.id ? 'selected' : ''}
            onClick={() => {
              if (id !== r.id) open(r.id)
            }}
          >
            {r.members.length === 1 ? <MessageSquare /> : <Users />}
            <span>
              {r.title}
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
            <div className="roomTitle">
              <h3>{room.title}</h3>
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
            <div className="letters">
              {!items.length && (
                <p>
                  Noch keine Nachrichten. Mit „Antworten“ kannst du später eine einzelne Nachricht
                  als Kontext mitsenden.
                </p>
              )}
              {visible.map((m) => (
                <div key={m.id} className="letter">
                  <div className="bar">
                    <b>{m.name}</b>
                    <small>
                      {new Date(m.created).toLocaleString('de-DE')}{' '}
                      {m.priority === 'high' ? ' · Hoch' : ''} {m.model}
                    </small>
                    <div className="spacer" />
                    {!thread && <button onClick={() => focus(roots.get(m.id)!)}>Thread</button>}
                    <button
                      onClick={() => {
                        respond(m)
                        input.current?.focus()
                      }}
                    >
                      <Reply />
                      Antworten
                    </button>
                  </div>
                  {m.reply && (
                    <small>↳ {items.find((i) => i.id === m.reply)?.body.slice(0, 90)}</small>
                  )}
                  <p>{m.body}</p>
                  {m.sender !== 'user' && room.members.length > 1 && (
                    <div className="mentions">
                      {room.members
                        .filter((a) => a.id !== m.sender)
                        .map((a) => (
                          <button
                            key={a.id}
                            onClick={() => {
                              respond(m)
                              edit(
                                mention(a.name) +
                                  ' Bitte prüfe die weitergeleitete Antwort von ' +
                                  m.name +
                                  '.',
                              )
                              input.current?.focus()
                            }}
                          >
                            An {a.name} weitergeben
                          </button>
                        ))}
                    </div>
                  )}
                  {m.receipts.map((r) => (
                    <small key={r.target} className={r.state === 'failed' ? 'failed' : ''}>
                      {room.members.find((p) => p.id === r.target)?.name} · {labels[r.state]}{' '}
                      {r.error}
                    </small>
                  ))}
                </div>
              ))}
              <div ref={end} />
            </div>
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
                  disabled={busy || !!data.active || !text.trim() || !!routing.error}
                  onClick={send}
                >
                  Senden
                  <ArrowUp />
                </button>
              </div>
            </div>
            <small className="notice">
              {routing.error ||
                'Online an ' +
                  room.members
                    .filter((m) => routing.targets.includes(m.id))
                    .map((m) => m.name)
                    .join(', ') +
                  ' · Kontingentverbrauch möglich'}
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
