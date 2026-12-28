import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  Search as Lens,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
} from 'lucide-react'
import { kinds, type Hit, type Matches, type Search } from '../shared/results'
import type { Project } from '../shared/project'
import './results.css'
const empty = {
  saved: false,
  room: '',
  query: '',
  agent: '',
  project: '',
  kind: '' as Search['kind'],
  from: '',
  to: '',
}
function midnight(date: string, next = false) {
  const d = new Date(date + 'T00:00:00')
  if (next) d.setDate(d.getDate() + 1)
  return d.valueOf()
}
export function Results({
  share,
  rooms,
  jump,
}: {
  share: (hit: Hit) => void
  rooms: import('../shared/chat').Room[]
  jump: (hit: Hit) => void
}) {
  const [filter, set] = useState(empty)
  const [pages, page] = useState<NonNullable<Search['before']>[]>([])
  const [projects, folders] = useState<Project[]>([])
  const [list, show] = useState<Matches>()
  const [error, warn] = useState('')
  const [key, select] = useState('')
  const [rev, refresh] = useState(0)
  const [saving, save] = useState(false)
  const hit = list?.rows.find((x) => x.kind + x.id === key) || list?.rows[0]
  const fail = (e: unknown) => warn(String(e).split('Error: ').pop() || 'Fehler')
  useEffect(() => {
    void window.nexus.projects().then(folders).catch(fail)
  }, [rev])
  useEffect(() => {
    let alive = true
    show(undefined)
    warn('')
    const timer = setTimeout(() => {
      const { from, to, ...other } = filter
      if (from && to && from > to) {
        warn('Das Startdatum liegt nach dem Enddatum.')
        return
      }
      window.nexus
        .searchResults({
          ...other,
          from: from ? Math.max(0, midnight(from)) : 0,
          until: to ? midnight(to, true) : Number.MAX_SAFE_INTEGER,
          before: pages.at(-1),
        })
        .then((data) => {
          if (alive) show(data)
        })
        .catch((e) => {
          if (alive) fail(e)
        })
    }, 180)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [filter, pages, rev])
  function change(values: Partial<typeof empty>) {
    set({ ...filter, ...values })
    page([])
    select('')
  }
  async function assign(project?: string) {
    if (!hit) return
    save(true)
    try {
      if (project === undefined)
        await window.nexus.bookmark({ id: hit.id, kind: hit.kind, saved: !hit.saved })
      else await window.nexus.assignProject({ id: hit.id, kind: hit.kind, project })
      refresh((r) => r + 1)
      if (filter.project || filter.saved) page([])
    } catch (e) {
      fail(e)
    } finally {
      save(false)
    }
  }
  const options = projects.map((p) => (
    <option key={p.id} value={p.id} title={p.root}>
      {p.root.split(/[\\/]/).pop()}
    </option>
  ))
  return (
    <div className="results">
      <div className="resultBar">
        <h2>Ergebnisse</h2>
        <button aria-pressed={filter.saved} onClick={() => change({ saved: !filter.saved })}>
          {filter.saved ? '★' : '☆'} Gespeichert
        </button>
        <button
          onClick={() => {
            page([])
            refresh((r) => r + 1)
          }}
          title="Aktualisieren"
        >
          <RotateCw /> Aktualisieren
        </button>
      </div>
      <div className="resultSearch">
        <Lens />
        <input
          autoFocus
          aria-label="Ergebnisse durchsuchen"
          type="search"
          maxLength={200}
          placeholder="Aufträge, Chats, Aufgaben und Wissen durchsuchen …"
          value={filter.query}
          onChange={(e) => change({ query: e.target.value })}
        />
      </div>
      <div className="resultFilters">
        <select
          aria-label="Ergebnistyp"
          value={filter.kind}
          onChange={(e) => change({ kind: e.target.value as Search['kind'], room: '' })}
        >
          <option value="">Alle Typen</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select
          aria-label="Unterhaltung"
          value={filter.room}
          onChange={(e) => change({ room: e.target.value, kind: e.target.value ? 'Chat' : '' })}
        >
          <option value="">Alle Unterhaltungen</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>
        <input
          aria-label="Agent oder Absender"
          placeholder="Agent oder Absender"
          value={filter.agent}
          maxLength={120}
          onChange={(e) => change({ agent: e.target.value })}
        />
        <select
          aria-label="Projektfilter"
          value={filter.project}
          onChange={(e) => change({ project: e.target.value })}
        >
          <option value="">Alle Projekte</option>
          <option value="none">Ohne Projekt</option>
          {options}
        </select>
        {(['from', 'to'] as const).map((k) => (
          <label key={k}>
            {k === 'from' ? 'Von' : 'Bis'}{' '}
            <input
              type="date"
              min="1970-01-01"
              value={filter[k]}
              onChange={(e) => change({ [k]: e.target.value })}
            />
          </label>
        ))}
        <button onClick={() => change(empty)}>Zurücksetzen</button>
      </div>
      {error && (
        <p role="alert" className="failed">
          {error}
        </p>
      )}
      <div className="resultGrid">
        <div className="resultList">
          <div className="resultBar">
            <b>Neueste zuerst</b>
            <span>Seite {pages.length + 1}</span>
            <button
              aria-label="Vorherige Seite"
              disabled={!pages.length}
              onClick={() => page(pages.slice(0, -1))}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Nächste Seite"
              disabled={!list?.more}
              onClick={() => {
                const last = list?.rows.at(-1)
                if (last) {
                  const { kind, id, time } = last
                  page([...pages, { kind, id, time }])
                }
              }}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="resultRows" key={pages.length}>
            {!error && !list && <p role="status">Suche läuft …</p>}
            {list && !hit && (
              <p role="status">
                {pages.length || Object.values(filter).some(Boolean)
                  ? 'Keine Treffer. Passe die Filter an.'
                  : 'Noch keine Ergebnisse. Hier erscheinen lokale Aufträge, Chatnachrichten, Aufgaben und aktive Wissenseinträge.'}
              </p>
            )}
            {list?.rows.map((r) => (
              <button
                key={r.kind + r.id}
                aria-pressed={hit === r}
                onClick={() => select(r.kind + r.id)}
              >
                <small>
                  {r.saved ? '★ ' : ''}
                  {r.kind}
                  {r.version ? ' · v' + r.version : ''} ·{' '}
                  {new Date(r.time).toLocaleDateString('de-DE')}
                </small>
                <strong>{r.title}</strong>
                <span>
                  {r.agent && r.agent + ' · '}
                  {r.snippet.slice(0, 140)}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="resultDetail" key={hit?.kind + String(hit?.id)}>
          <small>VORSCHAU</small>
          {hit ? (
            <>
              <h3>{hit.title}</h3>
              <div>
                {hit.kind}
                {hit.version ? ' · Version ' + hit.version : ''} ·{' '}
                {new Date(hit.time).toLocaleString('de-DE')}
              </div>
              {hit.agent && <p>{hit.agent}</p>}
              <button className="primary" onClick={() => jump(hit)}>
                <ArrowUpRight /> Ursprung öffnen
              </button>
              <button disabled={saving} onClick={() => void assign()}>
                {hit.saved ? 'Merker entfernen' : 'Merken'}
              </button>
              <button onClick={() => share(hit)}>Vorschau ins Team übernehmen …</button>
              <label>
                <FolderOpen /> Projekt{' '}
                <select
                  aria-label="Projekt zuordnen"
                  disabled={saving || !projects.length}
                  value={hit.project}
                  onChange={(e) => assign(e.target.value)}
                >
                  <option value="">Ohne Projekt</option>
                  {options}
                </select>
              </label>
              {!projects.length && (
                <p>
                  Öffne unter „Projekte“ einen Ordner und aktualisiere die Liste, um Ergebnisse
                  zuzuordnen.
                </p>
              )}
              <pre>{hit.snippet || 'Kein Vorschautext vorhanden.'}</pre>
            </>
          ) : (
            <p>Wähle links einen Eintrag. Die Suche bleibt auf diesem Gerät.</p>
          )}
        </div>
      </div>
    </div>
  )
}
