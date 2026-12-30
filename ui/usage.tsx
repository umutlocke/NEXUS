import { useEffect, useState } from 'react'
import { Ratings, Rate } from './ratings'
import { QueuePanel } from './queue'
import { labels } from '../shared/models'
import type { Overview, Rule, UsageQuery } from '../shared/usage'
import type { Project } from '../shared/project'
import type { Snapshot } from '../shared/api'
import './usage.css'

const periods = {
  0: 'Seit Erfassung',
  1: 'Letzte Stunde',
  24: 'Letzte 24 Stunden',
  168: 'Letzte 7 Tage',
  720: 'Letzte 30 Tage',
}
const options = Object.entries(periods).map(([v, name]) => (
  <option key={v} value={v}>
    {name}
  </option>
))
const format = (n: number) => n.toLocaleString('de-DE', { maximumSignificantDigits: 12 })
function totals(n: number, missing: number, calls: number) {
  if (!calls) return '–'
  if (missing === calls) return 'Unbekannt'
  return format(n) + (missing ? ' · ' + missing + ' unbekannt' : '')
}

function Limits({ rule, active, saved }: { rule: Rule; active: boolean; saved: () => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const values = new FormData(e.currentTarget)
        setSaving(true)
        setError(false)
        try {
          await window.nexus.saveUsageRule({
            scope: rule.scope,
            hours: Number(values.get('hours')) as Rule['hours'],
            calls: Number(values.get('calls')),
            tokens: Number(values.get('tokens')),
            usd: Number(values.get('usd')),
          })
          saved()
        } catch {
          setError(true)
        } finally {
          setSaving(false)
        }
      }}
    >
      <fieldset disabled={saving || active}>
        <legend>Grenzen für diesen Bereich</legend>
        {rule.scope !== 'each' && (
          <label>
            Limitzeitraum
            <select name="hours" defaultValue={rule.hours}>
              {options}
            </select>
          </label>
        )}
        <label>
          Aufruflimit
          <input
            name="calls"
            type="number"
            min="0"
            max="10000000"
            required
            defaultValue={rule.calls}
          />
        </label>
        <label>
          Tokenlimit
          <input
            name="tokens"
            type="number"
            min="0"
            max="10000000000"
            required
            defaultValue={rule.tokens}
          />
        </label>
        <label>
          USD-Limit
          <input
            name="usd"
            type="number"
            min="0"
            max="1000000"
            step="any"
            required
            defaultValue={rule.usd}
          />
        </label>
        <button className="primary" type="submit">
          Grenzen speichern
        </button>
      </fieldset>
      <p>
        0 deaktiviert die jeweilige Grenze. Alle Bereiche gelten gleichzeitig. Fehlende Messwerte
        sperren bei aktivem Limit den nächsten Start. Ein USD-Limit lässt nur Claude Code zu. Bei
        einem Token- oder USD-Limit läuft je Bereich nur ein Auftrag. Ein einzelner Aufruf kann die
        Grenze überschreiten.
      </p>
      {active && <p>Änderungen sind nach dem laufenden Auftrag möglich.</p>}
      {error && <p role="alert">Speichern fehlgeschlagen. Eingaben und Projekt prüfen.</p>}
    </form>
  )
}

export function UsagePanel(props: { data: Snapshot; tick: number }) {
  const { queue, active } = props.data
  return (
    <>
      <QueuePanel queue={queue} active={!!active} />
      <Consumption {...props} />
    </>
  )
}
function Consumption({ data, tick }: { data: Snapshot; tick: number }) {
  const [query, select] = useState<UsageQuery>({ scope: 'all', hours: 0 })
  const [view, setView] = useState<Overview>()
  const [projects, setProjects] = useState<Project[]>([])
  const [error, fail] = useState(false)
  const [revision, reload] = useState(0)
  const [notice, show] = useState(false)
  useEffect(() => {
    let valid = true
    Promise.all([window.nexus.usageOverview(query), window.nexus.projects()])
      .then(([v, p]) => {
        if (valid) {
          setView(v)
          setProjects(p)
          fail(false)
        }
      })
      .catch(() => {
        if (valid) fail(true)
      })
    return () => {
      valid = false
    }
  }, [data, tick, revision, query])
  function change(q: UsageQuery) {
    show(false)
    setView(undefined)
    select(q)
  }
  const t = view?.totals
  const each = query.scope === 'each'
  return (
    <details className="usagePanel dashPanel">
      <summary>
        Verbrauch &amp; Grenzen{' '}
        {view && (
          <small>
            {each
              ? 'Je Auftrag'
              : (query.scope === 'all'
                  ? 'Gesamt'
                  : query.scope === 'none'
                    ? 'Ohne Projekt'
                    : 'Projekt') +
                ' · ' +
                periods[query.hours] +
                ' · ' +
                format(view.totals.calls) +
                ' Aufrufe'}
            {view.blocked ? ' · ' + view.blocked : ''}
          </small>
        )}
      </summary>
      <div className="usageFilters">
        <label>
          Bereich
          <select value={query.scope} onChange={(e) => change({ scope: e.target.value, hours: 0 })}>
            <option value="all">Gesamtes Profil</option>
            <option value="each">Je Auftrag</option>
            <option value="none">Ohne Projekt</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.root}
              </option>
            ))}
          </select>
        </label>
        {!each && (
          <label>
            Anzeigezeitraum
            <select
              value={query.hours}
              onChange={(e) =>
                change({ ...query, hours: Number(e.target.value) as UsageQuery['hours'] })
              }
            >
              {options}
            </select>
          </label>
        )}
      </div>
      {error ? (
        <p role="alert">
          Verbrauch konnte nicht geladen werden.{' '}
          <button onClick={() => reload(revision + 1)}>Erneut laden</button>
        </p>
      ) : view && t ? (
        <>
          {each ? (
            <p>
              Gilt einzeln für jeden Auftrag samt Prüfung, jede Chatnachricht mit allen Empfängern,
              jeden Dateivorschlag und jede Aufgabenkarte einschließlich Wiederholungen.
            </p>
          ) : (
            <>
              <div className="usageNumbers">
                <div>
                  <small>Aufrufe</small>
                  <strong>{format(t.calls)}</strong>
                </div>
                <div>
                  <small>Gemeldete Token</small>
                  <strong>{totals(t.tokens, t.missingTokens, t.calls)}</strong>
                </div>
                <div>
                  <small>Gemeldete USD</small>
                  <strong>{totals(t.usd, t.missingUsd, t.calls)}</strong>
                </div>
              </div>
              <p>
                Seit K02 erfasste Versuche inklusive Abbrüchen. Projektzuordnung beim Start über
                Datei, Aufgabenkarte, fortgesetzten Auftrag oder beantwortete Nachricht. USD sind
                Anbieterangaben. OpenAI und Anthropic rechnen API-Aufträge separat vom jeweiligen
                Abo ab. Fehlende USD-Werte bedeuten unbekannte Kosten.
              </p>
            </>
          )}
          {view.blocked && (
            <p role="alert">
              Weitere Starts gesperrt · {view.blocked} · {periods[view.rule.hours]}
            </p>
          )}
          <Limits
            key={JSON.stringify(view.rule)}
            rule={view.rule}
            active={!!data.active}
            saved={() => {
              show(true)
              reload(revision + 1)
            }}
          />
          {notice && <p role="status">Grenzen gespeichert.</p>}
          {!each && !!t.calls && <Ratings groups={view.groups} />}
          {!each && !!t.calls && (
            <details>
              <summary>
                Letzte Aufrufe · {view.recent.length} von {format(t.calls)}
              </summary>
              <div className="usageRows">
                <table>
                  <thead>
                    <tr>
                      {[
                        'Bewertung',
                        'Start',
                        'Quelle',
                        'Anbieter · Modell',
                        'Status',
                        'Dauer',
                        'Token',
                        'USD',
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {view.recent.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.state === 'beendet' ? (
                            <Rate row={r} saved={() => reload((n) => n + 1)} />
                          ) : (
                            '–'
                          )}
                        </td>
                        <td>{new Date(r.started).toLocaleString('de-DE')}</td>
                        <td>{r.source}</td>
                        <td>
                          {labels[r.provider]} · {r.model || 'Standard'}
                        </td>
                        <td>{r.state}</td>
                        <td>{r.ms === null ? '–' : format(r.ms / 1000) + ' s'}</td>
                        <td>{r.tokens === null ? 'Unbekannt' : format(r.tokens)}</td>
                        <td>{r.usd === null ? 'Unbekannt' : format(r.usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      ) : (
        <p>Lade Verbrauch …</p>
      )}
    </details>
  )
}
