import { useEffect, useRef, useState } from 'react'
import { BookOpen, Plus, X, Archive, Trash2, Search } from 'lucide-react'
import type { Snapshot } from '../shared/api'
import { blank, fields, scopes, inScope, type Entry, type Note, type Index } from '../shared/memory'
import './library.css'
import { maxBytes } from '../shared/memory'
import { ArrowLeftRight, Download, Upload } from 'lucide-react'
import { ExchangeDialog } from './exchange'
const api = window.nexus
export function Library({
  data,
  hidden,
  initial,
}: {
  initial?: string
  data: Snapshot
  hidden: boolean
}) {
  const upload = useRef<HTMLInputElement>(null)
  const [catalog, all] = useState<Index[]>([])
  const [status, report] = useState('')
  const [rows, list] = useState<Index[]>([])
  const [query, filter] = useState('')
  const [archived, archive] = useState(false)
  const [scope, group] = useState('')
  const [refresh, reload] = useState(0)
  const [limit, more] = useState(200)
  const [form, set] = useState<Entry>(blank)
  const [current, select] = useState<Note>()
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const [past, revision] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const [editing, setEditing] = useState(false)
  const [exchangeOpen, setExchangeOpen] = useState(false)
  useEffect(() => {
    if (editing && !dialog.current?.open) dialog.current?.showModal()
  }, [editing])
  function closeEditor() {
    dialog.current?.close()
    setEditing(false)
    all([])
    select(undefined)
    set(blank())
    revision(0)
    warn('')
  }
  const team = data.team
  const owners =
    form.scope === 'Agent'
      ? team.agents
      : form.scope === 'Position'
        ? team.positions
        : form.scope === 'Organisation'
          ? team.units
          : null
  const fail = (e: unknown) => warn(String(e).split('Error: ').pop() || 'Fehler')
  useEffect(() => {
    let alive = true
    const delay = setTimeout(
      () =>
        void api
          .notes({ query, archived })
          .then((r) => {
            if (alive) list(r)
          })
          .catch(fail),
      120,
    )
    return () => {
      alive = false
      clearTimeout(delay)
    }
  }, [query, archived, refresh])
  useEffect(() => more(200), [query, archived, scope])
  useEffect(() => {
    if (initial) void open(initial)
  }, [initial])
  async function open(id?: string) {
    warn('')
    lock(true)
    try {
      const n = id ? await api.readNote({ id }) : undefined
      all([...(await api.notes({})), ...(await api.notes({ archived: true }))])
      select(n)
      set(n ? fields(n) : blank())
      revision(0)
      setEditing(true)
    } catch (e) {
      fail(e)
    } finally {
      lock(false)
    }
  }
  async function save(type: 'save' | 'archive' | 'delete') {
    if (type === 'delete' && !window.confirm('Eintrag und alle Versionen dauerhaft löschen?'))
      return
    lock(true)
    warn('')
    try {
      const base = current && { id: current.id, version: current.version }
      if (type === 'delete' && base) await api.editNote({ type: 'delete', base })
      else
        await api.editNote({
          type: 'save',
          base,
          form:
            type === 'archive'
              ? { ...form, archived: !form.archived, grants: [], visible: false }
              : form,
        })
      closeEditor()
      reload((x) => x + 1)
    } catch (e) {
      fail(e)
    } finally {
      lock(false)
    }
  }
  const shown = rows.filter((n) => !scope || n.scope === scope)
  async function importNotes(file: File) {
    if (file.size > maxBytes) {
      warn('Datei größer als 5 MiB.')
      return
    }
    if (!window.confirm('Als private Kopien ohne Profilrechte importieren?')) return
    try {
      const count = await api.importNotes(await file.text())
      warn('')
      report(count + ' private Kopien importiert.')
      group('')
      filter('')
      archive(false)
      reload((n) => n + 1)
    } catch {
      warn('Import fehlgeschlagen. NEXUS-Format, Verweise und laufende Aufträge prüfen.')
    }
  }
  async function exportNotes() {
    if (
      !window.confirm(
        shown.length +
          ' angezeigte Einträge mit aktuellen Texten und Quellen als unverschlüsseltes JSON exportieren?',
      )
    )
      return
    try {
      const text = await api.exportNotes(shown.map(({ id, version }) => ({ id, version })))
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'NEXUS-Wissen.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e) {
      fail(e)
    }
  }
  const alert = error && (
    <p role="alert" className="hint">
      {error}
    </p>
  )
  return (
    <div className="library" hidden={hidden}>
      <div className="bar">
        <BookOpen />
        <h3>Wissensbibliothek</h3>
        <div className="spacer" />
        <button className={archived ? 'selected' : ''} onClick={() => archive(!archived)}>
          <Archive />
          {archived ? 'Zur Bibliothek' : 'Archiv'}
        </button>
        <button className="primary" onClick={() => void open()}>
          <Plus />
          Neuer Eintrag
        </button>
      </div>
      <div className="bar">
        <Search />
        <input
          placeholder="Titel, Inhalt, Quelle oder Tag suchen …"
          aria-label="Wissen suchen"
          maxLength={200}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <select aria-label="Bereich filtern" value={scope} onChange={(e) => group(e.target.value)}>
          <option value="">Alle Bereiche</option>
          {scopes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="bar">
        <small>
          {shown.length} Einträge · {archived ? 'Archiv' : 'Lokal gespeichert'}
        </small>
      </div>
      <div className="bar">
        <input
          hidden
          ref={upload}
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void importNotes(f)
          }}
        />
        <button onClick={() => upload.current?.click()}>
          <Upload />
          Importieren
        </button>
        <button disabled={!shown.length || shown.length > 500} onClick={() => void exportNotes()}>
          <Download />
          Auswahl exportieren
        </button>
        <button onClick={() => setExchangeOpen(true)}>
          <ArrowLeftRight />
          Austausch
        </button>
        <small>{status || 'JSON · bis zu 500 Einträge und 5 MiB'}</small>
      </div>
      {!editing && alert}
      <div className="shelf">
        {shown.slice(0, limit).map((n) => (
          <button key={n.id} className="book" onClick={() => void open(n.id)}>
            <small>
              {n.scope} · Version {n.version}
            </small>
            <strong>{n.title}</strong>
            <span>{n.tags.map((t) => '#' + t).join(' ')}</span>
            <small>
              {n.grants.length ? n.grants.length + ' Freigaben' : 'Privat'} ·{' '}
              {new Date(n.updated).toLocaleDateString('de-DE')}
            </small>
          </button>
        ))}
      </div>
      {shown.length > limit && <button onClick={() => more(limit + 200)}>Weitere Einträge</button>}
      {!shown.length && (
        <p className="emptyNote">
          {archived || query || scope
            ? 'Keine passenden Einträge.'
            : 'Lege einen Eintrag an. Du bestimmst, welche Profile ihn verwenden dürfen.'}
        </p>
      )}
      <dialog ref={dialog} onCancel={closeEditor}>
        <div className="bar">
          <h3>{current ? 'Eintrag bearbeiten' : 'Wissen festhalten'}</h3>
          <div className="spacer" />
          {current && (
            <select
              aria-label="Version anzeigen"
              value={past || current.version}
              onChange={async (e) => {
                const version = Number(e.target.value)
                lock(true)
                try {
                  const old = await api.readNote({ id: current.id, version })
                  if (!dialog.current?.open) return
                  revision(version)
                  set({
                    ...fields(old),
                    archived: current.archived,
                    ...(version === current.version ? {} : { grants: [], visible: false }),
                  })
                } catch (e) {
                  fail(e)
                } finally {
                  lock(false)
                }
              }}
            >
              {Array.from({ length: current.version }, (_, i) => (
                <option key={i} value={current.version - i}>
                  Version {current.version - i}
                </option>
              ))}
            </select>
          )}
          <button title="Eintrag schließen" onClick={closeEditor}>
            <X />
          </button>
        </div>
        {!!past && past !== current?.version && (
          <p>Speichern legt eine neue Version ohne bisherige Freigaben an.</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save('save')
          }}
        >
          <label>
            Titel
            <input
              required
              maxLength={140}
              value={form.title}
              onChange={(e) => set({ ...form, title: e.target.value })}
            />
          </label>
          <div className="bar">
            <label>
              Bereich
              <select
                aria-label="Wissensbereich"
                value={form.scope}
                onChange={(e) =>
                  set({
                    ...form,
                    scope: e.target.value as Entry['scope'],
                    owner: '',
                    grants: [],
                    visible: false,
                  })
                }
              >
                {scopes.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {owners && (
              <label>
                Zuordnung
                <select
                  required
                  value={form.owner}
                  onChange={(e) => set({ ...form, owner: e.target.value, grants: [] })}
                >
                  <option value="">Auswählen …</option>
                  {owners.map((o) => (
                    <option value={o.id} key={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label>
            Inhalt
            <textarea
              required
              rows={7}
              maxLength={64000}
              value={form.body}
              onChange={(e) => set({ ...form, body: e.target.value })}
            />
          </label>
          <label>
            Kurzfassung
            <textarea
              rows={2}
              maxLength={4000}
              value={form.summary}
              onChange={(e) => set({ ...form, summary: e.target.value })}
            />
          </label>
          <label>
            Quelle
            <input
              maxLength={1200}
              value={form.source}
              onChange={(e) => set({ ...form, source: e.target.value })}
            />
          </label>
          <label>
            Tags · mit Komma trennen
            <input
              value={form.tags.join(',')}
              onChange={(e) =>
                set({ ...form, tags: e.target.value ? e.target.value.split(',') : [] })
              }
            />
          </label>
          <details>
            <summary>Querverweise · {form.links.length}</summary>
            {catalog
              .filter((n) => n.id !== current?.id)
              .map((n) => (
                <label key={n.id} className="check">
                  <input
                    type="checkbox"
                    checked={form.links.includes(n.id)}
                    onChange={(e) =>
                      set({
                        ...form,
                        links: e.target.checked
                          ? [...form.links, n.id]
                          : form.links.filter((k) => k !== n.id),
                      })
                    }
                  />
                  {n.title}
                  {n.archived ? ' · Archiv' : ''}
                </label>
              ))}
            <p>Rückverweise</p>
            {catalog
              .filter((n) => current && n.links.includes(current.id))
              .map((n) => (
                <button
                  type="button"
                  key={n.id}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Zum Eintrag wechseln und ungespeicherte Änderungen verwerfen?',
                      )
                    )
                      void open(n.id)
                  }}
                >
                  {n.title}
                </button>
              ))}
          </details>
          {!form.archived && (
            <label className="check">
              <input
                type="checkbox"
                checked={form.visible}
                onChange={(e) => set({ ...form, visible: e.target.checked })}
              />
              Titel, Tags und sichtbare Verweise im Graphen zeigen
            </label>
          )}
          {!form.archived && (
            <details>
              <summary>Profilfreigaben · {form.grants.length}</summary>
              <p>
                Nur ausgewählte Profile im passenden Bereich dürfen diesen Eintrag als Kontext
                erhalten.
              </p>
              {team.agents
                .filter((a) => inScope(form, a, team) || form.grants.includes(a.id))
                .map((a) => (
                  <label key={a.id} className="check">
                    <input
                      type="checkbox"
                      checked={form.grants.includes(a.id)}
                      onChange={(e) =>
                        set({
                          ...form,
                          grants: e.target.checked
                            ? [...form.grants, a.id]
                            : form.grants.filter((g) => g !== a.id),
                        })
                      }
                    />
                    {a.name} · {a.provider}
                  </label>
                ))}
            </details>
          )}
          {alert}
          <div className="bar">
            {current && (
              <>
                <button type="button" disabled={busy} onClick={() => void save('delete')}>
                  <Trash2 />
                  Löschen
                </button>
                <button type="button" disabled={busy} onClick={() => void save('archive')}>
                  <Archive />
                  {form.archived ? 'Zurückholen' : 'Archivieren'}
                </button>
              </>
            )}
            <div className="spacer" />
            <button className="primary" disabled={busy || !form.title.trim() || !form.body.trim()}>
              Eintrag speichern
            </button>
          </div>
        </form>
      </dialog>
      {exchangeOpen && <ExchangeDialog close={() => setExchangeOpen(false)} />}
    </div>
  )
}
