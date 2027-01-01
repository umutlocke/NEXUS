import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Download, Upload, X } from 'lucide-react'
import {
  exchangeMaxBytes,
  type ExchangeDecision,
  type ExchangeImportPreview,
  type ExchangeInventory,
  type ExchangePreviewItem,
} from '../shared/exchange'
import './exchange.css'
const api = window.nexus
const date = (ms: number) => new Date(ms).toLocaleString('de-DE')
const keyOf = (item: Pick<ExchangePreviewItem, 'kind' | 'id'>) => item.kind + ':' + item.id
const titleOf = (item: ExchangePreviewItem) =>
  item.kind === 'knowledge' ? item.data.title : item.data.name

function ItemCard({
  item,
  picked,
  choose,
  onPick,
  onChoice,
}: {
  item: ExchangePreviewItem
  picked: boolean
  choose: 'keep' | 'take'
  onPick: (value: boolean) => void
  onChoice: (value: 'keep' | 'take') => void
}) {
  const label =
    item.status === 'new'
      ? 'Neu'
      : item.status === 'duplicate'
        ? item.duplicate === 'content'
          ? 'Duplikat · Inhalt bereits vorhanden'
          : 'Duplikat'
        : 'Konflikt · unterschiedliche Fassung'
  const key = keyOf(item)
  return (
    <div className="exchangeCard" data-status={item.status}>
      <div className="bar">
        <strong>{titleOf(item)}</strong>
        <span className={'exchangeBadge ' + item.status}>{label}</span>
        <div className="spacer" />
        <small>{item.kind === 'knowledge' ? 'Wissen' : 'Skill'} · {item.id}</small>
      </div>
      <div className="exchangeColumns">
        <div className="exchangeSide">
          <b>
            Importiert · v{item.version} · {date(item.updated)}
          </b>
          <small>
            Herkunft: Installation {item.origin.installation}
            {item.origin.project ? ' · Projekt ' + item.origin.project : ''}
          </small>
          <small>Prüfsumme {item.revision.slice(0, 12)}…</small>
          <small>
            {item.kind === 'knowledge'
              ? [item.data.scope, ...item.data.tags.map((tag) => '#' + tag)].join(' · ')
              : item.data.description + ' · ' + item.data.keywords.join(', ')}
          </small>
          <pre aria-label={'Importierte Fassung ' + titleOf(item)}>{item.data.body}</pre>
        </div>
        {item.local && (
          <div className="exchangeSide">
            <b>
              Lokal · v{item.local.version} · {date(item.local.updated)}
            </b>
            <small>
              {item.local.origin
                ? 'Herkunft: Installation ' +
                  item.local.origin.installation +
                  (item.local.origin.project ? ' · Projekt ' + item.local.origin.project : '')
                : 'Herkunft: lokaler Bestand'}
            </small>
            <small>
              {item.local.source === 'built-in'
                ? 'Katalog'
                : item.local.source === 'imported'
                  ? 'Importierter Bestand'
                  : 'Wissensbibliothek'}{' '}
              · Prüfsumme {item.local.revision.slice(0, 12)}…
            </small>
            <pre aria-label={'Lokale Fassung ' + titleOf(item)}>{item.local.data.body}</pre>
          </div>
        )}
      </div>
      {item.status === 'new' && (
        <label className="check">
          <input
            type="checkbox"
            aria-label={titleOf(item) + ' übernehmen'}
            checked={picked}
            onChange={(event) => onPick(event.target.checked)}
          />
          Eintrag übernehmen
        </label>
      )}
      {item.status === 'conflict' && (
        <fieldset className="exchangeChoice">
          <legend>Manuelle Auswahl · {titleOf(item)}</legend>
          <label className="check">
            <input
              type="radio"
              name={'exchange-choice-' + key}
              checked={choose !== 'take'}
              onChange={() => onChoice('keep')}
            />
            Lokale Fassung behalten
          </label>
          <label className="check">
            <input
              type="radio"
              name={'exchange-choice-' + key}
              checked={choose === 'take'}
              onChange={() => onChoice('take')}
            />
            Importierte Fassung übernehmen
            {item.kind === 'knowledge'
              ? ' · als neue lokale Version, Verlauf bleibt'
              : ' · als neue Bestandsversion, Katalog bleibt unverändert'}
          </label>
        </fieldset>
      )}
      {item.status === 'duplicate' && (
        <small>Wird übersprungen. Die vorhandene lokale Fassung bleibt unverändert.</small>
      )}
    </div>
  )
}

export function ExchangePanel({ projectId }: { projectId?: string }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [inventory, setInventory] = useState<ExchangeInventory>()
  const [chosenNotes, setChosenNotes] = useState<string[]>([])
  const [chosenSkills, setChosenSkills] = useState<string[]>([])
  const [exported, setExported] = useState('')
  const [importInput, setImportInput] = useState('')
  const [preview, setPreview] = useState<ExchangeImportPreview>()
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [choice, setChoice] = useState<Record<string, 'keep' | 'take'>>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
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

  async function refresh() {
    setInventory(await api.exchangeInventory())
  }

  useEffect(() => {
    void run(refresh)
  }, [])

  async function makeExport() {
    if (!inventory) return
    const notes = inventory.notes
      .filter((note) => chosenNotes.includes(note.id))
      .map((note) => ({ id: note.id, version: note.version }))
    const skills = inventory.skills
      .filter((skill) => chosenSkills.includes(skill.id))
      .map((skill) => skill.id)
    const text = await api.exchangeExport({
      notes,
      skills,
      ...(projectId ? { projectId } : {}),
    })
    setExported(text)
    setNotice('Paket mit ' + (notes.length + skills.length) + ' Einträgen erstellt.')
  }

  function download() {
    const url = URL.createObjectURL(new Blob([exported], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'NEXUS-Austausch.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  function prepared(next: ExchangeImportPreview) {
    const nextPicked: Record<string, boolean> = {}
    const nextChoice: Record<string, 'keep' | 'take'> = {}
    for (const item of next.items) {
      const key = keyOf(item)
      if (item.status === 'new') nextPicked[key] = true
      if (item.status === 'conflict') nextChoice[key] = 'keep'
    }
    setPreview(next)
    setPicked(nextPicked)
    setChoice(nextChoice)
  }

  async function check(text: string) {
    if (!text.trim()) throw Error('Kein Austauschpaket eingegeben.')
    const next = await api.exchangeImportPreview({
      text,
      ...(projectId ? { projectId } : {}),
    })
    prepared(next)
    setNotice('Vorschau erstellt. Noch nichts übernommen.')
  }

  async function readFile(file: File) {
    if (file.size > exchangeMaxBytes) throw Error('Datei größer als 5 MiB.')
    const text = await file.text()
    setImportInput(text)
    await check(text)
  }

  async function applyImport() {
    if (!preview) return
    const decisions: ExchangeDecision[] = []
    for (const item of preview.items) {
      const key = keyOf(item)
      if (item.status === 'new' && picked[key])
        decisions.push({
          kind: item.kind,
          id: item.id,
          revision: item.revision,
          action: 'import',
        })
      else if (item.status === 'conflict')
        decisions.push({
          kind: item.kind,
          id: item.id,
          revision: item.revision,
          action: choice[key] === 'take' ? 'take' : 'keep',
        })
    }
    const result = await api.exchangeImportApply({
      reference: preview.reference,
      decisions,
      ...(projectId ? { projectId } : {}),
    })
    setNotice(
      'Übernommen: ' +
        (result.knowledgeImported + result.skillsImported) +
        ' neu, ' +
        (result.knowledgeUpdated + result.skillsUpdated) +
        ' aktualisiert, ' +
        result.kept +
        ' lokal behalten, ' +
        result.duplicates +
        ' Duplikate übersprungen.',
    )
    setPreview(undefined)
    setExported('')
    setImportInput('')
    await refresh()
  }

  const selectedCount = chosenNotes.length + chosenSkills.length
  return (
    <div className="exchange">
      {error && (
        <p role="alert" className="warnText">
          {error}
        </p>
      )}
      {notice && <small role="status">{notice}</small>}
      <section>
        <div className="bar">
          <ArrowLeftRight />
          <b>Export</b>
          <div className="spacer" />
          <small>Auswahl · {selectedCount}</small>
        </div>
        <small>
          {projectId
            ? 'Projektbindung über die Manifest-Kennung des geöffneten Projekts.'
            : 'Export ohne Projektbindung.'}{' '}
          Nur ausgewählte Texte; keine Rechte, Chats, Zugangsdaten, Datenbanken oder
          Obsidian-Notizen.
        </small>
        {inventory ? (
          <>
            <details open>
              <summary>Wissenseinträge · {inventory.notes.length}</summary>
              <ul className="exchangeList">
                {inventory.notes.map((note) => (
                  <li key={note.id}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={chosenNotes.includes(note.id)}
                        disabled={busy}
                        onChange={(event) =>
                          setChosenNotes((current) =>
                            event.target.checked
                              ? [...current, note.id]
                              : current.filter((id) => id !== note.id),
                          )
                        }
                      />
                      {note.title} · v{note.version} · {note.scope}
                    </label>
                  </li>
                ))}
              </ul>
              {!inventory.notes.length && <small>Keine aktiven Wissenseinträge.</small>}
            </details>
            <details open>
              <summary>Skills · {inventory.skills.length}</summary>
              <ul className="exchangeList">
                {inventory.skills.map((skill) => (
                  <li key={skill.id}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={chosenSkills.includes(skill.id)}
                        disabled={busy}
                        onChange={(event) =>
                          setChosenSkills((current) =>
                            event.target.checked
                              ? [...current, skill.id]
                              : current.filter((id) => id !== skill.id),
                          )
                        }
                      />
                      {skill.name} · v{skill.version} ·{' '}
                      {skill.source === 'imported'
                        ? 'importiert (' + skill.versions + ' Versionen)'
                        : 'Katalog'}
                    </label>
                    <details>
                      <summary>Inhalt ansehen</summary>
                      <small>{skill.description}</small>
                      <pre>{skill.body}</pre>
                    </details>
                  </li>
                ))}
              </ul>
              {!inventory.skills.length && <small>Keine Skills im Bestand.</small>}
            </details>
          </>
        ) : (
          <small>Bestand wird geladen …</small>
        )}
        <div className="bar">
          <button
            disabled={busy || !inventory || selectedCount === 0}
            onClick={() => void run(makeExport)}
          >
            Export erzeugen
          </button>
          {exported && (
            <button disabled={busy} onClick={download}>
              <Download />
              Als JSON speichern
            </button>
          )}
        </div>
        {exported && (
          <pre className="patch" aria-label="Austausch-Vorschau">
            {exported}
          </pre>
        )}
      </section>
      <section>
        <div className="bar">
          <Upload />
          <b>Import</b>
        </div>
        <small>
          Vorschau vor der Übernahme. Duplikate werden übersprungen; bei Konflikten entscheidest du
          zwischen lokaler und importierter Fassung. Importierte Anweisungen werden nicht
          automatisch ausgeführt.
        </small>
        <input
          hidden
          ref={fileInput}
          type="file"
          accept=".json"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void run(() => readFile(file))
          }}
        />
        <div className="bar">
          <button disabled={busy} onClick={() => fileInput.current?.click()}>
            Datei wählen
          </button>
        </div>
        <label>
          Paket einfügen
          <textarea
            aria-label="Austauschpaket einfügen"
            value={importInput}
            disabled={busy}
            spellCheck={false}
            placeholder="Inhalt von NEXUS-Austausch.json"
            onChange={(event) => setImportInput(event.target.value)}
          />
        </label>
        <div className="bar">
          <button
            disabled={busy || !importInput.trim()}
            onClick={() => void run(() => check(importInput))}
          >
            Import prüfen
          </button>
        </div>
        {preview && (
          <div className="exchangePreview">
            <div className="stageInfo">
              <b>
                Vorschau · {preview.items.length} Einträge · {preview.counts.new} neu ·{' '}
                {preview.counts.duplicate} Duplikate · {preview.counts.conflict} Konflikte
              </b>
              <small>Exportiert am {date(preview.exportedAt)}</small>
              {preview.project.origin ? (
                <small>
                  Projektbindung: {preview.project.origin}
                  {preview.project.checked
                    ? preview.project.match
                      ? ' · passt zur Manifest-Kennung'
                      : ' · passt nicht zur Manifest-Kennung des Projekts'
                    : ' · Ziel nicht geprüft'}
                </small>
              ) : (
                <small>Ohne Projektbindung.</small>
              )}
              {preview.project.blocked && (
                <small className="warnText">
                  Paket gehört zu einem anderen Projekt oder das Zielprojekt hat keine passende
                  Manifest-Kennung. Zuerst Manifest übernehmen oder ohne Projektbezug importieren.
                </small>
              )}
            </div>
            {preview.items.map((item) => {
              const key = keyOf(item)
              return (
                <ItemCard
                  key={key}
                  item={item}
                  picked={!!picked[key]}
                  choose={choice[key] ?? 'keep'}
                  onPick={(value) => setPicked((current) => ({ ...current, [key]: value }))}
                  onChoice={(value) => setChoice((current) => ({ ...current, [key]: value }))}
                />
              )
            })}
            <div className="bar">
              <button
                className="primary"
                disabled={busy || preview.project.blocked}
                onClick={() => void run(applyImport)}
              >
                Auswahl übernehmen
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

export function ExchangeDialog({ close, projectId }: { close: () => void; projectId?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog
      className="manual exchangeDialog"
      ref={ref}
      aria-label="Wissen und Skills austauschen"
      onClose={close}
    >
      <div className="bar">
        <h2>Wissen und Skills austauschen</h2>
        <div className="spacer" />
        <button title="Austausch schließen" onClick={close}>
          <X />
        </button>
      </div>
      <ExchangePanel projectId={projectId} />
    </dialog>
  )
}
