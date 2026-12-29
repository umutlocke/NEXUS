import type { Snapshot } from '../shared/api'
import { labels, local } from '../shared/models'
import type { Form } from '../shared/tasks'
import { capabilities } from '../shared/capabilities'
import { levelNames } from './connections'
export function Routing({
  data,
  form,
  change,
}: {
  data: Snapshot
  form: Form
  change: (f: Form) => void
}) {
  const config = form.routing
  const agents = data.team.agents.filter((a) => a.state === 'active' && a.position)
  return (
    <div className="routeOptions">
      <label className="accept">
        <input
          type="checkbox"
          checked={!!config}
          onChange={(e) =>
            change({
              ...form,
              routing: e.target.checked ? { pool: [], localOnly: true } : undefined,
            })
          }
        />
        Automatische Modellwahl
      </label>
      {config && (
        <>
          <p>
            Wähle die erlaubten Profile und ordne sie nach Leistung ein. Feste Verantwortliche und
            Prüfprofile gelten zusätzlich. Die lokale Grenze gilt auch für sie.
          </p>
          <label className="accept">
            <input
              type="checkbox"
              checked={config.localOnly}
              onChange={(e) =>
                change({ ...form, routing: { ...config, localOnly: e.target.checked } })
              }
            />
            Nur lokal
          </label>
          <label>
            Abstimmung vor Erhöhung
            <select
              aria-label="Abstimmung vor Erhöhung"
              value={config.vote ?? ''}
              onChange={(e) =>
                change({
                  ...form,
                  routing: {
                    ...config,
                    vote:
                      e.target.value === 'switch'
                        ? 'switch'
                        : e.target.value === 'level'
                          ? 'level'
                          : undefined,
                  },
                })
              }
            >
              <option value="">Ohne Abstimmung · gleiches Profil</option>
              <option value="level">Prüfprofil fragen · nur Denkstufe</option>
              <option value="switch">Prüfprofil fragen · Modellwechsel erlauben</option>
            </select>
          </label>
          {config.vote && (
            <small>
              {!form.reviewer ? 'Bitte oben ein Prüfprofil wählen. ' : ''}
              Das Prüfprofil erhält den Kurzgrund. Bei Ablehnung hält der Plan an.{' '}
              {config.vote === 'switch' &&
                'Ein stärker eingestuftes Ersatzmodell erhält bei Zustimmung den Schritt samt Beschreibung, Kriterien und Skills. Feste Zuständigkeit oder ein Verbot von „Aufgaben delegieren“ beim Arbeitsprofil verhindert den Wechsel.'}
            </small>
          )}
          {agents.map((a) => {
            const entry = config.pool.find((x) => x.id === a.id)
            const others = config.pool.filter((x) => x.id !== a.id)
            const status = data.providers[a.provider]
            const { levels, available, usd } = capabilities(a.provider, status, a.model)
            const excluded =
              (config.localOnly && !local(a.provider)) || !available || (!!form.usd && !usd)
            return (
              <div className="routeEntry" key={a.id}>
                <label className="accept">
                  <input
                    type="checkbox"
                    checked={!!entry}
                    disabled={!entry && (excluded || config.pool.length >= 32)}
                    onChange={() =>
                      change({
                        ...form,
                        routing: {
                          ...config,
                          pool: entry
                            ? others
                            : [...others, { id: a.id, tier: 'medium', effort: false }],
                        },
                      })
                    }
                  />
                  {a.name} · {labels[a.provider]} · {a.model || 'Standard'} ·{' '}
                  {!status.ready
                    ? status.label
                    : !available
                      ? 'Modell fehlt'
                      : form.usd && !usd
                        ? 'Keine USD-Meldung'
                        : excluded
                          ? 'ausgeschlossen'
                          : status.label}
                </label>
                {entry && (
                  <div className="bar">
                    <select
                      disabled={excluded}
                      aria-label={'Leistung von ' + a.name}
                      value={entry.tier}
                      onChange={(e) =>
                        change({
                          ...form,
                          routing: {
                            ...config,
                            pool: [
                              ...others,
                              { ...entry, tier: e.target.value as typeof entry.tier },
                            ],
                          },
                        })
                      }
                    >
                      <option value="low">Sparsam</option>
                      <option value="medium">Ausgewogen</option>
                      <option value="high">Leistungsstark</option>
                    </select>
                    <label className="accept">
                      <input
                        type="checkbox"
                        checked={entry.effort}
                        disabled={excluded || !levels.length}
                        onChange={() =>
                          change({
                            ...form,
                            routing: {
                              ...config,
                              pool: [...others, { ...entry, effort: !entry.effort }],
                            },
                          })
                        }
                      />
                      Denkstufe anpassen · {levelNames(levels)}
                    </label>
                  </div>
                )}
              </div>
            )
          })}
          <p>
            {config.vote
              ? 'Abstimmung und neuer Versuch kosten zusammen bis zu zwei zusätzliche Aufrufe je Arbeitsschritt.'
              : 'Eine höhere Stufe kann je Schritt einen weiteren Aufruf auslösen.'}
            CLI-Modellunterstützung vorab prüfen. Ohne Profile funktioniert eine einzelne Rechnung
            im Titel wie „17 × 24“ mit leeren Feldern für Beschreibung und Unteraufgaben.
          </p>
        </>
      )}
    </div>
  )
}
