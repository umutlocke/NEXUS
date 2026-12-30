import { useEffect, useState } from 'react'
import type {
  ConflictResolution,
  GitConflict,
  GitResolvePreview,
} from '../shared/project'
const api = window.nexus

export function ConflictView({
  id,
  path,
  writable,
  onClose,
  onResolved,
}: {
  id: string
  path: string
  writable: boolean
  onClose: () => void
  onResolved: (notice: string) => void
}) {
  const [conflict, setConflict] = useState<GitConflict>()
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [resolveText, setResolveText] = useState('')
  const [resolvePreview, setResolvePreview] = useState<GitResolvePreview>()

  async function run(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    warn('')
    try {
      await fn()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void run(async () => {
      const data = await api.gitConflict({ id, path })
      setConflict(data)
      setResolveText(
        data.worktree.present && !data.worktree.binary && !data.worktree.special
          ? data.worktree.text
          : '',
      )
    })
  }, [id, path])
  async function previewResolution(resolution: ConflictResolution) {
    if (busy || !conflict || !writable) return
    setResolvePreview(await api.gitResolvePreview({ id, path: conflict.path, resolution }))
  }
  async function resolveConflict() {
    if (busy || !conflict || !resolvePreview || !writable) return
    const reference = resolvePreview.reference
    const version = resolvePreview.version
    const result = await api.gitResolve({ id, path: conflict.path, reference })
    const notice =
      result.action === 'delete'
        ? `Konflikt aufgelöst und als gelöscht vorgemerkt: ${result.path}`
        : `Konflikt aufgelöst und vorgemerkt: ${result.path} · Version ${version?.slice(0, 7) ?? ''}`
    setResolvePreview(undefined)
    onResolved(notice)
  }
  return (
    <div className="conflictView">
      <div className="bar">
        <b title={path}>{path}</b>
        {conflict && <small>Konflikt {conflict.code}</small>}
        <button disabled={busy} onClick={onClose}>
          Konflikt schließen
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!conflict ? (
        <small>Konflikt wird geladen …</small>
      ) : (
        <>
          <div className="conflictSides" aria-label="Konfliktfassungen">
            {(
              [
                ['Basis', conflict.base],
                ['Lokal', conflict.local],
                ['Fremd', conflict.remote],
              ] as const
            ).map(([title, version]) => (
              <section key={title} aria-label={title}>
                <b>{title}</b>
                {!version.present ? (
                  <small className="warnText">gelöscht</small>
                ) : version.binary ? (
                  <small>Binärdatei · {version.size} Bytes</small>
                ) : (
                  <>
                    <pre>{version.text || ' '}</pre>
                    <small>
                      {version.size} Bytes
                      {version.truncated ? ' · gekürzt · Grenze 256 KiB' : ''}
                    </small>
                  </>
                )}
              </section>
            ))}
          </div>
          <small>
            Arbeitsstand:{' '}
            {!conflict.worktree.present
              ? 'Datei fehlt'
              : conflict.worktree.special
                ? 'Sonderdatei – nicht im Editor auflösbar'
                : conflict.worktree.binary
                  ? `Binärdatei · ${conflict.worktree.size} Bytes`
                  : `${conflict.worktree.size} Bytes${conflict.worktree.truncated ? ' · gekürzt' : ''}`}
            {conflict.worktree.version
              ? ` · Version ${conflict.worktree.version.slice(0, 7)}`
              : ''}
          </small>
          {!writable && (
            <small className="warnText">
              Schreibgeschützt: Auflösungen erst nach „Bearbeiten erlauben“ möglich.
            </small>
          )}
          <section className="conflictResolve" aria-label="Konflikt auflösen">
            <b>Manuelle Auflösung</b>
            <small>
              Keine Seite wird automatisch gewählt. Text bearbeiten oder eine Fassung ausdrücklich
              wählen; vorgemerkt wird erst nach der Bestätigung.
            </small>
            <textarea
              aria-label="Aufgelöster Dateiinhalt"
              wrap="off"
              spellCheck={false}
              readOnly={!writable || busy}
              value={resolveText}
              placeholder="Aufgelösten Text eingeben"
              onChange={(e) => {
                setResolveText(e.target.value)
                setResolvePreview(undefined)
              }}
            />
            <div className="bar">
              <button
                disabled={busy || !writable}
                onClick={() => void run(() => previewResolution({ type: 'text', text: resolveText }))}
              >
                Auflösung prüfen
              </button>
              <button
                disabled={busy || !writable}
                onClick={() => void run(() => previewResolution({ type: 'side', side: 'local' }))}
              >
                Lokale Fassung übernehmen
              </button>
              <button
                disabled={busy || !writable}
                onClick={() => void run(() => previewResolution({ type: 'side', side: 'remote' }))}
              >
                Fremde Fassung übernehmen
              </button>
              <button
                disabled={busy || !writable}
                onClick={() => void run(() => previewResolution({ type: 'delete' }))}
              >
                Datei löschen
              </button>
            </div>
            {resolvePreview && (
              <div className="confirm" role="group" aria-label="Auflösung bestätigen">
                <small>
                  Auflösung:{' '}
                  {resolvePreview.source === 'text'
                    ? 'manueller Text'
                    : resolvePreview.source === 'local'
                      ? 'lokale Fassung'
                      : resolvePreview.source === 'remote'
                        ? 'fremde Fassung'
                        : 'Datei löschen'}{' '}
                  ·{' '}
                  {resolvePreview.action === 'delete' ? 'Datei wird gelöscht' : 'wird vorgemerkt'}
                  {resolvePreview.size ? ` · ${resolvePreview.size} Bytes` : ''}
                  {resolvePreview.version
                    ? ` · Version ${resolvePreview.version.slice(0, 7)}`
                    : ''}
                </small>
                {resolvePreview.action === 'delete' ? (
                  <small className="warnText">
                    Die Datei wird aus dem Arbeitsbaum gelöscht und die Löschung vorgemerkt.
                  </small>
                ) : resolvePreview.binary ? (
                  <small>Binärdatei · keine Textvorschau</small>
                ) : (
                  <pre className="patch" aria-label="Auflösung Vorschau">
                    {resolvePreview.text || ' '}
                  </pre>
                )}
                <div className="bar">
                  <button
                    className="primary"
                    disabled={busy || !writable}
                    onClick={() => void run(resolveConflict)}
                  >
                    Auflösung vormerken
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setResolvePreview(undefined)
                      warn('')
                    }}
                  >
                    Abbrechen
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
