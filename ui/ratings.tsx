import { useState } from 'react'
import type { Group, Rating } from '../shared/ratings'
import { labels } from '../shared/models'
export function Rate({ row, saved }: { row: Rating; saved: () => void }) {
  const { id, test, correction, verdict } = row
  const [notice, set] = useState('')
  return (
    <details>
      <summary>{test || correction || verdict ? 'Bearbeiten' : 'Bewerten'}</summary>
      <form
        style={{ minWidth: 150 }}
        onChange={() => set('')}
        onSubmit={async (e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          function value(key: string) {
            return Number(form.get(key)) as Rating['test']
          }
          try {
            await window.nexus.rateCall({
              id,
              test: value('test'),
              correction: value('correction'),
              verdict: value('verdict'),
            })
            saved()
            set('Bewertung gespeichert')
          } catch {
            set('Speichern fehlgeschlagen')
          }
        }}
      >
        {(
          [
            ['test', 'Test', 'Bestanden', 'Fehlgeschlagen'],
            ['correction', 'Korrektur', 'Nötig', 'Keine nötig'],
            ['verdict', 'Urteil', 'Hilfreich', 'Nicht hilfreich'],
          ] as const
        ).map(([k, name, yes, no]) => (
          <label key={k}>
            {name}
            <select name={k} defaultValue={row[k]}>
              <option value="0">Offen</option>
              <option value="1">{yes}</option>
              <option value="-1">{no}</option>
            </select>
          </label>
        ))}
        <button type="submit">Bewertung speichern</button>
        <small>{notice}</small>
      </form>
    </details>
  )
}
export function Ratings({ groups }: { groups: Group[] }) {
  return (
    <details>
      <summary>Modellbewertung · {groups.length} Gruppen</summary>
      <p>
        Alle Versuche im Filter nach angeforderter Kennung und Quelle. Aliase und Standard können
        verschiedene Versionen umfassen. Bewertungen unter „Letzte Aufrufe“ eintragen. Keine
        automatische Modellwahl oder Rangliste.
      </p>
      <div className="usageRows">
        <table>
          <thead>
            <tr>
              {[
                'Anbieter · Kennung',
                'Quelle',
                'Versuche',
                'Beendet',
                'Fehler',
                'Abbruch inkl. Unterbrechung',
                'Ø Dauer beendet',
                'Tests bestanden / fehlgeschlagen',
                'Korrektur nötig / unnötig',
                'Hilfreich / nicht hilfreich',
                'Ohne Urteil beendet',
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={JSON.stringify([g.provider, g.model, g.source])}>
                <td>
                  {labels[g.provider]} · {g.model || 'Standard'}
                </td>
                <td>{g.source}</td>
                <td>{g.attempts}</td>
                <td>{g.completed}</td>
                <td>{g.failed}</td>
                <td>{g.stopped}</td>
                <td>{g.duration === null ? '–' : Math.round(g.duration) + ' ms'}</td>
                <td>
                  {g.passed} / {g.rejected}
                </td>
                <td>
                  {g.corrected} / {g.unchanged}
                </td>
                <td>
                  {g.positive} / {g.negative}
                </td>
                <td>{g.unreviewed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
