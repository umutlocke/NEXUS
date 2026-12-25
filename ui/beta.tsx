import { useEffect, useRef, useState } from 'react'
import { ClipboardCheck, Download, X, LockKeyhole, ArrowLeft } from 'lucide-react'
import {
  checks,
  choices,
  countChecks,
  identify,
  readChecks,
  report,
  type Build,
  type Check,
  type Result,
  type Results,
} from '../shared/beta'
import './beta.css'
import { BetaCompare } from './beta-compare'

export function Beta({ build, close }: { build: Build; close: () => void }) {
  const key = 'nexus.beta.v1.' + identify(build)
  const modal = useRef<HTMLDialogElement>(null)
  const [preview, show] = useState(false)
  const [comparing, compare] = useState(false)
  const [state, set] = useState<{ saved: Results; warning: string }>(() => {
    try {
      return { saved: readChecks(localStorage.getItem(key)), warning: '' }
    } catch {
      return {
        saved: {},
        warning: 'Testliste nicht lesbar. Die nächste Bewertung beginnt eine neue Liste.',
      }
    }
  })
  useEffect(() => {
    modal.current?.showModal()
  }, [])
  const counts = countChecks(state.saved)
  const evaluated = checks.length - counts.Offen
  const text = report(build, state.saved)
  function change(id: Check, result: Result) {
    const saved = { ...state.saved, [id]: result }
    try {
      localStorage.setItem(key, JSON.stringify(saved))
      set({ saved, warning: '' })
    } catch {
      set({
        saved,
        warning: 'Lokal nicht gespeichert. Bitte den Bericht vor dem Schließen herunterladen.',
      })
    }
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    a.download = 'NEXUS-Betatest.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }
  return (
    <dialog className="betaPanel" ref={modal} aria-labelledby="beta-title" onClose={close}>
      <div className="betaTop">
        <ClipboardCheck aria-hidden="true" />
        <div>
          <h2 id="beta-title">
            {comparing ? 'Berichte vergleichen' : preview ? 'Bericht prüfen' : 'Beta-Test'}
          </h2>
          <small>{identify(build)}</small>
        </div>
        <button aria-label="Beta-Test schließen" onClick={() => modal.current?.close()}>
          <X />
        </button>
      </div>
      {state.warning && <p role="alert">{state.warning}</p>}
      {comparing ? (
        <BetaCompare text={text} back={() => compare(false)} />
      ) : (
        <>
          {preview ? (
            <div className="betaBody">
              <p>
                Diese Vorschau entspricht der Markdown-Datei. Du entscheidest, mit wem du sie
                teilst.
              </p>
              <pre>{text}</pre>
            </div>
          ) : (
            <>
              <div className="betaMeter">
                <div aria-live="polite">
                  <b>
                    {evaluated} von {checks.length} bewertet
                  </b>
                  <span>{counts.Bestanden} bestanden</span>
                  <span>{counts.Fehler} Fehler</span>
                  <span>{counts.Blockiert} blockiert</span>
                </div>
                <div className="betaSegments" aria-hidden="true">
                  {checks.map(([id]) => (
                    <i key={id} data-result={state.saved[id]} />
                  ))}
                </div>
              </div>
              <div className="betaBody">
                <p>
                  Teste mit Beispieldaten. Wähle „Blockiert“, wenn eine Voraussetzung fehlt. Deine
                  Bewertungen bleiben auf diesem Rechner.
                </p>
                {[false, true].map((online) => (
                  <div key={String(online)}>
                    <h3>
                      {online
                        ? 'Mit Modellaufrufen · kann Kontingent verbrauchen'
                        : 'Ohne Modellaufrufe'}
                    </h3>
                    {checks
                      .filter((row) => !!row[3] === online)
                      .map(([id, title, help]) => (
                        <label key={id}>
                          <div>
                            <b>{title}</b>
                            <small>{help}</small>
                          </div>
                          <select
                            aria-label={title}
                            value={state.saved[id] ?? 'Offen'}
                            data-result={state.saved[id]}
                            onChange={(e) => change(id, e.target.value as Result)}
                          >
                            {choices.map((option) => (
                              <option key={option}>{option}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="betaBottom">
            {preview ? (
              <button onClick={() => show(false)}>
                <ArrowLeft />
                Zur Testliste
              </button>
            ) : (
              <small>
                <LockKeyhole size={14} /> Nur lokal
              </small>
            )}
            {!preview && <button onClick={() => compare(true)}>Berichte vergleichen</button>}
            {preview ? (
              <button className="primary" onClick={download}>
                <Download />
                Bericht speichern
              </button>
            ) : (
              <button className="primary" onClick={() => show(true)}>
                Bericht ansehen
              </button>
            )}
          </div>
        </>
      )}
    </dialog>
  )
}
