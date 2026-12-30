import { useEffect, useState } from 'react'
import { slots, type SecretState, type Slot } from '../shared/secrets'

const text = {
  leer: 'Kein Schlüssel',
  hinterlegt: 'Hinterlegt',
  gesperrt: 'Schlüsselspeicher gesperrt',
  fehlt: 'Neu hinterlegen',
}
export function Keys({ active }: { active: boolean }) {
  const [rows, show] = useState<SecretState[]>([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  async function run(call: Promise<SecretState[]>) {
    setBusy(true)
    setError('')
    try {
      show(await call)
    } catch (e) {
      setError(String(e).split('Error: ').pop() || 'Fehler')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => void run(window.nexus.secretStates()), [])
  const name = (slot: Slot) => slots[slot]
  return (
    <div className="providerNote keys" role="group" aria-label="API-Schlüssel">
      <strong>API-Schlüssel</strong>
      <small>
        Den Schlüssel beim Anbieter kopieren und hier übernehmen. NEXUS verschlüsselt ihn mit dem
        Schlüsselspeicher des Systems und zeigt ihn nicht an. OpenAI muss danach separat aktiviert
        werden. Anthropic bleibt deaktiviert.
      </small>
      {rows.map((r) => (
        <div key={r.slot}>
          <span>{name(r.slot)}</span>
          <small className={r.state === 'hinterlegt' ? 'ok' : r.state === 'leer' ? '' : 'stopped'}>
            {text[r.state]}
            {r.state === 'hinterlegt' && r.saved
              ? ' · ' + new Date(r.saved).toLocaleDateString('de-DE')
              : ''}
          </small>
          <button
            aria-label={name(r.slot) + ' aus Zwischenablage übernehmen'}
            disabled={busy || active || r.state === 'gesperrt'}
            onClick={() => void run(window.nexus.saveSecret(r.slot))}
          >
            Aus Zwischenablage
          </button>
          {r.saved !== null && (
            <button
              aria-label={name(r.slot) + ' entfernen'}
              disabled={busy || active}
              onClick={() => void run(window.nexus.removeSecret(r.slot))}
            >
              Entfernen
            </button>
          )}
        </div>
      ))}
      {error && (
        <small role="alert" className="stopped">
          {error}
        </small>
      )}
    </div>
  )
}
