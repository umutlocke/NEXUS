import { useEffect, useState } from 'react'
import {
  Activity,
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
        Verbrauch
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

export function Dashboard({ data, visit, manage }: Props) {
  const [summary, set] = useState<Summary>()
  const [filter, pick] = useState<Group>('Alle')
  const [count, more] = useState(6)
  const [retry, refresh] = useState(0)
  const [failed, fail] = useState(false)
  useEffect(() => {
    let valid = true
    window.nexus
      .dashboard()
      .then((result) => {
        if (valid) {
          set(result)
          fail(false)
        }
      })
      .catch(() => {
        if (valid) fail(true)
      })
    return () => {
      valid = false
    }
  }, [data, retry])
  if (failed)
    return (
      <div role="alert" className="dash">
        Übersicht konnte nicht geladen werden.
        <button onClick={() => refresh(retry + 1)}>Erneut versuchen</button>
      </div>
    )
  if (!summary) return <p>Dashboard wird geladen …</p>
  const { cards, usage } = summary
  const filterCards = (target: Group) =>
    target === 'Alle' ? cards : cards.filter((c) => group(c) === target)
  const visible = filterCards(filter)
  const active = data.team.agents.filter((a) => a.state === 'active')
  const providers = data.providers
  return (
    <div className="dash" aria-label="Dashboard" role="region">
      <div className="dashTop">
        <h2>Dashboard</h2>
        <span>
          {data.active
            ? 'Aktiv · ' + (data.active === 'codex' ? 'Codex' : 'Claude Code')
            : 'Kein laufender Auftrag'}
        </span>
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
      <div className="dashGrid">
        <div className="dashStack">
          <div className="dashPanel">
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
        </div>
        <div className="dashStack">
          <div className="dashPanel">
            <h3>
              <Activity />
              Systemstatus
            </h3>
            {(['codex', 'claude'] as const).map((key) => (
              <div key={key} className="dashProvider">
                {key === 'codex' ? 'Codex' : 'Claude Code'}
                <span className={providers[key].ready ? 'dashOk' : ''}>{providers[key].label}</span>
              </div>
            ))}
            <button className="dashTeam" onClick={manage}>
              <Users />
              {active.length} aktive Profile · {active.filter((a) => a.position).length} mit
              Position
              <ArrowUpRight />
            </button>
          </div>
          <Consumption usage={usage} />
        </div>
      </div>
    </div>
  )
}
