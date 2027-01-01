import { useState } from 'react'
import { OctagonX } from 'lucide-react'
import type { Emergency } from '../shared/emergency'

const count = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many)

const kinds = [
  ['stuck', ' nicht beendet'],
  ['stray', ' nach dem Auftrag noch aktiv'],
  ['earlier', ' aus einer früheren Sitzung aktiv'],
] as const

export function HaltButton({ fail }: { fail: (e: unknown) => void }) {
  return (
    <button
      className="stop"
      title="Alle Aufträge und von NEXUS gestarteten Prozesse beenden · Strg/Cmd+Umschalt+X"
      onClick={() => window.nexus.halt().catch(fail)}
    >
      <OctagonX />
      Notstopp
    </button>
  )
}
export function EmergencyBar({ state }: { state: Emergency }) {
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const { since, items, running, terminals, left, checked } = state
  if (since === null && !left.length && checked) return null
  async function run(call: () => Promise<void>) {
    setBusy(true)
    warn('')
    try {
      await call()
    } catch (e) {
      warn(String(e).split('Error: ').pop() || 'Fehler')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="emergency" aria-label="Notstopp und Prozesse">
      {since !== null && (
        <div>
          <p role="status">
            <strong>Notstopp aktiv</strong> seit {new Date(since).toLocaleString('de-DE')}. Neue
            Aufträge sind gesperrt.
            <small>
              {items.length
                ? 'Unterbrochen · ' +
                  items.map((i) => i.kind + (i.title ? ' „' + i.title + '“' : '')).join(', ') +
                  '. '
                : 'Beim Stopp lief kein Auftrag. '}
              {!!running && count(running, 'Prozess wird', 'Prozesse werden') + ' beendet. '}
              {!!terminals &&
                count(terminals, 'eigenes Terminal läuft', 'eigene Terminals laufen') + ' weiter. '}
              {!state.stored &&
                'Die Sperre ließ sich nicht speichern und gilt nur bis zum Beenden von NEXUS.'}
            </small>
          </p>
          <button disabled={busy || !!running} onClick={() => void run(window.nexus.releaseHalt)}>
            Notstopp aufheben
          </button>
        </div>
      )}
      {(!!left.length || !checked) && (
        <div>
          <p role="status">
            <strong>
              {left.length
                ? kinds
                    .map(([kind, text]) => [left.filter((p) => p.kind === kind).length, text])
                    .filter(([n]) => n)
                    .map(([n, text]) => count(Number(n), 'Prozess', 'Prozesse') + text)
                    .join(' · ')
                : 'Übrige Prozesse nicht prüfbar'}
            </strong>
            <small>
              {left
                .map(
                  (p) =>
                    p.name + ' · PID ' + p.pid + ' · ' + new Date(p.began).toLocaleString('de-DE'),
                )
                .join(', ')}
              {left.some((p) => p.kind === 'stuck') &&
                '. NEXUS konnte sie nicht beenden. Im Task-Manager oder in der Aktivitätsanzeige prüfen.'}
              {!checked &&
                ' Das System gibt gerade keine Auskunft. NEXUS prüft es in 30 Sekunden erneut.'}
            </small>
          </p>
          <button disabled={busy} onClick={() => void run(window.nexus.inspectProcesses)}>
            Erneut prüfen
          </button>
          {!!left.length && (
            <button
              className="stop"
              disabled={busy}
              onClick={() => void run(window.nexus.endLeftovers)}
            >
              Beenden …
            </button>
          )}
        </div>
      )}
      {error && (
        <small role="alert" className="stopped">
          {error}
        </small>
      )}
    </section>
  )
}
