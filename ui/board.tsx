import { useEffect, useRef, useState } from 'react'
import { Plus, X, CalendarDays, Search } from 'lucide-react'
import { taskForm, fields, stages, type Form, type Task, type TaskCard } from '../shared/tasks'
import type { Snapshot } from '../shared/api'
import './board.css'
import { Routing } from './routing'
import { SkillChoice } from './skills'
import { SkillSelectionPreview } from './skill-selection'
import { plan, type Steps } from '../shared/plan'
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
export function Board({
  data,
  hidden,
  initial,
}: {
  data: Snapshot
  hidden: boolean
  initial?: string
}) {
  const [table, showTable] = useState(false)
  const [compact, density] = useState(false)
  const [tasks, set] = useState<TaskCard[]>([])
  const [id, choose] = useState(initial ?? '')
  const [query, filter] = useState('')
  const [error, warn] = useState('')
  const [form, change] = useState<Form>(() => taskForm.parse({ title: 'Neu' }))
  const [version, revision] = useState<number>()
  const dialog = useRef<HTMLDialogElement>(null)
  const [current, setCurrent] = useState<Task>()
  const latest = tasks.find((t) => t.id === id)?.version
  const job = data.queue.jobs.find((j) => j.kind === 'Aufgabe' && j.item === id)
  const running = job?.state === 'läuft'
  const dirty = current && JSON.stringify(fields(current)) !== JSON.stringify(form)
  const [note, setNote] = useState('')
  const [confirmed, confirmResult] = useState(false)
  const [following, follow] = useState(false)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (current && current.version !== version && (following || running)) {
      change(fields(current))
      revision(current.version)
    }
  }, [current, version, following, running])
  let steps: Steps = [],
    reason = ''
  try {
    steps = plan(form, data.team, (p) => data.providers[p].ready, data)
  } catch (e) {
    reason = (e as Error).message
  }
  if (!form.criteria.trim()) reason = 'Vor dem Start Akzeptanzkriterien festlegen.'
  const agents = data.team.agents.filter((a) => a.position && a.state === 'active')
  const fail = (e: unknown) => warn(String(e).split('Error: ').pop() || 'Fehler')
  useEffect(() => {
    let seq = 0
    function load() {
      const key = ++seq
      void api
        .taskCards()
        .then((list) => {
          if (key !== seq) return
          set(list)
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
  useEffect(() => {
    if (!id || (current?.id === id && current.version === latest)) return
    let alive = true
    void api
      .readTask(id)
      .then((task) => {
        if (!alive) return
        setCurrent(task)
        if (!current && !dialog.current?.open) open(task)
      })
      .catch((e) => {
        if (!alive) return
        if (!current) choose('')
        fail(e)
      })
    return () => {
      alive = false
    }
  }, [id, latest])
  function open(t?: Task) {
    setEditing(true)
    warn('')
    setNote('')
    confirmResult(false)
    follow(false)
    choose(t?.id ?? '')
    revision(t?.version)
    change(t ? fields(t) : { ...taskForm.parse({ title: 'Neu' }), title: '', suggest: true })
  }
  useEffect(() => {
    if (editing && !dialog.current?.open) dialog.current?.showModal()
  }, [editing])
  async function save() {
    try {
      await api.saveTask({ id: id || undefined, version, form })
      closeEditor()
    } catch (e) {
      fail(e)
    }
  }
  function closeEditor() {
    dialog.current?.close()
    choose('')
    setEditing(false)
    setCurrent(undefined)
    change(taskForm.parse({ title: 'Neu' }))
    warn('')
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
  const term = query.toLowerCase()
  const filtered = tasks
    .filter((t) => !term || (t.title + ' ' + t.description).toLowerCase().includes(term))
    .sort(
      (a, b) => rank[a.priority] - rank[b.priority] || (a.due || 'z').localeCompare(b.due || 'z'),
    )
  return (
    <div className="board" hidden={hidden}>
      <div className="bar">
        <h2>Aufgaben</h2>
        <small>{filtered.length} Karten</small>
        <div className="tabs">
          <button aria-pressed={!table} onClick={() => showTable(false)}>
            Board
          </button>
          <button aria-pressed={table} onClick={() => showTable(true)}>
            Liste
          </button>
        </div>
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
      {table ? (
        <div className="taskList">
          <div className="bar">
            <button aria-pressed={compact} onClick={() => density(!compact)}>
              Kompakt
            </button>
            <small>Nach Priorität und Fälligkeit</small>
          </div>
          <table className={compact ? 'compact' : ''}>
            <thead>
              <tr>
                <th>Aufgabe</th>
                <th>Status</th>
                <th>Profil</th>
                <th>Priorität</th>
                <th>Fällig</th>
                <th>Stand</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={t.id}>
                  <td>
                    <button onClick={() => choose(t.id)}>{t.title}</button>
                  </td>
                  <td
                    className={
                      t.state === 'Abgeschlossen'
                        ? 'ok'
                        : t.state === 'Blockiert'
                          ? 'failed'
                          : t.state === 'Wartet auf Benutzer'
                            ? 'stopped'
                            : ''
                    }
                  >
                    {t.state}
                  </td>
                  <td>
                    {t.owner
                      ? (data.team.agents.find((a) => a.id === t.owner)?.name ?? 'Profil fehlt')
                      : 'Automatisch'}
                  </td>
                  <td>{t.priority}</td>
                  <td>{t.due || '–'}</td>
                  <td>{t.progress} %</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <p>Keine passenden Aufgaben.</p>}
        </div>
      ) : (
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
                  <button className="taskCard" key={t.id} onClick={() => choose(t.id)}>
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
      )}
      <dialog ref={dialog} className="taskDialog" onCancel={closeEditor}>
        <div className="bar">
          <h2>{current ? 'Aufgabe bearbeiten' : 'Aufgabe anlegen'}</h2>
          <div className="spacer" />
          <button title="Aufgabe schließen" onClick={closeEditor}>
            <X />
          </button>
        </div>
        {current && (
          <div className="execution">
            <b>{current.events.at(-1)?.text}</b>
            {current.meter && (
              <small>
                Letzter Lauf · {current.meter.calls} Aufrufe ·{' '}
                {(current.meter.ms / 1000).toFixed(1)} s · {current.meter.tokens ?? 'unbekannt'}{' '}
                Token · {current.meter.usd?.toFixed(4) ?? 'unbekannt'} USD
              </small>
            )}
            {current.outputs?.map((o, i) => (
              <details key={i}>
                <summary>
                  Teilergebnis {i + 1} · {o.name}
                </summary>
                <p>{o.text}</p>
              </details>
            ))}
            {current.state === 'Wartet auf Benutzer' &&
              (current.readyForApproval || current.question) && (
                <>
                  <strong>{current.question ? 'Klärung erforderlich' : 'Ergebnis prüfen'}</strong>
                  <p>{current.question || current.result}</p>
                  <p>Kriterien · {current.criteria}</p>
                  <label>
                    Entscheidungsgrund
                    <input
                      maxLength={1000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </label>
                  {current.readyForApproval && (
                    <label className="accept">
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => confirmResult(e.target.checked)}
                      />
                      Ergebnis und Kriterien geprüft
                    </label>
                  )}
                  <div className="bar">
                    {(['Freigeben', 'Überarbeiten', 'Ablehnen'] as const).map((choice) => (
                      <button
                        key={choice}
                        disabled={
                          !!dirty ||
                          !!data.active ||
                          !note.trim() ||
                          (choice === 'Freigeben' &&
                            (!confirmed || !current.criteria.trim() || !current.readyForApproval))
                        }
                        onClick={() =>
                          void api
                            .decide({ id, version: current.version, choice, note, confirmed })
                            .then(closeEditor)
                            .catch(fail)
                        }
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                  <small>
                    Überarbeiten setzt die Karte auf Geplant. Hinweise für den nächsten Lauf in die
                    Beschreibung übernehmen.
                  </small>
                </>
              )}
            {running ? (
              <div className="bar">
                <button onClick={() => void api.pauseTask(id).catch(fail)}>Pausieren</button>
                <button
                  onClick={() => void api.queueAction({ type: 'cancel', id: job.id }).catch(fail)}
                >
                  Aufgabe stoppen
                </button>
              </div>
            ) : job?.state === 'wartet' ? (
              <div className="bar">
                <span role="status">In der Warteschlange · {job.reason}</span>
                <button
                  onClick={() => void api.queueAction({ type: 'cancel', id: job.id }).catch(fail)}
                >
                  Aus Warteschlange entfernen
                </button>
              </div>
            ) : (
              !['Abgeschlossen', 'Abgebrochen'].includes(current.state) && (
                <>
                  <p>
                    {reason ||
                      (!steps.length
                        ? 'Grundrechenarten · lokal · 0 Modellaufrufe'
                        : steps
                            .map(
                              (s, i) =>
                                i +
                                1 +
                                '. ' +
                                s.agent.name +
                                ' · ' +
                                s.agent.provider +
                                ' · ' +
                                (s.agent.model || 'Standard') +
                                (s.route
                                  ? ' · ' +
                                    s.route.reason +
                                    ' · Stufe ' +
                                    (s.route.level ?? 'Standard') +
                                    (s.alternative
                                      ? ' → nach Zustimmung an ' +
                                        s.alternative.agent.name +
                                        ' · ' +
                                        s.alternative.agent.provider +
                                        ' ' +
                                        (s.alternative.agent.model || 'Standard') +
                                        ' · Stufe ' +
                                        (s.alternative.level ?? 'Standard')
                                      : s.route.higher !== undefined &&
                                          !(form.routing?.vote && s.review)
                                        ? ' → optional ' + s.route.higher
                                        : '')
                                  : '') +
                                ' · ' +
                                s.line +
                                (s.skills?.map((x) => ' · ' + x.id + ' v' + x.version).join('') ??
                                  ''),
                            )
                            .join('\n'))}
                  </p>
                  <small>
                    {dirty
                      ? 'Änderungen zuerst speichern.'
                      : !reason && !steps.length
                        ? 'Die Berechnung bleibt auf diesem Rechner.'
                        : 'Übertragen werden Titel, Beschreibung, Kriterien und der jeweilige Schritt. Das Prüfprofil erhält zusätzlich alle Beiträge. Online-Aufrufe können Kontingent verbrauchen.'}
                  </small>
                  {!reason && (
                    <SkillSelectionPreview form={form} steps={steps} data={data} />
                  )}
                  {form.routing?.vote && !reason && (
                    <small>
                      {steps.length} reguläre Aufrufe inklusive Review · bis zu{' '}
                      {2 *
                        steps.filter(
                          (s) => !s.review && (s.alternative || s.route?.higher !== undefined),
                        ).length}{' '}
                      weitere für Abstimmung und Wechsel · Limit {form.calls}.
                      {current.pendingVote && ' Prüfentscheidung ausstehend.'}
                    </small>
                  )}
                  {current.checkpoint && (
                    <>
                      <small>
                        Checkpoint · {current.outputs?.length ?? 0} Schritte gespeichert. Der offene
                        Schritt wird erneut angefragt und kann Kontingent verbrauchen. Geänderte
                        Inhalte verwerfen den Checkpoint.
                      </small>
                      <button
                        className="primary"
                        disabled={!!dirty || !!reason}
                        onClick={() => {
                          warn('')
                          follow(true)
                          void api
                            .runTask({
                              type: 'resume',
                              id,
                              version: current.version,
                              plan: JSON.stringify(steps),
                            })
                            .catch(fail)
                        }}
                      >
                        Fortsetzen
                      </button>
                    </>
                  )}
                  {data.active && <small>Startet nach den laufenden Aufträgen.</small>}
                  <button
                    disabled={!!dirty || !!reason}
                    onClick={() => {
                      if (
                        (current.result || current.question || current.checkpoint) &&
                        !window.confirm('Bisherige Ergebnisse durch neuen Lauf ersetzen?')
                      )
                        return
                      warn('')
                      setNote('')
                      confirmResult(false)
                      follow(true)
                      void api
                        .runTask({
                          type: 'start',
                          id,
                          version: current.version,
                          plan: JSON.stringify(steps),
                        })
                        .catch(fail)
                    }}
                  >
                    {current.checkpoint ? 'Von vorn starten' : 'Plan starten'}
                  </button>
                </>
              )
            )}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <fieldset disabled={!!data.activeTask}>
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
                  {stages
                    .filter(
                      (s) =>
                        !current?.meter ||
                        current.state === 'Abgeschlossen' ||
                        s !== 'Abgeschlossen',
                    )
                    .map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
              </label>
              <label>
                Priorität
                <select
                  value={form.priority}
                  onChange={(e) =>
                    change({ ...form, priority: e.target.value as Form['priority'] })
                  }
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
                Prüfprofil
                <select
                  aria-label="Prüfprofil"
                  value={form.reviewer}
                  onChange={(e) => change({ ...form, reviewer: e.target.value, accepted: false })}
                >
                  <option value="">Ohne Review</option>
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
                <select
                  value={form.room}
                  onChange={(e) => change({ ...form, room: e.target.value })}
                >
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
            {editing && tasks.some((t) => t.id !== id) && (
              <details>
                <summary>Voraussetzungen · {form.depends.length}</summary>
                {tasks
                  .filter((t) => t.id !== id)
                  .map((t) => (
                    <label key={t.id} className="accept">
                      <input
                        type="checkbox"
                        checked={form.depends.includes(t.id)}
                        onChange={(e) =>
                          change({
                            ...form,
                            depends: e.target.checked
                              ? [...form.depends, t.id]
                              : form.depends.filter((x) => x !== t.id),
                            accepted: false,
                          })
                        }
                      />
                      {t.title} · {t.state}
                    </label>
                  ))}
              </details>
            )}
            <details>
              <summary>
                Grenzen pro Lauf · {form.calls} Aufrufe · {form.seconds} s
              </summary>
              <p>
                Token und USD werden nach jeder Antwort geprüft. Ein einzelner Aufruf kann die
                Grenze überschreiten. 0 deaktiviert die jeweilige Messgrenze. USD nur mit Claude,
                keine Abrechnung.
              </p>
              <div className="pair">
                {(
                  [
                    ['calls', 'Aufrufe', 1, 20],
                    ['seconds', 'Sekunden', 1, 3600],
                    ['tokens', 'Token', 0, 10000000],
                    ['usd', 'USD', 0, 10000],
                  ] as const
                ).map(([k, label, min, max]) => (
                  <label key={k}>
                    {label}
                    <input
                      type="number"
                      min={min}
                      max={max}
                      step={k === 'usd' ? 'any' : 1}
                      value={form[k]}
                      onChange={(e) => change({ ...form, [k]: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>
            </details>
            <Routing data={data} form={form} change={change} />
            <SkillChoice data={data} form={form} change={change} steps={steps} />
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
          </fieldset>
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
