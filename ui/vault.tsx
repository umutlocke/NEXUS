import { useRef, useState } from 'react'
import { safeExport } from '../shared/secrets'
import { clearText } from '../shared/text'
export function VaultPicker({
  value,
  change,
  enabled,
}: {
  value: string
  change: (s: string) => void
  enabled: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, set] = useState('')
  const [error, warn] = useState('')
  const [loading, busy] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          set(value)
          warn('')
          ref.current?.showModal()
        }}
      >
        {value ? 'Obsidian · ' + value.length + ' Zeichen' : 'Obsidian'}
      </button>
      <dialog
        ref={ref}
        aria-label="Obsidian-Notiz"
        style={{
          width: 'min(580px,90vw)',
          background: 'var(--panel)',
          color: 'var(--ink)',
          border: '1px solid var(--line)',
          borderRadius: 14,
          padding: 22,
        }}
      >
        <h3>Obsidian · Lokaler Kontext</h3>
        <p>
          Wähle eine Markdown-Datei aus dem Vault. Nur der sichtbare Text geht an den nächsten
          lokalen Direktauftrag. Die Antwort kann Inhalte übernehmen und wird gespeichert.
        </p>
        {!enabled && <p>Wähle Direkt mit Ollama oder LM Studio und entferne weiteres Wissen.</p>}
        <input
          aria-label="Markdown-Datei"
          disabled={!enabled || loading}
          type="file"
          accept=".md"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            e.target.value = ''
            busy(true)
            warn('')
            set('')
            try {
              if (!/\.md$/i.test(file.name) || file.size > 1048576) throw Error()
              const text = new TextDecoder('utf-8', { fatal: true }).decode(
                await file.arrayBuffer(),
              )
              if (!clearText(text))
                return warn(
                  'Die Notiz enthält unsichtbare Steuerzeichen und wird nicht übernommen.',
                )
              set(text)
            } catch {
              warn('Bitte eine UTF-8-Markdown-Datei bis 1 MiB auswählen.')
            } finally {
              busy(false)
            }
          }}
        />
        <textarea
          style={{ width: '100%', height: '28vh', marginBlock: 12 }}
          aria-label="Notizausschnitt"
          value={draft}
          onChange={(e) => {
            set(e.target.value)
            warn('')
          }}
        />
        <p>
          {draft.length} / 24.000 Zeichen · Längere Notizen bitte im Feld kürzen. Die Datei bleibt
          unverändert.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="bar">
          <button type="button" onClick={() => ref.current?.close()}>
            Abbrechen
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                change('')
                ref.current?.close()
              }}
            >
              Notiz entfernen
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={!enabled || loading || !draft.trim() || draft.length > 24000}
            onClick={() => {
              if (!clearText(draft)) return warn('Unsichtbare Steuerzeichen entfernen.')
              try {
                change(safeExport(draft.trim()))
                ref.current?.close()
              } catch {
                warn('Möglichen Zugangsschlüssel entfernen.')
              }
            }}
          >
            Ausschnitt übernehmen
          </button>
        </div>
      </dialog>
    </>
  )
}
