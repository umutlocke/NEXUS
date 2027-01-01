import { useEffect, useState } from 'react'
import { describeRemoval, type Age, type Removal } from '../shared/retention'

const ages: [Age, string][] = [
  [365, 'Älter als 1 Jahr'],
  [90, 'Älter als 90 Tage'],
  [30, 'Älter als 30 Tage'],
  [0, 'Alle'],
]
export function Cleanup({ active }: { active: boolean }) {
  const [days, pick] = useState<Age>(365)
  const [found, show] = useState<Removal | null>(null)
  const [note, tell] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [rev, reload] = useState(0)
  const fail = (e: unknown) => setError(String(e).split('Error: ').pop() || 'Fehler')
  useEffect(() => {
    let alive = true
    show(null)
    void window.nexus
      .previewRemoval(days)
      .then((r) => alive && show(r))
      .catch((e) => alive && fail(e))
    return () => {
      alive = false
    }
  }, [days, rev, active])
  async function remove() {
    setBusy(true)
    setError('')
    tell('')
    try {
      const done = await window.nexus.removeHistory(days)
      if (done) tell('Gelöscht · ' + describeRemoval(done))
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
      reload((n) => n + 1)
    }
  }
  const empty = !found || !(found.runs || found.rooms || found.tasks)
  return (
    <div>
      <strong>Verläufe löschen</strong>
      <small>
        NEXUS löscht nichts von selbst. Gemerktes, offene Aufgaben, Wissen und Verbrauchswerte
        bleiben.
      </small>
      <select
        aria-label="Alter der Verläufe"
        value={days}
        disabled={busy}
        onChange={(e) => {
          tell('')
          pick(Number(e.target.value) as Age)
        }}
      >
        {ages.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <small role="status">
        {note ||
          (found ? (empty ? 'Nichts zu löschen' : describeRemoval(found)) : 'Wird geprüft …')}
      </small>
      <button disabled={busy || active || empty} onClick={() => void remove()}>
        Löschen …
      </button>
      {error && (
        <small role="alert" className="stopped">
          {error}
        </small>
      )}
    </div>
  )
}
