import type { Snapshot } from '../shared/api'
import { labels, local, paidApi } from '../shared/models'
import type { Form } from '../shared/tasks'
import { capabilities } from '../shared/capabilities'
import type { Steps } from '../shared/plan'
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
            Prüfprofile gelten zusätzlich. Die lokale Grenze gilt auch für sie. Bei gleicher
            Leistung und fachlicher Passung bevorzugt NEXUS lokale Profile. Danach zählt, ob ein
            Dienst den USD-Verbrauch meldet. Preise stehen vorab nicht fest.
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
          <label>
            Ausfallprofil
            <select
              aria-label="Ausfallprofil"
              value={config.fallback ?? ''}
              onChange={(e) =>
                change({ ...form, routing: { ...config, fallback: e.target.value || undefined } })
              }
            >
              <option value="">Kein Ersatz</option>
              {config.fallback &&
                !agents.some(
                  (a) => a.id === config.fallback && config.pool.some((x) => x.id === a.id),
                ) && (
                  <option value={config.fallback} disabled>
                    Profil nicht mehr verfügbar
                  </option>
                )}
              {agents
                .filter((a) => config.pool.some((x) => x.id === a.id))
                .map((a) => (
                  <option
                    key={a.id}
                    value={a.id}
                    disabled={
                      a.id === form.owner ||
                      a.id === form.reviewer ||
                      paidApi(a.provider) ||
                      (config.localOnly && !local(a.provider)) ||
                      !capabilities(a.provider, data.providers[a.provider], a.model).available ||
                      (!!form.usd &&
                        !capabilities(a.provider, data.providers[a.provider], a.model).usd)
                    }
                  >
                    {a.name} · {labels[a.provider]} · {a.model || 'Standard'}
                  </option>
                ))}
            </select>
          </label>
          <small>
            Wähle unten mindestens ein zusätzliches Profil. Die Reserve ist nur für Ausfälle
            vorgesehen. Nach einem begonnenen Aufruf fragt NEXUS vor einem weiteren Versuch erneut.
            Beide Versuche können Kontingent verbrauchen.
          </small>
          {agents.map((a) => {
            const entry = config.pool.find((x) => x.id === a.id)
            const others = config.pool.filter((x) => x.id !== a.id)
            const status = data.providers[a.provider]
            const { levels, available, usd } = capabilities(a.provider, status, a.model)
            const role = data.team.positions.find((r) => r.id === a.position)
            const denied =
              !role ||
              (!local(a.provider) && role.policy.online === 'deny') ||
              (!!form.reviewer &&
                (['review', 'context', 'contact'] as const).some((k) => role.policy[k] === 'deny'))
            const excluded =
              paidApi(a.provider) ||
              denied ||
              (config.localOnly && !local(a.provider)) ||
              !available ||
              (!!form.usd && !usd)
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
                          fallback: entry && config.fallback === a.id ? undefined : config.fallback,
                          pool: entry
                            ? others
                            : [...others, { id: a.id, tier: 'medium', effort: false }],
                        },
                      })
                    }
                  />
                  {a.name} · {labels[a.provider]} · {a.model || 'Standard'} ·{' '}
                  {paidApi(a.provider)
                    ? 'Nur Direktaufträge'
                    : denied
                      ? 'Rollenrecht fehlt'
                      : !status.ready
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

export function RoutePreview({
  form,
  steps,
  reason,
}: {
  form: Form
  steps: Steps
  reason: string
}) {
  const config = form.routing
  if (!config) return null
  const extra =
    steps.filter(
      (s) =>
        !s.offline &&
        (!s.review || !config.vote) &&
        (s.alternative || s.route?.higher !== undefined),
    ).length * (config.vote ? 2 : 1)
  const online = steps.some(
    (s) =>
      (!s.offline && !local(s.agent.provider)) ||
      (s.fallback && !local(s.fallback.agent.provider)) ||
      (s.alternative && !local(s.alternative.agent.provider)),
  )
  const level = (v?: string | boolean) =>
    v === true ? 'an' : v === false ? 'aus' : (v ?? 'Standard')
  return (
    <section className="routePreview" aria-label="Vorschau der Modellwahl">
      <strong>
        Modellwahl ·{' '}
        {config.localOnly
          ? 'nur lokal'
          : reason
            ? 'noch kein Plan'
            : online
              ? 'Online-Übertragung möglich'
              : 'lokal geplant'}
      </strong>
      {reason ? (
        <p>{reason}</p>
      ) : !steps.length ? (
        <p>Grundrechenarten · lokal · 0 Modellaufrufe</p>
      ) : (
        <>
          <ol>
            {steps.map((s, i) => (
              <li key={i}>
                <strong>
                  {s.offline ? 'Nicht verfügbar · ' : ''}
                  {s.agent.name} · {labels[s.agent.provider]} · {s.agent.model || 'Standard'}
                </strong>
                <div>{s.line}</div>
                <small>
                  {s.route?.reason} · Denkstufe {level(s.route?.level)}
                </small>
                {s.skills?.map((skill) => (
                  <div key={skill.id}>
                    {skill.id} v{skill.version}
                  </div>
                ))}
                {s.fallback && (
                  <div>
                    {s.offline ? 'Ersatz nach Freigabe' : 'Bei Ausfall'} · {s.fallback.agent.name} ·{' '}
                    {labels[s.fallback.agent.provider]} · {s.fallback.agent.model || 'Standard'} ·
                    Denkstufe {level(s.fallback.level)} ·{' '}
                    {local(s.fallback.agent.provider) ? 'lokal' : 'online, Kosten möglich'}
                  </div>
                )}
                {s.offline ? null : s.alternative ? (
                  <div>
                    → nach Zustimmung an {s.alternative.agent.name} ·{' '}
                    {labels[s.alternative.agent.provider]} ·{' '}
                    {s.alternative.agent.model || 'Standard'} · Denkstufe{' '}
                    {level(s.alternative.level)}
                  </div>
                ) : s.route?.higher !== undefined && !(config.vote && s.review) ? (
                  <div>Optional höhere Stufe · {level(s.route.higher)}</div>
                ) : null}
              </li>
            ))}
          </ol>
          <p>
            {steps.length} reguläre Aufrufe · bis zu {extra} zusätzliche · Limit {form.calls}
          </p>
          {config.fallback && (
            <small>
              Ausfallversuche kommen bei Bedarf hinzu und zählen zum selben Aufruflimit. Ein Ersatz
              vor dem ersten Aufruf ersetzt diesen ohne weiteren Versuch.
            </small>
          )}
          {steps.length + extra > form.calls && (
            <strong>
              {steps.length > form.calls
                ? 'Das Limit reicht nicht für alle Schritte.'
                : 'Bei einer Erhöhung kann der Plan pausieren.'}
            </strong>
          )}
          <div>
            {form.seconds} Sekunden · {form.tokens ? form.tokens + ' Token' : 'Kein Tokenlimit'} ·{' '}
            {form.usd ? form.usd + ' USD' : 'Kein USD-Limit'}
          </div>
          <small>
            Zeichen umfassen Aufgabeninhalt und Skills vor Rollenhinweisen und Antworten. Verbrauch
            wird nach dem Aufruf geprüft. Ein Aufruf kann das Limit überschreiten.
          </small>
        </>
      )}
    </section>
  )
}
