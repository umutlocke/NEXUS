import { useRef, useState } from 'react'
import { ArrowLeft, FileUp, Columns2, Download, FilePenLine } from 'lucide-react'
import { identify, type Check } from '../shared/beta'
import { issueDraft, summary } from '../shared/beta-followup'
import { saveMarkdown } from './beta-download'
import {
  compareReports,
  parseReport,
  readReport,
  type TestReport,
  type Comparison,
} from '../shared/beta-compare'
import './beta-compare.css'

type Side = 'A' | 'B'
type Slot = { source: 'Datei' | 'Lokal'; value?: TestReport; error?: string }
function fromLocal(text: string): Slot {
  try {
    return { source: 'Lokal', value: parseReport(text) }
  } catch {
    return { source: 'Lokal', error: 'Keine passende lokale Version. Bitte Bericht A laden.' }
  }
}
function Source({
  side,
  slot,
  update,
  local,
}: {
  side: Side
  slot: Slot
  update: (slot: Slot) => void
  local?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, wait] = useState(false)
  async function load(file: File) {
    wait(true)
    update({ source: 'Datei' })
    try {
      update({ source: 'Datei', value: await readReport(file) })
    } catch (e) {
      update({ source: 'Datei', error: e instanceof Error ? e.message : 'Dateifehler' })
    } finally {
      wait(false)
    }
  }
  return (
    <div className="betaSource">
      <b>
        Bericht {side} {slot.value && <span>{slot.source}</span>}
      </b>
      <small>
        {busy
          ? 'Wird geladen …'
          : slot.value
            ? identify(slot.value.build)
            : 'Markdown aus NEXUS · bis 16 KiB'}
      </small>
      <input
        hidden
        ref={input}
        type="file"
        accept=".md,text/markdown"
        aria-label={'Datei ' + side}
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void load(file)
        }}
      />
      <div>
        <button onClick={() => input.current?.click()} disabled={busy}>
          <FileUp />
          Bericht {side} laden
        </button>
        {local && slot.source !== 'Lokal' && (
          <button disabled={busy} onClick={() => update(fromLocal(local))}>
            Lokale Liste
          </button>
        )}
      </div>
    </div>
  )
}
export function BetaCompare({ text, back }: { text: string; back: () => void }) {
  const [preview, show] = useState<Check | 'summary'>()
  const [a, setA] = useState(() => fromLocal(text))
  const [b, setB] = useState<Slot>({ source: 'Datei' })
  const [filter, select] = useState<'all' | 'different' | 'issues'>('all')
  let comparison: Comparison | undefined,
    error = a.error || b.error
  if (a.value && b.value) {
    try {
      comparison = compareReports(a.value, b.value)
    } catch (e) {
      error = e instanceof Error ? e.message : 'Vergleich nicht möglich.'
    }
  }
  if (preview && comparison) {
    const all = preview === 'summary'
    const markdown = all ? summary(comparison) : issueDraft(comparison, preview)
    const file = all ? 'NEXUS-Vergleich.md' : 'NEXUS-Entwurf-' + preview + '.md'
    return (
      <>
        <div key="preview" className="betaBody">
          <p>
            {all
              ? 'Der Prüfplan umfasst alle elf Punkte, unabhängig vom ausgewählten Filter.'
              : 'Entwurf für ein GitHub-Issue. Ergänze vor dem Teilen die Platzhalter mit einem anonymen Beispiel. Es wird nichts veröffentlicht.'}
          </p>
          <pre>{markdown}</pre>
        </div>
        <div className="betaBottom">
          <button onClick={() => show(undefined)}>
            <ArrowLeft />
            Zum Vergleich
          </button>
          <button className="primary" onClick={() => saveMarkdown(markdown, file)}>
            <Download />
            {all ? 'Prüfplan speichern' : 'Entwurf speichern'}
          </button>
        </div>
      </>
    )
  }
  const rows = comparison?.rows.filter(
    (row) =>
      filter === 'all' ||
      (filter === 'different'
        ? row.different
        : row.group === 'Fehler' || row.group === 'Blockiert'),
  )
  return (
    <>
      <div className="betaBody compareBody">
        <div className="betaSources">
          <Source
            side="A"
            slot={a}
            local={text}
            update={(slot) => {
              setA(slot)
              select('all')
            }}
          />
          <Source
            side="B"
            slot={b}
            update={(slot) => {
              setB(slot)
              select('all')
            }}
          />
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : comparison ? (
          <div className="betaResults">
            {comparison.identical && (
              <p role="status">
                Beide Berichte sind identisch. Prüfe, ob sie von zwei Rechnern stammen.
              </p>
            )}
            <div className="betaFilters">
              <button aria-pressed={filter === 'all'} onClick={() => select('all')}>
                Alle · {comparison.rows.length}
              </button>
              <button aria-pressed={filter === 'different'} onClick={() => select('different')}>
                Abweichungen · {comparison.differences}
              </button>
              <button aria-pressed={filter === 'issues'} onClick={() => select('issues')}>
                Fehler und Blockaden ·{' '}
                {
                  comparison.rows.filter((r) => r.group === 'Fehler' || r.group === 'Blockiert')
                    .length
                }
              </button>
            </div>
            {rows?.length ? (
              <table aria-label="Vergleich der Prüfpunkte">
                <thead>
                  <tr>
                    <th>Prüfpunkt</th>
                    <th>Bericht A</th>
                    <th>Bericht B</th>
                    <th>Gegenprobe</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">{row.title}</th>
                      <td data-result={row.left}>{row.left}</td>
                      <td data-result={row.right}>{row.right}</td>
                      <td>
                        {row.group === 'Fehler' || row.group === 'Blockiert' ? (
                          <button
                            className="makeDraft"
                            aria-label={'Entwurf für ' + row.title}
                            onClick={() => show(row.id)}
                          >
                            <FilePenLine />
                            Entwurf
                          </button>
                        ) : row.group === 'Offen' ? (
                          'Ausstehend'
                        ) : (
                          'Erledigt'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p role="status">Keine Treffer für diesen Filter.</p>
            )}
          </div>
        ) : (
          <div className="betaEmpty">
            <Columns2 />
            <h3>Zwei Testlisten vergleichen</h3>
            <p>
              Lade für B den Bericht vom zweiten Rechner. Für einen früheren Test kannst du auch A
              durch eine Datei ersetzen. Beide Berichte müssen dieselbe Version und Startart haben.
            </p>
          </div>
        )}
      </div>
      <div className="betaBottom">
        <button onClick={back}>
          <ArrowLeft />
          Zur Testliste
        </button>
        <small aria-live="polite">
          {comparison
            ? comparison.rows.filter((r) => r.group === 'Bestanden').length +
              ' von ' +
              comparison.rows.length +
              ' gemeinsam bestanden'
            : 'Die lokale Liste bleibt unverändert.'}
        </small>
        {comparison && (
          <button className="primary" onClick={() => show('summary')}>
            Prüfplan ansehen
          </button>
        )}
      </div>
    </>
  )
}
