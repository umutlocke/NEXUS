import { geminiBase, openRouterBase, routingNotice } from '../shared/compatible'
import { anthropicModels } from '../shared/anthropic'
import { useState } from 'react'
import { Keys } from './keys'
import type { Provider, Snapshot } from '../shared/api'
import { capabilities, connections } from '../shared/capabilities'
import { apiModels, apiLevels, labels, type Level } from '../shared/models'

export function levelNames(levels: Level[]) {
  return (
    levels.map((x) => (typeof x === 'boolean' ? (x ? 'an' : 'aus') : x)).join(', ') || 'Standard'
  )
}

export function Connections({
  providers,
  active,
}: {
  providers: Snapshot['providers']
  active: boolean
}) {
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [base, setBase] = useState(''),
    [model, setModel] = useState(''),
    [useKey, setUseKey] = useState(false)
  const enabled = providers.compatible.ready || providers.openai.ready || providers.anthropic.ready
  const [version, setVersion] = useState<string>()
  return (
    <section className="dockInfo providerInfo" aria-label="Anbieterfähigkeiten">
      {(Object.keys(labels) as Provider[]).map((p) => {
        const s = providers[p]
        const c = capabilities(p, s)
        return (
          <div key={p}>
            <strong>
              {labels[p]} · {connections[c.access].name}
            </strong>
            <small className={s.ready ? 'ok' : 'stopped'}>
              {s.label} {s.version}
            </small>
            <details>
              <summary>Funktionen</summary>
              <small>
                {c.login === 'key'
                  ? 'Keine Online-Prüfung'
                  : c.login === 'none'
                    ? 'Ohne Anmeldung'
                    : c.login === 'verified'
                      ? 'Anmeldung bestätigt'
                      : 'Anmeldung unbestätigt'}
              </small>
              {s.ready ? (
                <>
                  <small>
                    {c.streaming && 'Live-Ausgabe'}
                    {c.abort && ' · Abbruch'}
                  </small>
                  <small>
                    {c.tokens && 'Token'}
                    {c.usd && ' und USD'} nach Rückmeldung
                  </small>
                  {p === 'compatible' ? (
                    <small>Nur Direktaufträge · vollständige Textantwort</small>
                  ) : p === 'anthropic' ? (
                    <small>{anthropicModels.join(', ')} · nur Direktaufträge</small>
                  ) : p === 'openai' ? (
                    <small>
                      {apiModels.join(', ')} · Denkstufen {apiLevels.join(', ')} · nur
                      Direktaufträge
                    </small>
                  ) : c.models === 'discovery' ? (
                    <>
                      <small>Lokale Modelle und Denkstufen</small>
                      {s.models?.map((m) => (
                        <small key={m.name}>
                          {m.name} · {levelNames(capabilities(p, s, m.name).levels)}
                        </small>
                      ))}
                    </>
                  ) : (
                    <>
                      <small>
                        {c.models === 'default'
                          ? 'Nur CLI-Standard'
                          : 'Manuelle Kennung · keine Modellliste'}
                      </small>
                      <small>Denkstufen · {levelNames(c.levels)}</small>
                    </>
                  )}
                </>
              ) : (
                <small>Kein Start möglich. Verbindung erneut prüfen.</small>
              )}
            </details>
          </div>
        )
      })}
      <Keys active={active} />
      <div className="providerNote">
        <strong>Kompatible API · Chat Completions</strong>
        {!providers.compatible.ready && (
          <>
            <small>
              Nur Ziel ohne Zugangsdaten. Lokal http://127.0.0.1:8080/v1 ohne Schlüssel oder extern
              https://anbieter.de/v1. Auch lokale Dienste können Anfragen weiterleiten.
            </small>
            <button
              disabled={busy || active}
              onClick={() => {
                setBase(openRouterBase)
                setModel('')
                setUseKey(false)
                setProblem('')
              }}
            >
              OpenRouter-Adresse einsetzen
            </button>
            <button
              disabled={busy || active}
              onClick={() => {
                setBase(geminiBase)
                setModel('')
                setUseKey(false)
                setProblem('')
              }}
            >
              Gemini API CLI auswählen
            </button>
            {base === geminiBase && (
              <small>
                Google · gemini-api 0.8.0 unter ~/.nexus/bin erforderlich. Gemini-Modell-ID eingeben
                und eigenen Google-API-Schlüssel auswählen. Nur Text, kein Kontowechsel. Kosten
                möglich.
              </small>
            )}
            {base.trim().replace(/\/$/, '') === openRouterBase && (
              <small>
                {routingNotice} Modell-ID im Format Anbieter/Modell eingeben und eigenen
                OpenRouter-Schlüssel ausdrücklich auswählen. Kosten möglich.
              </small>
            )}
            <input
              aria-label="API-Basisadresse"
              placeholder="Basisadresse mit /v1"
              value={base}
              onChange={(e) => {
                setBase(e.target.value)
                setUseKey(false)
              }}
            />
            <input
              aria-label="Modell-ID"
              placeholder="Modell-ID"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
            <label>
              <input
                type="checkbox"
                checked={useKey}
                onChange={(e) => setUseKey(e.target.checked)}
              />{' '}
              Eigenen Schlüssel aus Zwischenablage für diese Sitzung übernehmen
            </label>
          </>
        )}
        <button
          disabled={busy || active || providers.compatible.label.startsWith('Wird')}
          onClick={async () => {
            setBusy(true)
            setProblem('')
            try {
              await window.nexus.setCompatible(
                providers.compatible.ready ? null : { base, model, key: useKey },
              )
              setUseKey(false)
            } catch {
              setProblem('Ziel, Modell, Schlüssel und laufende Aufträge prüfen.')
            } finally {
              setBusy(false)
            }
          }}
        >
          {providers.compatible.ready ? 'Ziel trennen' : 'Ziel prüfen und freigeben'}
        </button>
      </div>
      {(['openai', 'anthropic'] as const).map((name) => (
        <div className="providerNote" key={name}>
          <strong>{labels[name]} · separate Abrechnung</strong>
          <small>
            Freigabe für diese Sitzung bis zum Schlüsselwechsel oder Notstopp. Kein automatischer
            Wechsel vom Abo.
          </small>
          <button
            disabled={busy || active || providers[name].label.startsWith('Wird')}
            onClick={async () => {
              setBusy(true)
              setProblem('')
              try {
                await (name === 'openai' ? window.nexus.setOpenAI : window.nexus.setAnthropic)(
                  !providers[name].ready,
                )
              } catch (e) {
                setProblem(String(e).split('Error: ').pop() || 'Freigabe fehlgeschlagen')
              } finally {
                setBusy(false)
              }
            }}
          >
            {labels[name] + (providers[name].ready ? ' deaktivieren' : ' aktivieren')}
          </button>
        </div>
      ))}
      {problem && <small role="alert">{problem}</small>}
      <div className="providerNote">
        <button
          disabled={version === '…'}
          onClick={async () => {
            setVersion('…')
            try {
              setVersion((await window.nexus.geminiVersion()) || 'Kein npm-Paket gefunden')
            } catch {
              setVersion('Prüfung fehlgeschlagen')
            }
          }}
        >
          Gemini CLI lokal prüfen
        </button>
        <small>
          {version && version + ' · '}Ältere Gemini CLI · nur Paketprüfung. Für Textaufträge oben
          Gemini API CLI auswählen.
        </small>
      </div>
      <small className="providerNote">
        Fortsetzung mit ausgewähltem Kontext · Keine dauerhafte Anbietersitzung ·{' '}
        {enabled
          ? 'API-Freigabe für diese Sitzung aktiv'
          : connections.api.name + ' derzeit deaktiviert'}
      </small>
    </section>
  )
}
