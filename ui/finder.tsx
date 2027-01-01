import { useEffect, useRef, useState } from 'react'
import type { Snapshot } from '../shared/api'
import { labels } from '../shared/models'
import type { Project } from '../shared/project'
import type { Hit } from '../shared/results'
import type { Tab } from './desk-layout'
import { folder } from './desk-data'
import { plain } from './errors'
import { listFiles, pickFiles, type Found } from './file-index'
import './finder.css'

export type Choice = {
  key: string
  label: string
  hint: string
  /** Extra words that lead here. They are not shown. */
  words?: string
  tab?: Tab
  item?: string
  run?: () => void
}
type Files = { files: Found[]; partial: boolean }
const kinds = { Auftrag: 'Auftrag', Chat: 'Nachricht', Aufgabe: 'Aufgabe', Wissen: 'Wissen' }

/** Everything that opens as a tab of the workspace. Only active profiles and approved projects. */
export const subjects = (data: Snapshot, projects: Project[]): Choice[] => [
  ...data.team.agents
    .filter((a) => a.state === 'active')
    .map((a) => ({
      key: 'agent:' + a.id,
      tab: `agent:${a.id}` as Tab,
      label: a.name,
      hint: 'Mitarbeiter · ' + labels[a.provider],
    })),
  ...data.rooms.map((r) => ({
    key: 'room:' + r.id,
    tab: `room:${r.id}` as Tab,
    label: r.title,
    hint: r.members.length > 1 ? 'Gruppenchat' : 'Direktchat',
  })),
  ...projects.map((p) => ({
    key: 'project:' + p.id,
    tab: `project:${p.id}` as Tab,
    label: folder(p.root),
    hint: 'Projekt',
  })),
]

export function Finder({
  choices,
  projects,
  project,
  pick,
  jump,
  close,
}: {
  choices: Choice[]
  projects: Project[]
  /** Preselected boundary, usually the active project of the workspace. */
  project?: string
  pick: (c: Choice, beside: boolean) => void
  jump: (hit: Hit) => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [query, search] = useState('')
  const [scope, limit] = useState('')
  const [at, move] = useState(0)
  const [hits, show] = useState<Hit[]>([])
  const [listed, list] = useState<Files>()
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const text = query.trim()
  const deep = text.length > 1
  useEffect(() => {
    // A chosen result closes the dialog by removing it. The focus returns to the trigger here.
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ref.current?.showModal()
    return () => {
      if (trigger?.isConnected) trigger.focus()
    }
  }, [])
  // File names are only read once somebody searches.
  useEffect(() => {
    if (!deep) return
    let alive = true
    list(undefined)
    void listFiles(
      projects.filter((p) => !scope || p.id === scope),
      window.nexus.entries,
      () => !alive,
    ).then((found) => alive && list(found))
    return () => {
      alive = false
    }
  }, [deep, scope, projects])
  useEffect(() => {
    show([])
    warn('')
    wait(deep)
    if (!deep) return
    let alive = true
    const timer = setTimeout(() => {
      window.nexus
        .searchResults({
          query: text.slice(0, 200),
          agent: '',
          kind: '',
          project: scope,
          from: 0,
          until: Number.MAX_SAFE_INTEGER,
        })
        .then((found) => alive && show(found.rows))
        .catch((e) => alive && warn(plain(e)))
        .finally(() => alive && wait(false))
    }, 180)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [text, deep, scope])

  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const name = (id: string) => folder(projects.find((p) => p.id === id)?.root ?? '')
  const direct = choices
    // Inside a project only the project itself is a safe match. Chats and profiles belong to none.
    .filter((c) => !scope || c.key === 'project:' + scope)
    .filter((c) => {
      const all = (c.label + ' ' + c.hint + ' ' + (c.words ?? '')).toLowerCase()
      return words.every((w) => all.includes(w))
    })
    .sort((a, b) => {
      const first = (c: Choice) => (words[0] && c.label.toLowerCase().startsWith(words[0]) ? 0 : 1)
      return first(a) - first(b)
    })
    .slice(0, 40)
  type Row = { key: string; group: string; label: string; hint: string; go: (b: boolean) => void }
  const rows: Row[] = [
    ...direct.map((c) => ({
      key: c.key,
      group: 'Öffnen und Aktionen',
      label: c.label,
      hint: c.hint,
      go: (beside: boolean) => pick(c, beside),
    })),
    ...(deep ? pickFiles(listed?.files ?? [], words, 12) : []).map((f) => ({
      key: 'file:' + f.project + f.path,
      group: 'Dateien',
      label: f.path.split('/').pop()!,
      hint: name(f.project) + ' · ' + f.path,
      go: (beside: boolean) =>
        pick(
          { key: f.path, label: f.path, hint: '', tab: `project:${f.project}`, item: f.path },
          beside,
        ),
    })),
    ...hits.map((h) => ({
      key: h.kind + h.id,
      group: 'Inhalte',
      label: h.title || kinds[h.kind],
      hint: [kinds[h.kind], h.project && name(h.project), h.snippet].filter(Boolean).join(' · '),
      go: () => jump(h),
    })),
  ]
  const index = Math.min(at, rows.length - 1)
  useEffect(() => {
    ref.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  const loading = deep && (busy || !listed)
  return (
    <dialog ref={ref} className="finder" aria-label="Suchen und öffnen" onClose={close}>
      <div className="finderTop">
        <input
          role="combobox"
          aria-label="Öffnen und Befehle"
          aria-expanded
          aria-controls="finderRows"
          aria-activedescendant={rows[index] ? 'finderRow' + index : undefined}
          placeholder="Projekt, Datei, Mitarbeiter, Chat, Einstellung oder Befehl"
          maxLength={200}
          value={query}
          onChange={(e) => {
            search(e.target.value)
            move(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const step = e.key === 'ArrowDown' ? 1 : -1
              if (rows.length) move((index + step + rows.length) % rows.length)
            } else if (e.key === 'Enter' && rows[index]) {
              e.preventDefault()
              rows[index].go(e.shiftKey)
            }
          }}
        />
        {!!projects.length && (
          <select
            aria-label="Suchbereich"
            value={scope}
            onChange={(e) => {
              limit(e.target.value)
              move(0)
            }}
          >
            <option value="">Überall</option>
            {[...projects]
              .sort((a, b) => Number(b.id === project) - Number(a.id === project))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  Nur {folder(p.root)}
                </option>
              ))}
          </select>
        )}
      </div>
      <div id="finderRows" role="listbox" aria-label="Treffer">
        {rows.map((r, i) => (
          <div key={r.key} role="presentation">
            {r.group !== rows[i - 1]?.group && (
              <h4 role="presentation" aria-hidden="true">
                {r.group}
              </h4>
            )}
            <div
              id={'finderRow' + i}
              role="option"
              aria-selected={i === index}
              onPointerMove={() => i !== index && move(i)}
              onClick={(e) => r.go(e.shiftKey)}
            >
              <span>{r.label}</span>
              <small>{r.hint}</small>
            </div>
          </div>
        ))}
        {!rows.length && !loading && (
          <p>
            Keine Treffer. Prüfe die Schreibweise
            {scope ? ' oder suche überall.' : ' oder suche mit weniger Wörtern.'}
          </p>
        )}
      </div>
      <div className="finderEnd">
        {error ? (
          <small role="alert">Inhalte nicht durchsucht. {error}</small>
        ) : (
          <small role="status">
            {loading
              ? 'Suche läuft …'
              : deep && listed?.partial
                ? 'Nicht alle Dateien erfasst. Große Ordner im Projekt öffnen.'
                : deep
                  ? rows.length + (rows.length === 1 ? ' Treffer' : ' Treffer angezeigt')
                  : 'Ab zwei Zeichen auch Dateien und Inhalte'}
          </small>
        )}
        <small>Eingabe öffnet · mit Umschalt daneben · Esc schließt</small>
      </div>
    </dialog>
  )
}
