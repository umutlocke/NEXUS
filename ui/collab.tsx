import { useEffect, useRef, useState } from 'react'
import { Users, RefreshCw, X, Plus } from 'lucide-react'
import { kinds, type Space, type Entry, type Draft, type Command } from '../shared/collab'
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
  seed,
  close,
}: {
  seed: { title: string; body: string } | null
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pending = useRef(0)
  const sequence = useRef(0)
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
    if (!busy && discard()) close()
  }
  async function sync(request: Command | 'connect' | 'disconnect', background = false) {
    if (pending.current && background) return
    const requestId = (pending.current = ++sequence.current)
    if (!background) lock(true)
    try {
      if (request === 'disconnect') {
        await window.nexus.teamDisconnect()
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
        if (request.action === 'remove') {
          edit(fresh())
          mark(false)
        }
        if (request.action === 'write') {
          const saved = next.items.find((i) => i.id === request.item.id)
          if (saved) {
            edit(fields(saved))
            mark(false)
            filter('')
            kind('')
          }
        }
      }
    } catch (e) {
      if (requestId === pending.current)
        warn(String(e).split('Error: ').pop() || 'Synchronisierung fehlgeschlagen.')
    } finally {
      if (requestId === pending.current) {
        pending.current = 0
        lock(false)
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
    if (!dirty) return
    const guard = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', guard)
    return () => removeEventListener('beforeunload', guard)
  }, [dirty])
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
                if (discard()) void sync('disconnect')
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
          <div className="teamGrid">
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
