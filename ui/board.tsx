import { useEffect, useRef, useState } from 'react'
import { Plus, X, CalendarDays, Search } from 'lucide-react'
import { taskForm, fields, stages, type Form, type Task } from '../shared/tasks'
import type { Snapshot } from '../shared/api'
import './board.css'
const columns = [
  ['Backlog', 'Geplant'],
  ['In Bearbeitung', 'Wartet auf Agent'],
  ['Wartet auf Benutzer', 'Im Review', 'Blockiert'],
  ['Abgeschlossen'],
  ['Abgebrochen'],
]
const labels = ['Planung', 'Bearbeitung', 'Prüfung', 'Erledigt', 'Abgebrochen']
const rank = { Hoch: 0, Normal: 1, Niedrig: 2 }
const api = window.nexus
export function Board({ data, hidden }: { data: Snapshot; hidden: boolean }) {
  const [tasks, set] = useState<Task[]>([])
  const [id, choose] = useState('')
  const [query, filter] = useState('')
  const [error, warn] = useState('')
  const [form, change] = useState<Form>(taskForm.parse({ title: 'Neu' }))
  const [version, revision] = useState<number>()
  const dialog = useRef<HTMLDialogElement>(null)
  const current = tasks.find((t) => t.id === id)
  const agents = data.team.agents.filter((a) => a.position && a.state === 'active')
  const fail = (e: unknown) => warn(String(e).split('Error: ').pop() || 'Fehler')
  useEffect(() => {
    let seq = 0
    function load() {
      const key = ++seq
      void api
        .tasks()
        .then((list) => {
          if (key === seq) set(list)
        })
        .catch(fail)
    }
    const off = api.subscribe(load)
    load()
    return () => {
      seq++
      off()
    }
  }, [])
  function open(t?: Task) {
    warn('')
    choose(t?.id ?? '')
    revision(t?.version)
    change(t ? fields(t) : { ...taskForm.parse({ title: 'Neu' }), title: '' })
    dialog.current?.showModal()
  }
  async function save() {
    try {
      await api.saveTask({ id: id || undefined, version, form })
      dialog.current?.close()
    } catch (e) {
      fail(e)
    }
  }
  const input = (key: keyof Form, label: string, max: number, lines = 2) => (
    <label>
      {label}
      <textarea
        maxLength={max}
        rows={lines}
        value={String(form[key])}
        onChange={(e) => change({ ...form, [key]: e.target.value, accepted: false })}
      />
    </label>
  )
  const filtered = tasks
    .filter((t) => (t.title + ' ' + t.description).toLowerCase().includes(query.toLowerCase()))
    .sort(
      (a, b) => rank[a.priority] - rank[b.priority] || (a.due || 'z').localeCompare(b.due || 'z'),
    )
  return (
    <div className="board" hidden={hidden}>
      <div className="bar">
        <h2>Aufgaben</h2>
        <small>{filtered.length} Karten</small>
        <div className="spacer" />
        <Search size={16} />
        <input
          aria-label="Aufgaben suchen"
          placeholder="Suchen …"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <button className="primary" onClick={() => open()}>
          <Plus />
          Neue Aufgabe
        </button>
      </div>
      <div className="lanes">
        {columns.map((states, index) => {
          const cards = filtered.filter((t) => states.includes(t.state))
          return (
            <div className="lane" key={index}>
              <div className="bar">
                <i />
                {labels[index]}
                <small>{cards.length}</small>
              </div>
              {cards.map((t) => (
                <button className="taskCard" key={t.id} onClick={() => open(t)}>
                  <small className={t.priority === 'Hoch' ? 'stopped' : ''}>
                    {t.state} · {t.priority}
                  </small>
                  <strong>{t.title}</strong>
                  <small>
                    {t.owner
                      ? (data.team.agents.find((a) => a.id === t.owner)?.name ?? 'Profil fehlt')
                      : 'Automatische Zuweisung'}
                  </small>
                  <progress max={100} value={t.progress} />
                  <small>
                    {t.progress} %{' '}
                    {t.due && (
                      <>
                        <CalendarDays size={13} /> {t.due}
                      </>
                    )}
                  </small>
                </button>
              ))}
              {!cards.length && <p>Keine Aufgaben</p>}
            </div>
          )
        })}
      </div>
      <dialog
        ref={dialog}
        className="taskDialog"
        onClose={() => {
          choose('')
          warn('')
        }}
      >
        <div className="bar">
          <h2>{current ? 'Aufgabe bearbeiten' : 'Aufgabe anlegen'}</h2>
          <div className="spacer" />
          <button title="Aufgabe schließen" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <label>
            Titel
            <input
              required
              maxLength={120}
              value={form.title}
              onChange={(e) => change({ ...form, title: e.target.value, accepted: false })}
            />
          </label>
          <div className="pair">
            <label>
              Status
              <select
                value={form.state}
                onChange={(e) =>
                  change({ ...form, state: e.target.value as Form['state'], accepted: false })
                }
              >
                {stages.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Priorität
              <select
                value={form.priority}
                onChange={(e) => change({ ...form, priority: e.target.value as Form['priority'] })}
              >
                {Object.keys(rank).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Verantwortlich
              <select
                value={form.owner}
                onChange={(e) => change({ ...form, owner: e.target.value })}
              >
                <option value="">Automatisch</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fällig am
              <input
                type="date"
                value={form.due}
                onChange={(e) => change({ ...form, due: e.target.value })}
              />
            </label>
            <label>
              Diskussion
              <select value={form.room} onChange={(e) => change({ ...form, room: e.target.value })}>
                <option value="">Kein Chat</option>
                {data.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fortschritt · {form.progress} %
              <input
                type="range"
                min="0"
                max="99"
                value={form.progress}
                onChange={(e) => change({ ...form, progress: Number(e.target.value) })}
              />
            </label>
          </div>
          {input('description', 'Beschreibung', 8000, 3)}
          <div className="pair">
            {input('subtasks', 'Unteraufgaben · eine pro Zeile', 3000)}
            {input('criteria', 'Akzeptanzkriterien', 3000)}
          </div>
          {input('artifacts', 'Artefakte · Verweise', 4000)}
          {input('result', 'Ergebnis', 48000, 3)}
          {form.state === 'Abgeschlossen' && (
            <label className="accept">
              <input
                type="checkbox"
                checked={form.accepted}
                onChange={(e) => change({ ...form, accepted: e.target.checked })}
              />
              Alle Kriterien geprüft und erfüllt
            </label>
          )}
          <button className="primary" disabled={!form.title.trim()}>
            Aufgabe speichern
          </button>
        </form>
        {error && (
          <p className="hint" role="alert">
            {error}
          </p>
        )}
        {current && (
          <details>
            <summary>Verlauf · {current.events.length}</summary>
            {current.events
              .slice()
              .reverse()
              .map((e, i) => (
                <p key={i}>
                  <small>{new Date(e.time).toLocaleString('de-DE')}</small> {e.text}
                </p>
              ))}
          </details>
        )}
      </dialog>
    </div>
  )
}
