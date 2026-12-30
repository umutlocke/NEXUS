import { useEffect, useState } from 'react'
import { FileJson } from 'lucide-react'
import {
  manifestFile,
  manifestVersion,
  type ManifestExportPreview,
  type ManifestImportPreview,
} from '../shared/manifest'
const api = window.nexus

export function ManifestTab({ id, writable }: { id: string; writable: boolean }) {
  const [stableId, setStableId] = useState<string | null>(null)
  const [filePresent, setFilePresent] = useState(false)
  const [fileError, setFileError] = useState('')
  const [preview, setPreview] = useState<ManifestImportPreview>()
  const [pasteText, setPasteText] = useState('')
  const [exportName, setExportName] = useState('')
  const [exportPreview, setExportPreview] = useState<ManifestExportPreview>()
  const [ackExport, setAckExport] = useState(false)
  const [ackImport, setAckImport] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function load() {
    const status = await api.manifestStatus(id)
    setStableId(status.stableId)
    setFilePresent(status.manifestFile)
    setExportPreview(undefined)
    setAckExport(false)
    setAckImport(false)
    if (!status.manifestFile) {
      setPreview(undefined)
      setFileError('')
      return
    }
    try {
      setPreview(await api.manifestImportPreview({ id }))
      setFileError('')
    } catch (e) {
      setPreview(undefined)
      setFileError((e as Error).message)
    }
  }

  useEffect(() => {
    void run(load)
  }, [id])

  async function checkExport() {
    const name = exportName.trim()
    const next = await api.manifestExportPreview(name ? { id, name } : { id })
    setExportPreview(next)
    setAckExport(false)
    setNotice('')
  }

  async function writeExport() {
    if (!exportPreview || !writable || !ackExport) return
    const result = await api.manifestExport({ id, reference: exportPreview.reference })
    await load()
    setNotice('Manifest geschrieben · Kennung ' + result.stableId)
  }

  async function checkPaste() {
    if (!pasteText.trim()) throw Error('Kein Manifest eingegeben.')
    const next = await api.manifestImportPreview({ id, text: pasteText })
    setPreview(next)
    setAckImport(false)
    setNotice('')
  }

  async function checkFile() {
    const next = await api.manifestImportPreview({ id })
    setPreview(next)
    setFileError('')
    setAckImport(false)
    setNotice('')
  }

  async function applyImport() {
    if (!preview || preview.bound || preview.conflict || preview.duplicate || !ackImport) return
    const result = await api.manifestImport({ id, reference: preview.reference })
    const text = result.changed
      ? 'Kennung übernommen · ' + result.stableId
      : 'Kennung war bereits übernommen · ' + result.stableId
    await load()
    setNotice(text)
  }

  const importCard = (item: ManifestImportPreview, key: string) => (
    <div className="stageInfo" key={key + item.reference}>
      <b>
        {item.manifest.name} · {item.manifest.id}
      </b>
      <small>
        Quelle: {item.source === 'file' ? manifestFile : 'Eingabe'} · Version {item.manifest.version}{' '}
        · {item.differences.manifest} Pfade im Manifest · {item.differences.local} Dateien im Projekt ·{' '}
        {item.differences.common} gemeinsam
      </small>
      {item.bound && <small>Kennung ist bereits übernommen.</small>}
      {item.duplicate && (
        <small className="warnText">Kennung ist bereits einem anderen Projekt zugeordnet.</small>
      )}
      {item.conflict && <small className="warnText">Projekt hat bereits eine andere Kennung.</small>}
      {item.differences.missing.length > 0 && (
        <small>Fehlt im Projekt: {item.differences.missing.join(', ')}</small>
      )}
      {item.differences.extra.length > 0 && (
        <small>Zusätzlich im Projekt: {item.differences.extra.join(', ')}</small>
      )}
      {!item.bound && !item.conflict && !item.duplicate && (
        <div className="confirm">
          <label className="check">
            <input
              type="checkbox"
              aria-label="Übernahme bestätigen"
              checked={ackImport}
              disabled={busy}
              onChange={(e) => setAckImport(e.target.checked)}
            />
            Inhalt und Unterschiede geprüft, Kennung übernehmen
          </label>
          <button
            className="primary"
            disabled={busy || !ackImport}
            onClick={() => void run(applyImport)}
          >
            Kennung übernehmen
          </button>
        </div>
      )}
    </div>
  )

  return (
    <div className="git manifest">
      {error && <p role="alert">{error}</p>}
      <section>
        <div className="bar">
          <FileJson />
          <b>Projektmanifest</b>
        </div>
        <small>
          Version {manifestVersion} · Datei {manifestFile} · relative Pfade, keine Zugangsdaten,
          keine Rechte.
        </small>
        <div className="stageInfo">
          <span>Stabile Kennung: {stableId ?? 'Noch keine Kennung'}</span>
          <span>
            Manifestdatei: {filePresent ? manifestFile + ' gefunden' : 'nicht vorhanden'}
          </span>
        </div>
      </section>
      <section>
        <small>Export</small>
        <div className="commit">
          <label>
            Projektname
            <input
              aria-label="Projektname"
              value={exportName}
              maxLength={80}
              disabled={busy}
              placeholder="Standard: Manifestname oder Ordnername"
              onChange={(e) => setExportName(e.target.value)}
            />
          </label>
          <div className="bar">
            <button disabled={busy} onClick={() => void run(checkExport)}>
              Export prüfen
            </button>
          </div>
        </div>
        {exportPreview && (
          <div className="stageInfo">
            <b>
              Vorschau · {exportPreview.manifest.name} · {exportPreview.manifest.paths.length} Pfade
              · Kennung {exportPreview.manifest.id}
            </b>
            <small>
              Ziel: {exportPreview.target}
              {exportPreview.changed
                ? exportPreview.exists
                  ? ' · wird ersetzt'
                  : ' · wird neu angelegt'
                : ' · unverändert'}
            </small>
            <pre className="patch" aria-label="Manifest-Vorschau">
              {exportPreview.text}
            </pre>
            {!writable && (
              <small className="warnText">
                Schreibgeschützt: Zum Schreiben zuerst „Bearbeiten erlauben“.
              </small>
            )}
            <div className="confirm">
              <label className="check">
                <input
                  type="checkbox"
                  aria-label="Schreiben bestätigen"
                  checked={ackExport}
                  disabled={busy}
                  onChange={(e) => setAckExport(e.target.checked)}
                />
                Vollständigen Inhalt geprüft, Manifest schreiben
              </label>
              <button
                className="primary"
                disabled={busy || !writable || !ackExport}
                onClick={() => void run(writeExport)}
              >
                Manifest schreiben
              </button>
            </div>
          </div>
        )}
      </section>
      <section>
        <small>Import</small>
        <small>
          {filePresent
            ? 'Manifest im Projektordner gefunden. Lesen und Vergleichen ändert nichts.'
            : 'Kein Manifest im Projektordner.'}
        </small>
        {fileError && (
          <small className="warnText">Manifestdatei nicht lesbar: {fileError}</small>
        )}
        {preview && preview.source === 'file' && importCard(preview, 'datei')}
        <div className="commit">
          <label>
            Manifest einfügen
            <textarea
              aria-label="Manifest einfügen"
              value={pasteText}
              disabled={busy}
              spellCheck={false}
              placeholder="Inhalt der Datei nexus.project.json"
              onChange={(e) => setPasteText(e.target.value)}
            />
          </label>
          <div className="bar">
            <button
              disabled={busy || !pasteText.trim()}
              onClick={() => void run(checkPaste)}
            >
              Eingabe prüfen
            </button>
            {filePresent && (
              <button disabled={busy} onClick={() => void run(checkFile)}>
                Datei erneut prüfen
              </button>
            )}
          </div>
        </div>
        {preview && preview.source === 'text' && importCard(preview, 'eingabe')}
      </section>
      {notice && <small role="status">{notice}</small>}
    </div>
  )
}
