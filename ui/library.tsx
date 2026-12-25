import { useEffect, useRef, useState } from 'react'
import { BookOpen, Plus, X, Archive, Trash2, Search } from 'lucide-react'
import type { Snapshot } from '../shared/api'
import { blank, fields, scopes, inScope, type Entry, type Note, type Index } from '../shared/memory'
import './library.css'
const api = window.nexus
export function Library({ data, hidden }: { data: Snapshot; hidden: boolean }) {
  const [rows, list] = useState<Index[]>([])
  const [query, filter] = useState('')
  const [archived, archive] = useState(false)
  const [scope, group] = useState('')
  const [refresh, reload] = useState(0)
  const [form, set] = useState<Entry>(blank)
  const [current, select] = useState<Note>()
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const [past, revision] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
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
  async function open(id?: string) {
    warn('')
    lock(true)
    try {
      const n = id ? await api.readNote({ id }) : undefined
      select(n)
      set(n ? fields(n) : blank())
      revision(0)
      if (!dialog.current?.open) dialog.current?.showModal()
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
      dialog.current?.close()
      reload((x) => x + 1)
    } catch (e) {
      fail(e)
    } finally {
      lock(false)
    }
  }
  const shown = rows.filter((n) => !scope || n.scope === scope)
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
      {!dialog.current?.open && alert}
      <div className="shelf">
        {shown.map((n) => (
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
      {!shown.length && (
        <p className="emptyNote">
          {archived || query || scope
            ? 'Keine passenden Einträge.'
            : 'Lege einen Eintrag an. Du bestimmst, welche Profile ihn verwenden dürfen.'}
        </p>
      )}
      <dialog ref={dialog} onClose={() => warn('')}>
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
          <button title="Eintrag schließen" onClick={() => dialog.current?.close()}>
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
    </div>
  )
}
