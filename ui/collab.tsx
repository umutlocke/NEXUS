import { CopyButton, MessageText } from './message'
import { useEffect, useRef, useState } from 'react'
import { Users, RefreshCw, X, Plus } from 'lucide-react'
import {
  kinds,
  landed,
  unconfirmed,
  type Space,
  type Entry,
  type Draft,
  type Command,
} from '../shared/collab'
import './collab.css'
import { saveMarkdown } from './beta-download'
const fresh = (): Draft => ({
  kind: 'Dokument',
  id: crypto.randomUUID(),
  title: '',
  body: '',
  version: 0,
  owner: '',
  done: false,
})
function fields({ editor, updated, ...rest }: Entry) {
  return rest
}
export function Collab({
  useProfile,
  seed,
  close,
}: {
  seed: { title: string; body: string } | null
  close: () => void
  useProfile: (value: { name: string; instructions: string }) => void
}) {
  const [chat, talk] = useState(false)
  const [message, compose] = useState('')
  const [chatQuery, searchChat] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  const pending = useRef(0)
  const sequence = useRef(0)
  // The last change without an answer. The server may have stored it.
  const open = useRef<Exclude<Command, { action: 'read' }> | null>(null)
  // Repeating the same message keeps its id, so it cannot appear twice.
  const post = useRef({ id: '', text: '' })
  const [space, set] = useState<Space | null>(null)
  const [origin, url] = useState(localStorage.getItem('team-origin') || '')
  const [token, key] = useState('')
  const [query, filter] = useState('')
  const [needle, find] = useState('')
  const [replacement, replace] = useState('')
  const [type, kind] = useState('')
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const [dirty, mark] = useState(!!seed)
  const [draft, edit] = useState<Draft>(() =>
    seed ? { ...fresh(), kind: 'Ergebnis', ...seed } : fresh(),
  )
  const [when, last] = useState('')
  const reader = space?.me.role === 'Leser'
  const current = space?.items.find((i) => i.id === draft.id)
  const count = needle ? draft.body.split(needle).length - 1 : 0
  const overflow = draft.body.length + count * (replacement.length - needle.length) > 12000
  const conflict = !!draft.version && draft.version !== current?.version
  const discard = () => !dirty || window.confirm('Ungespeicherten Teamentwurf verwerfen?')
  const leave = () =>
    discard() && (!message.trim() || window.confirm('Ungesendete Teamnachricht verwerfen?'))
  function pick(value: Draft) {
    if (!discard()) return
    find('')
    replace('')
    edit(value)
    mark(false)
  }
  function update(value: Partial<Draft>) {
    edit({ ...draft, ...value })
    mark(true)
  }
  function exit() {
    if (!busy && leave()) close()
  }
  // The draft may have changed while the answer was missing. Those edits stay.
  const latest = useRef({ draft, message })
  latest.current = { draft, message }
  function finish(next: Space, request: Exclude<Command, { action: 'read' }>) {
    const { draft, message } = latest.current
    if (request.action === 'post') {
      if (message === request.text) compose('')
      post.current = { id: '', text: '' }
    } else if (request.action === 'remove') {
      if (draft.id !== request.id) return
      edit(fresh())
      mark(false)
    } else {
      const saved = next.items.find((i) => i.id === request.item.id)
      if (!saved || draft.id !== saved.id) return
      if (JSON.stringify(draft) !== JSON.stringify(request.item)) {
        edit({ ...draft, version: saved.version })
        return
      }
      edit(fields(saved))
      mark(false)
      filter('')
      kind('')
    }
  }
  function talkToTeam() {
    if (post.current.text !== message) post.current = { id: crypto.randomUUID(), text: message }
    void sync({ action: 'post', ...post.current })
  }
  async function sync(request: Command | 'connect' | 'disconnect', background = false) {
    if (pending.current && background) return
    const requestId = (pending.current = ++sequence.current)
    if (!background) lock(true)
    try {
      if (request === 'disconnect') {
        await window.nexus.teamDisconnect()
        talk(false)
        compose('')
        searchChat('')
        set(null)
        edit(fresh())
        mark(false)
        warn('')
        filter('')
        kind('')
        return
      }
      const next =
        request === 'connect'
          ? await window.nexus.teamConnect({ origin, token })
          : await window.nexus.teamExchange(request)
      if (requestId !== pending.current) return
      if (request === 'connect') {
        key('')
        localStorage.setItem('team-origin', new URL(origin).origin)
      }
      set(next)
      warn('')
      last(new Date().toLocaleTimeString('de-DE'))
      if (next && typeof request === 'object') {
        if (request.action !== 'read') finish(next, request)
        const earlier = open.current
        open.current = null
        if (earlier && landed(next, earlier)) finish(next, earlier)
      }
    } catch (e) {
      if (requestId === pending.current) {
        const text = String(e).split('Error: ').pop() || 'Synchronisierung fehlgeschlagen.'
        if (text === unconfirmed && typeof request === 'object' && request.action !== 'read')
          open.current = request
        // The hint about the open change is more useful than another connection error.
        if (!background || !open.current) warn(text)
      }
    } finally {
      if (requestId === pending.current) {
        pending.current = 0
        lock(false)
        if (open.current && !background) setTimeout(() => void sync({ action: 'read' }, true), 1000)
      }
    }
  }
  useEffect(() => {
    ref.current?.showModal()
    void sync({ action: 'read' })
  }, [])
  useEffect(() => {
    if (!space) return
    const timer = setInterval(() => {
      if (!document.hidden) void sync({ action: 'read' }, true)
    }, 15000)
    return () => clearInterval(timer)
  }, [!!space])
  useEffect(() => {
    if (!dirty && !message.trim()) return
    const guard = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', guard)
    return () => removeEventListener('beforeunload', guard)
  }, [dirty, message])
  const matches =
    space?.items
      .filter(
        (i) =>
          (!type || type === i.kind) &&
          [i.title, i.body, i.owner, i.editor].some((x) =>
            x.toLowerCase().includes(query.trim().toLowerCase()),
          ),
      )
      .sort((a, b) => b.updated - a.updated) || []
  return (
    <dialog
      className="collab"
      aria-label="Teambereich"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
    >
      <div className="bar">
        <Users />
        <h2>{space?.space || 'Teambereich'}</h2>
        <div className="spacer" />
        {space && (
          <>
            <small>
              {space.me.name} · {space.me.role}
            </small>
            <button disabled={busy} onClick={() => void sync({ action: 'read' })}>
              <RefreshCw />
              Abgleichen
            </button>
            <button
              disabled={busy}
              onClick={() => {
                if (leave()) void sync('disconnect')
              }}
            >
              Trennen
            </button>
          </>
        )}
        <button disabled={busy} title="Teambereich schließen" onClick={exit}>
          <X />
        </button>
      </div>
      {error && (
        <p role="alert" className="failed">
          {error}
        </p>
      )}
      {!space ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sync('connect')
          }}
        >
          <h3>Mit eurem Teamserver verbinden</h3>
          <p>
            Ihr benötigt eine Serveradresse und je einen persönlichen Schlüssel. Die Adresse bleibt
            auf diesem Gerät. Der Schlüssel gilt bis zum Trennen oder Neuladen der App.
          </p>
          {seed && <p>Die Vorschau bleibt lokal, bis du sie im Team speicherst.</p>}
          <label>
            Serveradresse
            <input
              type="url"
              disabled={busy}
              required
              placeholder="https://team.example.org"
              value={origin}
              onChange={(e) => url(e.target.value)}
            />
          </label>
          <label>
            Persönlicher Schlüssel
            <input
              required
              type="password"
              disabled={busy}
              autoComplete="off"
              maxLength={43}
              value={token}
              onChange={(e) => key(e.target.value.trim())}
            />
          </label>
          <button className="primary" disabled={busy || token.length !== 43}>
            Verbinden
          </button>
        </form>
      ) : (
        <>
          <div className="bar">
            <small>{space.members.map((m) => m.name).join(' · ')}</small>
            <div className="spacer" />
            <small>
              {new URL(origin).host} · Letzter Abruf {when}
            </small>
          </div>
          <div className="bar">
            <button
              className={!chat ? 'selected' : ''}
              aria-pressed={!chat}
              onClick={() => talk(false)}
            >
              Einträge {space.items.length}
            </button>
            <button
              className={chat ? 'selected' : ''}
              aria-pressed={chat}
              onClick={() => talk(true)}
            >
              Teamchat
            </button>
          </div>
          {chat && (
            <div className="teamTalk">
              {!reader && (
                <>
                  <textarea
                    aria-label="Teamnachricht"
                    placeholder="Nachricht an alle Teammitglieder"
                    disabled={busy}
                    rows={3}
                    maxLength={2000}
                    value={message}
                    onChange={(e) => compose(e.target.value)}
                  />
                  <div className="bar">
                    <button
                      className="primary"
                      disabled={busy || !message.trim()}
                      onClick={talkToTeam}
                    >
                      An Team senden
                    </button>
                    <small>
                      Für alle im Team · nur die letzten 100 Nachrichten bleiben erhalten.
                    </small>
                  </div>
                </>
              )}
              <input
                type="search"
                aria-label="Teamchat durchsuchen"
                value={chatQuery}
                onChange={(e) => searchChat(e.target.value)}
                placeholder="Nach Text oder Absender suchen"
              />
              <div>
                {!space.messages.length && <p>Noch keine Teamnachrichten.</p>}
                {space.messages
                  .filter((m) =>
                    (m.author + ' ' + m.text)
                      .toLowerCase()
                      .includes(chatQuery.trim().toLowerCase()),
                  )
                  .map((m) => (
                    <article key={m.id}>
                      <b>{m.author}</b> <small>{new Date(m.created).toLocaleString('de-DE')}</small>
                      <CopyButton text={m.text} label="Nachricht kopieren" />
                      <MessageText text={m.text} />
                      {!reader && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (discard()) {
                              update({
                                ...fresh(),
                                kind: 'Aufgabe',
                                title: m.text.split('\n')[0].slice(0, 140),
                                body: m.author + ' · ' + m.text,
                              })
                              talk(false)
                            }
                          }}
                        >
                          Als Aufgabe übernehmen
                        </button>
                      )}
                    </article>
                  ))}
              </div>
            </div>
          )}
          <div className="collabGrid" hidden={chat}>
            <div className="teamList">
              {!reader && (
                <button className="primary" disabled={busy} onClick={() => pick(fresh())}>
                  <Plus />
                  Neuer Eintrag
                </button>
              )}
              <input
                type="search"
                aria-label="Team durchsuchen"
                placeholder="Im Team suchen"
                value={query}
                onChange={(e) => filter(e.target.value)}
              />
              <select aria-label="Teamfilter" value={type} onChange={(e) => kind(e.target.value)}>
                <option value="">Alle Inhalte</option>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              {!matches.length && <p>Keine Einträge in dieser Ansicht.</p>}
              {matches.map((i) => (
                <button
                  key={i.id}
                  disabled={busy}
                  aria-pressed={draft.id === i.id}
                  onClick={() => pick(fields(i))}
                >
                  <b>
                    {i.done ? '✓ ' : ''}
                    {i.title}
                  </b>
                  <small>
                    {i.kind} · v{i.version} · {i.owner || i.editor}
                  </small>
                </button>
              ))}
            </div>
            <div className="teamEdit">
              {conflict && (
                <div className="teamConflict" role="alert">
                  <b>
                    {current ? 'Neuere Version von ' + current.editor : 'Eintrag wurde entfernt'}
                  </b>
                  {current && (
                    <>
                      <h4>{current.title}</h4>
                      <pre>{current.body}</pre>
                      <button disabled={busy} onClick={() => pick(fields(current))}>
                        Serverstand laden
                      </button>
                    </>
                  )}
                  {!reader && (
                    <button
                      disabled={busy}
                      onClick={() => update({ id: crypto.randomUUID(), version: 0 })}
                    >
                      Als Kopie bearbeiten
                    </button>
                  )}
                </div>
              )}
              <small>
                {draft.version ? 'Version ' + draft.version : 'Lokaler Entwurf'}
                {dirty ? ' · ungespeichert' : ''}
              </small>
              <fieldset disabled={busy || reader}>
                <label>
                  Inhaltstyp
                  <select
                    value={draft.kind}
                    onChange={(e) =>
                      update({ kind: e.target.value as Draft['kind'], done: false, owner: '' })
                    }
                  >
                    {kinds.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                {draft.kind === 'Agentenprofil' && (
                  <small>
                    Für die lokale Übernahme maximal 48 Zeichen im Titel und 2.000 Zeichen in den
                    Rollenhinweisen. Erst speichern, dann im Profilmanager prüfen.
                  </small>
                )}
                <label>
                  Titel
                  <input
                    maxLength={140}
                    value={draft.title}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                </label>
                {draft.kind === 'Aufgabe' && (
                  <div className="bar">
                    <label>
                      Zuständig
                      <select
                        value={draft.owner}
                        onChange={(e) => update({ owner: e.target.value })}
                      >
                        <option value="">Offen</option>
                        {space.members.map((m) => (
                          <option key={m.name}>{m.name}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft.done}
                        onChange={(e) => update({ done: e.target.checked })}
                      />{' '}
                      Erledigt
                    </label>
                  </div>
                )}
                <label>
                  Inhalt
                  <textarea
                    aria-label="Inhalt"
                    maxLength={12000}
                    rows={8}
                    value={draft.body}
                    onChange={(e) => update({ body: e.target.value })}
                  />
                </label>
                <details>
                  <summary>Suchen und ersetzen</summary>
                  <div className="bar">
                    <label>
                      Suchtext
                      <input
                        value={needle}
                        maxLength={200}
                        onChange={(e) => find(e.target.value)}
                      />
                    </label>
                    <label>
                      Ersatztext
                      <input
                        value={replacement}
                        maxLength={200}
                        onChange={(e) => replace(e.target.value)}
                      />
                    </label>
                    <button
                      disabled={!count || overflow}
                      onClick={() =>
                        update({ body: draft.body.replaceAll(needle, () => replacement) })
                      }
                    >
                      Alle ersetzen ({count})
                    </button>
                  </div>
                  {overflow && <p role="alert">Das Ergebnis überschreitet 12.000 Zeichen.</p>}
                </details>
              </fieldset>
              <small>
                {reader
                  ? 'Nur Lesezugriff.'
                  : 'Beim Speichern sind Titel und Inhalt für alle im Team sichtbar. Keine Zugangsdaten eintragen.'}
              </small>
              <div className="bar">
                {!reader && (
                  <button
                    className="primary"
                    disabled={busy || conflict || !dirty || !draft.title.trim()}
                    onClick={() => void sync({ action: 'write', item: draft })}
                  >
                    Im Team speichern
                  </button>
                )}
                <button
                  disabled={!draft.title.trim()}
                  onClick={() =>
                    saveMarkdown(
                      '# ' + draft.title + '\n\n' + draft.body + '\n',
                      'NEXUS-Team-' + draft.id + '.md',
                    )
                  }
                >
                  Markdown exportieren
                </button>
                {draft.kind === 'Agentenprofil' && draft.version > 0 && !conflict && !dirty && (
                  <button
                    disabled={busy || draft.title.length > 48 || draft.body.length > 2000}
                    onClick={() => {
                      if (leave()) useProfile({ name: draft.title, instructions: draft.body })
                    }}
                  >
                    Als lokales Profil prüfen
                  </button>
                )}
                {space.me.role === 'Inhaber' && draft.version > 0 && (
                  <button
                    disabled={busy || conflict}
                    onClick={() => {
                      if (window.confirm('Eintrag für das gesamte Team löschen?'))
                        void sync({ action: 'remove', id: draft.id, version: draft.version })
                    }}
                  >
                    Für alle löschen
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </dialog>
  )
}
