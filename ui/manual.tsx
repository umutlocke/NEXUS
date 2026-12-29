import { useEffect, useRef, useState } from 'react'
import type { Letter, Room } from '../shared/chat'
import type { Team } from '../shared/api'
import { ClipboardCopy, ArrowRight, X } from 'lucide-react'
import './manual.css'

/** Letters added to the selection list at once. */
const step = 100

export function Manual({
  catalog,
  room,
  team,
  request,
  close,
}: {
  catalog: import('../shared/skills').Skill[]
  room: Room
  team: Team
  request?: Letter
  close: (notice?: string) => void
}) {
  const skills = catalog.map((s) => [s.name + ' v' + s.version, s.body])
  const ref = useRef<HTMLDialogElement>(null)
  const [goal, setGoal] = useState('')
  const [role, setRole] = useState('')
  const [notes, setNotes] = useState('')
  const [selected, pick] = useState<string[]>([])
  const [preview, setPreview] = useState<string | undefined>(request ? '' : undefined)
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  // The chat holds only its visible part. A handover may use every letter of the room.
  const [items, setItems] = useState<Letter[]>([])
  const [shown, extend] = useState(step)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  useEffect(() => {
    if (request) return
    let valid = true
    window.nexus
      .readRoom(room.id)
      .then((rows) => {
        if (valid) setItems(rows)
      })
      .catch(() => warn('Nachrichten konnten nicht geladen werden.'))
    return () => {
      valid = false
    }
  }, [room.id, room.latest])
  function choice(id: string, label: string) {
    return (
      <label key={id} className="manualChoice">
        <input
          type="checkbox"
          checked={selected.includes(id)}
          onChange={(e) =>
            pick(e.target.checked ? [...selected, id] : selected.filter((v) => v !== id))
          }
        />
        <span>{label}</span>
      </label>
    )
  }
  function prepare() {
    const hints = skills.filter(([name]) => selected.includes(name)).map(([, hint]) => hint)
    if (notes.trim()) hints.push(notes.trim())
    const messages = items
      .filter((m) => m.room === room.id && selected.includes(m.id))
      .map((m) => m.name + '\n' + m.body)
    setPreview(
      [
        'Ziel\n' + goal.trim(),
        role && 'Rolle\n' + role,
        hints.length ? 'Anleitungen\n' + hints.join('\n') : '',
        messages.length ? 'Ausgewählte Nachrichten als Kontext\n' + messages.join('\n\n') : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    )
  }
  async function save() {
    if (busy || !preview?.trim() || preview.length > 48000) return
    lock(true)
    try {
      const result = await window.nexus.manualChat(
        request
          ? { type: 'response', request: request.id, room: room.id, body: preview }
          : { type: 'request', room: room.id, body: preview },
      )
      close(
        request
          ? 'Antwort lokal gespeichert. Über „Antworten“ kannst du sie gezielt als Zitat verwenden.'
          : result.copied
            ? 'Auftrag kopiert. Freebuff im Terminal selbst starten, Text einfügen und absenden.'
            : 'Auftrag gespeichert. Kopieren fehlgeschlagen. Bitte den Text im Chat manuell kopieren.',
      )
    } catch {
      warn('Speichern fehlgeschlagen. Prüfe den Text und ob der Auftrag noch offen ist.')
      lock(false)
    }
  }
  return (
    <dialog
      className="manual"
      ref={ref}
      aria-label="Manuelle Freebuff-Übergabe"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="bar">
        <b>Freebuff · {room.title}</b>
        <div className="spacer" />
        <button title="Abbrechen" disabled={busy} onClick={() => close()}>
          <X />
        </button>
      </div>
      <h2>
        {request
          ? 'Antwort einfügen'
          : preview === undefined
            ? 'Übergabe vorbereiten'
            : 'Auftrag prüfen'}
      </h2>
      {preview === undefined ? (
        <>
          <label>
            Arbeitsziel
            <textarea
              autoFocus
              rows={3}
              maxLength={12000}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Was soll Freebuff erledigen?"
            />
          </label>
          <label>
            Rolle
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">Keine Rolle</option>
              {team.positions.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Skills · optional</legend>
            {skills.map(([name, hint]) => choice(name, name + ' · ' + hint))}
          </fieldset>
          <label>
            Eigene Anleitung
            <textarea
              rows={2}
              maxLength={4000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          {!!items.length && (
            <fieldset>
              <legend>
                Nachrichten auswählen ·{' '}
                {selected.filter((id) => items.some((m) => m.id === id)).length}
              </legend>
              <div className="manualList">
                {items.length > shown && (
                  <button type="button" onClick={() => extend(shown + step)}>
                    Ältere Nachrichten anzeigen · {items.length - shown}
                  </button>
                )}
                {items
                  .slice(-shown)
                  .map((m) =>
                    choice(
                      m.id,
                      m.name + ' · ' + m.body.slice(0, 160) + (m.body.length > 160 ? '…' : ''),
                    ),
                  )}
              </div>
            </fieldset>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={!goal.trim()} onClick={prepare}>
            Vorschau <ArrowRight />
          </button>
        </>
      ) : (
        <>
          {request ? (
            <>
              <details open>
                <summary>Ursprünglicher Auftrag</summary>
                <p>{request.body}</p>
              </details>
              <p>
                Füge die Antwort mit Strg+V oder ⌘V ein. Prüfe sie vor dem Speichern. Es wird nichts
                gesendet.
              </p>
            </>
          ) : (
            <p>
              Entferne vertrauliche Angaben. Der sichtbare Text wird im Chat gespeichert und in die
              Systemzwischenablage kopiert. Freebuff kann im Terminal selbst auf Projektdateien
              zugreifen.
            </p>
          )}
          <label>
            {request ? 'Antwort von Freebuff' : 'Bearbeitbare Vorschau'}
            <textarea
              autoFocus
              rows={10}
              value={preview}
              onChange={(e) => setPreview(e.target.value)}
            />
          </label>
          <small>
            {preview.length} / 48000 Zeichen {preview.length > 48000 ? '· Bitte kürzen' : ''}
          </small>
          {error && <p role="alert">{error}</p>}
          <div className="bar">
            {!request && (
              <button disabled={busy} onClick={() => setPreview(undefined)}>
                Auswahl ändern und Vorschau verwerfen
              </button>
            )}
            <div className="spacer" />
            <button
              className="primary"
              disabled={busy || !preview.trim() || preview.length > 48000 || preview.includes('\0')}
              onClick={save}
            >
              {request ? (
                'Antwort übernehmen'
              ) : (
                <>
                  <ClipboardCopy />
                  Auftrag kopieren
                </>
              )}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
