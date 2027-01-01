import { UsagePanel } from './usage'
import { labels } from '../shared/models'
import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  MessageSquare,
  Network,
  ArrowUpRight,
  CheckCheck,
  CircleAlert,
  ClipboardList,
  Gauge,
  ListChecks,
  PlayCircle,
  Users,
} from 'lucide-react'
import type { Snapshot } from '../shared/api'
import { groups, group, type Group, type Dashboard as Summary } from '../shared/dashboard'
import './dashboard.css'

const icons = [ClipboardList, PlayCircle, ListChecks, CircleAlert, CheckCheck]
const format = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 6 })
const timestamp = (ms: number) =>
  new Date(ms).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
type Props = {
  data: Snapshot
  visit: (page: 'board' | 'chats' | 'graph', target?: string) => void
  manage: () => void
}

function Consumption({ usage: u }: { usage: Summary['usage'] }) {
  function value(n: number, missing: number) {
    if (missing === u.plans) return 'Unbekannt'
    return format(n) + (missing ? ' (teilweise)' : '')
  }
  return (
    <div className="dashPanel">
      <h3>
        <Gauge />
        Letzte Aufgabenläufe
      </h3>
      {!u.plans ? (
        <p>Noch keine Messwerte aus Aufgabenläufen.</p>
      ) : (
        <>
          <dl>
            <div>
              <dt>Aufrufe</dt>
              <dd>{format(u.calls)}</dd>
            </div>
            <div>
              <dt>Laufzeit</dt>
              <dd>{format(u.ms / 1000)} s</dd>
            </div>
            <div>
              <dt>Token</dt>
              <dd>{value(u.tokens, u.missingTokens)}</dd>
            </div>
            <div>
              <dt>Kosten in USD</dt>
              <dd>{value(u.usd, u.missingUsd)}</dd>
            </div>
          </dl>
          <p>
            Letzter gespeicherter Lauf je Karte · {u.plans} erfasst. Ohne Chats und Einzelaufträge.
          </p>
          {!!(u.missingTokens || u.missingUsd) && (
            <p>
              Fehlende Messungen · Token {u.missingTokens} · Kosten {u.missingUsd}
            </p>
          )}
        </>
      )}
    </div>
  )
}

function Preview({ links, data }: { links: Summary['activity']['links']; data: Snapshot }) {
  if (!links.length) return <p>Keine bestätigten Verbindungen in den letzten 24 Stunden.</p>
  const ids = [...new Set(links.flatMap((link) => [link.a, link.b]))]
  const points = ids.map((id, i) => {
    const angle = (2 * Math.PI * i) / ids.length - (ids.length === 3 ? Math.PI / 2 : 0)
    const name =
      id === 'user' ? 'Du' : (data.team.agents.find((a) => a.id === id)?.name ?? 'Profil')
    return { id, name, x: 180 + 118 * Math.cos(angle), y: 85 + 44 * Math.sin(angle) }
  })
  const paths = links.map(({ a, b, weight }) => {
    const from = points[ids.indexOf(a)],
      to = points[ids.indexOf(b)]
    return { from, to, weight, label: from.name + ' ↔ ' + to.name + ' · ' + format(weight) }
  })
  return (
    <svg
      className="dashMap"
      role="img"
      aria-label={'Chatverbindungen · ' + paths.map((p) => p.label).join(', ')}
      viewBox="0 0 360 172"
    >
      {paths.map(({ from, to, weight, label }) => (
        <line
          key={from.id + to.id}
          x1={from.x}
          x2={to.x}
          y1={from.y}
          y2={to.y}
          stroke="var(--accent)"
          strokeOpacity=".64"
          strokeWidth={Math.min(7, 1 + Math.sqrt(weight))}
        >
          <title>{label}</title>
        </line>
      ))}
      {points.map(({ id, name, x, y }) => {
        const color = id === 'user' ? 'var(--green)' : 'var(--accent)'
        const chars = Array.from(name)
        const offset = y < 65 ? -22 : 30
        return (
          <g key={id} transform={'translate(' + x + ' ' + y + ')'}>
            <title>{name}</title>
            <circle r="19" fill={color} fillOpacity=".12" />
            <circle r="13" fill="var(--panel)" stroke={color} strokeWidth="2" />
            <text y="4" fill={color}>
              {chars[0]?.toUpperCase()}
            </text>
            <text y={offset} fill="var(--ink)">
              {chars.length > 12 ? chars.slice(0, 11).join('') + '…' : name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function Dashboard({ data, visit, manage }: Props) {
  const [summary, set] = useState<Summary>()
  const [filter, pick] = useState<Group>('Alle')
  const [count, more] = useState(6)
  const [retry, refresh] = useState(0)
  const [failed, fail] = useState(false)
  // One message causes several changes. The pause grows with the time one reading takes.
  const due = useRef(0)
  useEffect(() => {
    const timer = window.setInterval(() => refresh((n) => n + 1), 60000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    const load = async () => {
      const start = performance.now()
      try {
        set(await window.nexus.dashboard())
        fail(false)
      } catch {
        fail(true)
      }
      const end = performance.now()
      due.current = end + 4 * (end - start)
    }
    const timer = setTimeout(load, Math.max(0, due.current - performance.now()))
    return () => clearTimeout(timer)
  }, [data, retry])
  if (failed)
    return (
      <div role="alert" className="dash">
        Übersicht konnte nicht geladen werden.
        <button onClick={() => refresh(retry + 1)}>Erneut versuchen</button>
      </div>
    )
  if (!summary) return <p>Leitstand wird geladen …</p>
  const { cards, usage, activity } = summary
  const filterCards = (target: Group) =>
    target === 'Alle' ? cards : cards.filter((c) => group(c) === target)
  const visible = filterCards(filter)
  const active = data.team.agents.filter((a) => a.state === 'active')
  const providers = data.providers
  return (
    <div className="dash" aria-label="Leitstand" role="region">
      <div className="dashTop">
        <h2>Leitstand</h2>
        <small className="dashHealth">
          {Object.values(providers).filter((p) => p.ready).length} / {Object.keys(providers).length}{' '}
          Anbieter bereit
        </small>
        <span>{data.active ? 'Aktiv · ' + labels[data.active] : 'Kein laufender Auftrag'}</span>
      </div>
      <div className="dashStats" aria-label="Aufgaben filtern" role="group">
        {groups.map((label, i) => {
          const Icon = icons[i]
          return (
            <button
              key={label}
              aria-pressed={filter === label}
              onClick={() => {
                pick(label)
                more(6)
              }}
            >
              <span>{label === 'Alle' ? 'Alle Aufgaben' : label}</span>
              <strong>{format(filterCards(label).length)}</strong>
              <Icon />
            </button>
          )
        })}
      </div>
      <UsagePanel data={data} tick={retry} />
      <div className="dashGrid">
        <div className="dashStack">
          <div className="dashPanel" role="group" aria-label="Aufgabenliste">
            <h3>
              {filter === 'Alle' ? 'Zuletzt geändert' : filter}
              <button onClick={() => visit('board')}>
                Zum Board <ArrowUpRight />
              </button>
            </h3>
            {!visible.length && (
              <p>
                {cards.length
                  ? 'Keine Aufgaben in dieser Auswahl.'
                  : 'Noch keine Aufgaben. Lege die erste Karte im Board an.'}
              </p>
            )}
            {visible.slice(0, count).map((c) => (
              <button key={c.id} className="dashTask" onClick={() => visit('board', c.id)}>
                <span className={'dashMark mark' + groups.indexOf(group(c))} />
                <span>
                  <b>{c.title}</b>
                  <small>
                    {c.action ?? c.state} · {c.progress} %{' '}
                    {c.priority === 'Hoch' ? ' · Hohe Priorität' : ''}
                  </small>
                </span>
                <time>{timestamp(c.updated)}</time>
              </button>
            ))}
            {count < visible.length && (
              <button onClick={() => more(count + 10)}>
                Weitere anzeigen ({visible.length - count})
              </button>
            )}
          </div>
          <div className="dashPanel">
            <h3>
              <MessageSquare />
              Chats · 24 Stunden
              <button onClick={() => visit('chats')}>
                Alle Chats <ArrowUpRight />
              </button>
            </h3>
            <p>
              {format(activity.messages)} {activity.messages === 1 ? 'Nachricht' : 'Nachrichten'} ·{' '}
              {format(activity.issues)}{' '}
              {activity.issues === 1 ? 'Zustellproblem' : 'Zustellprobleme'}
            </p>
            {activity.rooms.map((room) => (
              <button key={room.id} className="dashTask" onClick={() => visit('chats', room.id)}>
                <span className={'dashMark ' + (room.issues ? 'mark3' : 'mark1')} />
                <span>
                  <b>{room.title}</b>
                  <small>
                    {room.count} {room.count === 1 ? 'Nachricht' : 'Nachrichten'}
                    {room.issues ? ' · Zustellprobleme (' + room.issues + ')' : ''}
                  </small>
                </span>
                <time>{timestamp(room.latest)}</time>
              </button>
            ))}
          </div>
        </div>
        <div className="dashStack">
          <div className="dashPanel">
            <h3>
              <Activity />
              Systemstatus
            </h3>
            {(['codex', 'claude', 'ollama', 'studio'] as const).map((key) => (
              <div key={key} className="dashProvider">
                {labels[key]}
                <span className={providers[key].ready ? 'dashOk' : ''}>{providers[key].label}</span>
              </div>
            ))}
            <button className="dashTeam" onClick={manage}>
              <Users />
              {active.length} {active.length === 1 ? 'aktives Profil' : 'aktive Profile'} ·{' '}
              {active.filter((a) => a.position).length} mit Position
              <ArrowUpRight />
            </button>
          </div>
          <div className="dashPanel">
            <h3>
              <Network />
              Chatgraph
              <button onClick={() => visit('graph')}>
                Zum Graph <ArrowUpRight />
              </button>
            </h3>
            <Preview links={activity.links} data={data} />
            {!!activity.links.length && (
              <p>
                Die stärksten Verbindungen der letzten 24 Stunden (maximal drei). Dickere Linien
                zeigen mehr bestätigte Kontakte.
              </p>
            )}
          </div>
          <Consumption usage={usage} />
        </div>
      </div>
    </div>
  )
}
