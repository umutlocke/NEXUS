import { useEffect, useRef, useState } from 'react'
import { BookOpen, X } from 'lucide-react'
import type { Team } from '../shared/api'
import { inScope, type Index, type Notes } from '../shared/memory'
import './library.css'
export function MemoryPicker({
  team,
  ids,
  value,
  change,
}: {
  team: Team
  ids: (string | undefined)[]
  value?: Notes
  change: (n?: Notes) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [rows, list] = useState<Index[]>([])
  const [error, warn] = useState('')
  const recipients = ids.map((id) => team.agents.find((a) => a.id === id))
  const key = JSON.stringify(recipients.map((a) => [a?.id, a?.provider, a?.position, a?.model]))
  useEffect(() => {
    change(undefined)
  }, [key])
  const selected = value ?? []
  async function open() {
    warn('')
    try {
      const notes = await window.nexus.notes({})
      list(
        notes.filter((n) =>
          recipients.every((a) => a && n.grants.includes(a.id) && inScope(n, a, team)),
        ),
      )
      dialog.current?.showModal()
    } catch {
      warn('Wissen nicht verfügbar.')
    }
  }
  return (
    <div className="memoryPicker">
      <button onClick={() => void open()}>
        <BookOpen />
        Wissen wählen{selected.length ? ' · ' + selected.length : ''}
      </button>
      {selected.length > 0 && (
        <>
          <small>{selected.map((n) => rows.find((r) => r.id === n.id)?.title).join(' · ')}</small>
          <button title="Auswahl leeren" onClick={() => change()}>
            <X />
          </button>
        </>
      )}
      {error}
      <dialog ref={dialog}>
        <div className="bar">
          <h3>Kontext für diesen Auftrag</h3>
          <div className="spacer" />
          <button title="Kontext schließen" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <p>
          Titel, Quelle und gewählter Text gehen an{' '}
          {recipients.map((a) => a?.name || 'Profil fehlt').join(' und ')}. Nur gemeinsam
          freigegebene Einträge sind wählbar. Maximal acht Einträge und 24.000 Zeichen.
        </p>
        {!rows.length && (
          <p>Aktive Profile auswählen und unter Wissen die passenden Profilfreigaben setzen.</p>
        )}
        {rows.map((n) => {
          const item = selected.find((r) => r.id === n.id)
          return (
            <div className="bar" key={n.id}>
              <label>
                <input
                  type="checkbox"
                  checked={!!item}
                  disabled={!item && selected.length >= 8}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...selected, { id: n.id, version: n.version, summary: false }]
                      : selected.filter((s) => s.id !== n.id)
                    change(next.length ? next : undefined)
                  }}
                />
                {n.title} · v{n.version}
              </label>
              {item && (
                <label>
                  <input
                    type="checkbox"
                    checked={item.summary}
                    onChange={(e) =>
                      change(
                        selected.map((s) =>
                          s.id === n.id ? { ...s, summary: e.target.checked } : s,
                        ),
                      )
                    }
                  />
                  Nur Kurzfassung
                </label>
              )}
            </div>
          )
        })}
        <button className="primary" onClick={() => dialog.current?.close()}>
          Fertig
        </button>
      </dialog>
    </div>
  )
}
