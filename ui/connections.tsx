import { useState } from 'react'
import { Keys } from './keys'
import type { Provider, Snapshot } from '../shared/api'
import { capabilities, connections } from '../shared/capabilities'
import { labels, type Level } from '../shared/models'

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
                {c.login === 'none'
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
                  {c.models === 'discovery' ? (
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
          {version && version + ' · '}Nur Installationsprüfung. Gemini und OpenRouter sind für
          Aufträge deaktiviert.
        </small>
      </div>
      <small className="providerNote">
        Fortsetzung mit ausgewähltem Kontext · Keine dauerhafte Anbietersitzung ·{' '}
        {connections.api.name} derzeit deaktiviert
      </small>
    </section>
  )
}
