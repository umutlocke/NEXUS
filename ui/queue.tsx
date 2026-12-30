import { useState } from 'react'
import './usage.css'
import { initialQueue, type QueueAction, type QueueView } from '../shared/queue'

const states = {
  wartet: 'Wartet',
  läuft: 'Läuft',
  pausiert: 'Pausiert',
  Fehler: 'Fehlgeschlagen',
  fertig: 'Fertig',
  abgebrochen: 'Abgebrochen',
}
const fields = [
  ['parallel', 'Gleichzeitige Aufträge', 1, 4],
  ['rounds', 'Aufrufe ohne neue Eingabe', 1, 20],
  ['seconds', 'Zeitlimit je Auftrag (Sekunden)', 60, 3600],
  ['retries', 'Wiederholungen lokaler Modelle', 0, 3],
] as const

export function QueuePanel({ queue, active }: { queue: QueueView; active: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const [saved, show] = useState(false)
  const { jobs, held, settings } = queue
  const count = (state: string) => jobs.filter((j) => j.state === state).length
  const waiting = count('wartet')
  const rest = count('pausiert') + count('Fehler')
  async function run(call: () => Promise<void>) {
    setBusy(true)
    warn('')
    show(false)
    try {
      await call()
      return true
    } catch (e) {
      warn(String(e).split('Error: ').pop() || 'Fehler')
      return false
    } finally {
      setBusy(false)
    }
  }
  const act = (action: QueueAction) => run(() => window.nexus.queueAction(action))
  return (
    <details className="queuePanel dashPanel">
      <summary>
        Warteschlange{' '}
        <small>
          {count('läuft')} laufend · {waiting} wartend
          {rest ? ' · ' + rest + ' unterbrochen' : ''}
          {held ? ' · angehalten' : ''}
        </small>
      </summary>
      {!!waiting && (
        <p>
          <button disabled={busy} onClick={() => void act({ type: held ? 'release' : 'hold' })}>
            {held ? 'Warteschlange fortsetzen' : 'Warteschlange anhalten'}
          </button>
        </p>
      )}
      {jobs.length ? (
        <div className="usageRows">
          <table>
            <thead>
              <tr>
                {['Auftrag', 'Status', 'Eingereiht', 'Starts', 'Aktion'].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => {
                const name = j.kind + (j.title ? ' „' + j.title + '“' : '')
                const open = j.state === 'wartet' || j.state === 'läuft'
                return (
                  <tr key={j.id}>
                    <td>
                      {j.kind}
                      {j.title && ' · ' + j.title}
                    </td>
                    <td>
                      {states[j.state]}
                      {j.reason && <small> · {j.reason}</small>}
                    </td>
                    <td>{new Date(j.created).toLocaleString('de-DE')}</td>
                    <td>{j.attempts}</td>
                    <td>
                      {!open && (
                        <button
                          aria-label={name + ' fortsetzen'}
                          disabled={busy}
                          // A task answers when it has ended. The list shows its progress.
                          onClick={() => {
                            warn('')
                            void window.nexus
                              .resumeJob(j.id)
                              .catch((e) => warn(String(e).split('Error: ').pop() || 'Fehler'))
                          }}
                        >
                          Fortsetzen
                        </button>
                      )}{' '}
                      <button
                        aria-label={
                          name + (j.state === 'läuft' ? ' stoppen' : ' aus der Liste entfernen')
                        }
                        disabled={busy}
                        onClick={() => void act({ type: 'cancel', id: j.id })}
                      >
                        {j.state === 'läuft' ? 'Stoppen' : 'Entfernen'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Keine offenen Aufträge.</p>
      )}
      <p>
        Nach einem Neustart oder Notstopp startet nichts von selbst. Fortsetzen prüft Rechte und
        Freigaben erneut. Bereits gespeicherte Antworten werden nicht noch einmal angefragt.
        Aufträge mit Obsidian-Notiz lassen sich nicht fortsetzen, weil NEXUS die Notiz nicht
        speichert.
      </p>
      <form
        key={JSON.stringify(settings)}
        onSubmit={(e) => {
          e.preventDefault()
          const values = new FormData(e.currentTarget)
          const next = { ...initialQueue }
          for (const [key] of fields) next[key] = Number(values.get(key))
          void act({ type: 'settings', ...next }).then((ok) => show(ok))
        }}
      >
        <fieldset disabled={busy || active}>
          <legend>Gemeinsame Grenzen</legend>
          {fields.map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <input
                name={key}
                type="number"
                min={min}
                max={max}
                required
                defaultValue={settings[key]}
              />
            </label>
          ))}
          <button type="submit">Übernehmen</button>
        </fieldset>
      </form>
      <p>
        Engere Grenzen eines Auftrags gelten zusätzlich. Token und Kosten begrenzt du unter
        „Verbrauch &amp; Grenzen“. Fehlgeschlagene Online-Aufrufe wiederholt NEXUS nie automatisch,
        weil sie bereits Kontingent verbraucht haben können.
      </p>
      {active && <p>Änderungen sind nach dem laufenden Auftrag möglich.</p>}
      {saved && <p role="status">Grenzen gespeichert.</p>}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
