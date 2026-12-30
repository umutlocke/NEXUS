import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  FileText,
  Folder,
  GitBranch,
  Lock,
  LockOpen,
  MessageSquare,
  RefreshCw,
  Square,
} from 'lucide-react'
import type { Agent, Snapshot } from '../shared/api'
import type { Card } from '../shared/dashboard'
import { labels } from '../shared/models'
import type { Entry as FileEntry, GitStatus, Project } from '../shared/project'
import type { Decision, Task } from '../shared/tasks'
import { Chats } from './chats'
import { QueuePanel } from './queue'
import {
  chats,
  condition,
  direct,
  folder,
  reason,
  running,
  usable,
  type Entry,
  type Goal,
} from './desk-data'

const api = window.nexus
const moment = (ms: number) =>
  new Date(ms).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
type Go = (goal: Goal) => void

/** The same decision as in the task dialog, with the same checks in the main process. */
function Choice({ card, busy, go }: { card: Card; busy: boolean; go: Go }) {
  const [task, set] = useState<Task>()
  const [note, write] = useState('')
  const [confirmed, confirm] = useState(false)
  const [error, warn] = useState('')
  const [sending, lock] = useState(false)
  useEffect(() => {
    let alive = true
    // A changed result must be read and confirmed again.
    confirm(false)
    api
      .readTask(card.id)
      .then((t) => alive && set(t))
      .catch((e) => alive && warn(reason(e)))
    return () => {
      alive = false
    }
  }, [card.id, card.updated])
  if (!task) return <p role={error ? 'alert' : undefined}>{error || 'Wird geladen …'}</p>
  const open = !!(task.readyForApproval || task.question)
  async function decide(choice: Decision['choice']) {
    if (!task) return
    lock(true)
    warn('')
    try {
      await api.decide({ id: task.id, version: task.version, choice, note, confirmed })
    } catch (e) {
      warn(reason(e))
    } finally {
      lock(false)
    }
  }
  return (
    <div className="deskChoice">
      <p className="deskText">
        {task.question || task.result || task.events.at(-1)?.text || 'Kein Ergebnis hinterlegt.'}
      </p>
      {task.readyForApproval && (
        <p className="deskText">
          <b>Kriterien</b> {task.criteria || 'Keine hinterlegt. Ohne Kriterien keine Freigabe.'}
        </p>
      )}
      {open && (
        <>
          <label>
            Entscheidungsgrund
            <input maxLength={1000} value={note} onChange={(e) => write(e.target.value)} />
          </label>
          {task.readyForApproval && (
            <label className="deskCheck">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              Ergebnis und Kriterien geprüft
            </label>
          )}
          <div className="deskButtons">
            {(['Freigeben', 'Überarbeiten', 'Ablehnen'] as const)
              .filter((c) => c !== 'Freigeben' || task.readyForApproval)
              .map((c) => (
                <button
                  key={c}
                  className={c === 'Freigeben' ? 'primary' : ''}
                  disabled={
                    sending ||
                    busy ||
                    !note.trim() ||
                    (c === 'Freigeben' && (!confirmed || !task.criteria.trim()))
                  }
                  onClick={() => void decide(c)}
                >
                  {c}
                </button>
              ))}
          </div>
          <small>
            {busy
              ? 'Entscheiden ist möglich, sobald der laufende Auftrag beendet ist.'
              : 'Überarbeiten setzt die Aufgabe auf Geplant, Ablehnen bricht sie ab.'}
          </small>
        </>
      )}
      <button onClick={() => go({ tab: 'board', item: task.id })}>
        Aufgabe öffnen <ArrowUpRight />
      </button>
      {error && (
        <p role="alert" className="failed">
          {error}
        </p>
      )}
    </div>
  )
}

export function Decisions({ cards, busy, go }: { cards: Card[]; busy: boolean; go: Go }) {
  const [id, expand] = useState('')
  // Without a choice the first entry is open, so one glance is enough.
  const shown = cards.some((c) => c.id === id) || id === 'none' ? id : cards[0]?.id
  return (
    <div className="deskScroll">
      {!cards.length && (
        <p className="deskEmpty">Nichts offen. Freigaben und Rückfragen erscheinen hier.</p>
      )}
      {cards.map((c) => (
        <div key={c.id} className="deskDecision">
          <button
            aria-expanded={shown === c.id}
            onClick={() => expand(shown === c.id ? 'none' : c.id)}
          >
            <small className="stopped">{c.action ?? 'Wartet auf dich'}</small>
            <b>{c.title}</b>
            <small>{moment(c.updated)}</small>
          </button>
          {shown === c.id && <Choice card={c} busy={busy} go={go} />}
        </div>
      ))}
      <p className="deskNote">
        Fragt NEXUS vor einem Aufruf nach einer Berechtigung, erscheint dafür weiterhin ein eigenes
        Fenster.
      </p>
    </div>
  )
}

export function Entries({
  list,
  empty,
  since,
  go,
}: {
  list: Entry[]
  empty: string
  since?: number
  go: Go
}) {
  const [count, more] = useState(40)
  return (
    <div className="deskScroll">
      {!list.length && <p className="deskEmpty">{empty}</p>}
      <ul className="deskEntries">
        {list.slice(0, count).map((e) => {
          const content = (
            <>
              <time>{moment(e.time)}</time>
              <small>{e.kind}</small>
              <b>{e.title}</b>
              <span className={e.bad ? 'failed' : ''}>{e.text}</span>
            </>
          )
          const fresh = since !== undefined && e.time > since ? 'fresh' : ''
          return (
            <li key={e.key}>
              {e.goal ? (
                <button className={fresh} onClick={() => go(e.goal!)}>
                  {content}
                </button>
              ) : (
                <div className={fresh}>{content}</div>
              )}
            </li>
          )
        })}
      </ul>
      {list.length > count && (
        <button onClick={() => more(count + 40)}>Weitere anzeigen ({list.length - count})</button>
      )}
    </div>
  )
}

export function Processes({
  data,
  cards,
  fail,
  go,
}: {
  data: Snapshot
  cards: Card[]
  fail: (e: unknown) => void
  go: Go
}) {
  const { active, activeTask, emergency } = data
  const task = cards.find((c) => c.id === activeTask)
  // File proposals run beside the queue. Everything else is stopped one by one in its list.
  const working = running(data)
  return (
    <div className="deskScroll">
      <QueuePanel queue={data.queue} active={!!active} />
      <ul className="deskRows">
        <li>
          <b>{active ? labels[active] : 'Kein laufender Auftrag'}</b>
          <span>
            {task
              ? 'Aufgabe · ' + task.title + ' · ' + task.progress + ' %'
              : working.length
                ? working.map((j) => j.kind + (j.title ? ' · ' + j.title : '')).join(', ')
                : active
                  ? 'Dateivorschlag'
                  : 'NEXUS wartet auf den nächsten Auftrag.'}
          </span>
          {task && (
            <>
              <button onClick={() => go({ tab: 'board', item: task.id })}>Öffnen</button>
              <button onClick={() => void api.pauseTask(task.id).catch(fail)}>Pausieren</button>
            </>
          )}
          {active && !working.length && (
            <button className="stop" onClick={() => void api.stop().catch(fail)}>
              <Square /> Auftrag stoppen
            </button>
          )}
        </li>
        <li>
          <b>Von NEXUS gestartete Prozesse</b>
          <span>{emergency.running} aktiv</span>
        </li>
        <li>
          <b>Eigene Terminals</b>
          <span>{emergency.terminals} offen · laufen auch nach einem Notstopp weiter</span>
        </li>
        <li>
          <b>Frühere Sitzungen</b>
          <span className={emergency.left.length ? 'stopped' : ''}>
            {!emergency.checked
              ? 'Nicht prüfbar'
              : emergency.left.length
                ? emergency.left.map((p) => p.name + ' · PID ' + p.pid).join(', ')
                : 'Keine übrig gebliebenen Prozesse'}
          </span>
          <button onClick={() => void api.inspectProcesses().catch(fail)}>Erneut prüfen</button>
        </li>
      </ul>
    </div>
  )
}

export function AgentPane({
  agent,
  data,
  hidden,
  manage,
  compose,
}: {
  agent?: Agent
  data: Snapshot
  hidden: boolean
  manage: () => void
  compose: () => void
}) {
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  if (!agent) return <Gone text="Dieses Profil gibt es nicht mehr." />
  const room = direct(data.rooms, agent)
  const state = condition(data, agent)
  const role = data.team.positions.find((p) => p.id === agent.position)?.name
  async function begin() {
    lock(true)
    warn('')
    try {
      await api.createRoom({ title: agent!.name, members: [agent!.id] })
    } catch (e) {
      warn(reason(e))
    } finally {
      lock(false)
    }
  }
  return (
    <div className="deskAgent">
      <div className="deskPerson">
        <b>{role ?? 'Ohne Position'}</b>
        <span>
          {labels[agent.provider]} · {agent.model || 'Standardmodell'}
        </span>
        <span className={'deskState ' + state.tone}>{state.text}</span>
      </div>
      {room ? (
        <Chats key={room.id} initial={room.id} data={data} hidden={hidden} manage={manage} />
      ) : (
        <div className="deskEmpty">
          {!chats(agent) ? (
            <>
              <p>
                {labels[agent.provider]} beantwortet nur Direktaufträge. Wähle {agent.name} dort als
                Profil aus.
              </p>
              <button onClick={compose}>Neuer Auftrag</button>
            </>
          ) : usable(agent) ? (
            <>
              <p>Noch kein Gespräch mit {agent.name}.</p>
              <button className="primary" disabled={busy} onClick={() => void begin()}>
                <MessageSquare /> Chat beginnen
              </button>
              <p>Das Anlegen sendet noch nichts.</p>
            </>
          ) : (
            <>
              <p>Zum Chatten braucht das Profil eine Position und muss aktiv sein.</p>
              <button onClick={manage}>Agenten verwalten</button>
            </>
          )}
          {error && (
            <p role="alert" className="failed">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
export const Gone = ({ text }: { text: string }) => (
  <p className="deskEmpty">{text} Der Tab lässt sich schließen.</p>
)

const kinds = {
  changed: 'Geändert',
  renamed: 'Umbenannt',
  unmerged: 'Konflikt',
  untracked: 'Neu',
}
/** Read only. Editing, approvals and Git writes stay in the project window. */
export function ProjectPane({
  initial,
  project,
  hidden,
  manage,
}: {
  /** File from the search. It opens with its folder. */
  initial?: string
  project?: Project
  hidden: boolean
  manage: () => void
}) {
  const [git, status] = useState<GitStatus | string>()
  const [path, walk] = useState(initial?.split('/').slice(0, -1).join('/') ?? '')
  const [rows, show] = useState<FileEntry[]>([])
  const [file, read] = useState<{ path: string; text: string }>()
  const [error, warn] = useState('')
  const [tick, refresh] = useState(0)
  const id = project?.id
  useEffect(() => {
    if (!id || hidden) return
    let alive = true
    warn('')
    api
      .entries({ id, path })
      .then((list) => alive && show(list))
      .catch((e) => alive && warn(reason(e)))
    api
      .gitStatus(id)
      .then((s) => alive && status(s))
      .catch((e) => alive && status(reason(e)))
    return () => {
      alive = false
    }
  }, [id, path, tick, hidden])
  useEffect(() => {
    if (id && initial) load(id, initial)
  }, [id, initial])
  const load = (project: string, target: string) => {
    api
      .source({ id: project, path: target })
      .then((s) => read({ path: target, text: s.text }))
      .catch((e) => warn(reason(e)))
  }
  if (!project) return <Gone text="Dieses Projekt ist nicht mehr in der Liste." />
  const child = (name: string) => [path, name].filter(Boolean).join('/')
  const pick = (entry: FileEntry) => {
    warn('')
    if (entry.folder) {
      walk(child(entry.name))
      return
    }
    load(project.id, child(entry.name))
  }
  return (
    <div className="deskProject">
      <div className="deskPerson">
        <b title={project.root}>{folder(project.root)}</b>
        <span>
          {project.writable ? <LockOpen /> : <Lock />}
          {project.writable ? 'Bearbeiten erlaubt' : 'Schreibgeschützt'}
        </span>
        <button title="Projekt neu lesen" onClick={() => refresh(tick + 1)}>
          <RefreshCw />
        </button>
        <button onClick={manage}>
          Bearbeiten und Git <ArrowUpRight />
        </button>
      </div>
      {error && (
        <p role="alert" className="failed">
          {error}
        </p>
      )}
      <div className="deskProjectBody">
        <div className="deskFiles" role="group" aria-label="Dateien">
          <div className="deskPath">
            <button disabled={!path} onClick={() => walk(path.split('/').slice(0, -1).join('/'))}>
              Übergeordnet
            </button>
            <small>{path || 'Hauptordner'}</small>
          </div>
          {rows.map((r) => (
            <button
              key={r.name}
              className={file?.path === child(r.name) ? 'selected' : ''}
              onClick={() => pick(r)}
            >
              {r.folder ? <Folder /> : <FileText />}
              {r.name}
            </button>
          ))}
          {!rows.length && !error && <p className="deskEmpty">Leerer Ordner</p>}
        </div>
        <div className="deskScroll">
          {file ? (
            <>
              <div className="deskPath">
                <small>{file.path}</small>
                <button onClick={() => read(undefined)}>Datei schließen</button>
              </div>
              <pre className="deskSource" tabIndex={0} aria-label={'Inhalt von ' + file.path}>
                {file.text}
              </pre>
            </>
          ) : typeof git === 'object' ? (
            <>
              <p className="deskBranch">
                <GitBranch /> {git.branch ?? 'Losgelöster Stand'}
                <small>
                  {git.upstream
                    ? git.ahead + ' voraus · ' + git.behind + ' zurück'
                    : 'Keine Gegenstelle'}
                </small>
              </p>
              <p>
                {git.changes.length
                  ? git.changes.length === 1
                    ? '1 geänderte Datei'
                    : git.changes.length + ' geänderte Dateien'
                  : 'Keine Änderungen'}
              </p>
              <ul className="deskRows">
                {git.changes.slice(0, 100).map((c) => (
                  <li key={c.path}>
                    <small>{kinds[c.kind]}</small>
                    <span>{c.path}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="deskEmpty">{git ?? 'Projekt wird gelesen …'}</p>
          )}
        </div>
      </div>
    </div>
  )
}
