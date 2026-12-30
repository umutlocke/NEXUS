import type { EditorDraft } from '../shared/editor'
import type { EditorTab } from '../shared/editor-tabs'
import { isDirty } from '../shared/editor-tabs'
import { diffLines, inlineParts, type DiffHunk } from '../shared/editor-diff'
import { normalizeNewlines } from '../shared/editor-text'
import type { Source } from '../shared/project'

export function EditorTabStrip({
  tabs,
  active,
  closedCount,
  onSelect,
  onClose,
  onRestore,
  onReload,
}: {
  tabs: EditorTab[]
  active: string
  closedCount: number
  onSelect: (path: string) => void
  onClose: (path: string) => void
  onRestore: () => void
  onReload: (path: string) => void
}) {
  return (
    <div className="editorTabStrip" role="tablist" aria-label="Geöffnete Dateien">
      {tabs.map((tab) => {
        const name = tab.path.split('/').pop() || tab.path
        const dirty = isDirty(tab)
        return (
          <div
            key={tab.path}
            className={'editorTab' + (tab.path === active ? ' active' : '')}
            role="presentation"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab.path === active}
              title={tab.path}
              className="editorTabSelect"
              onClick={() => onSelect(tab.path)}
              onDoubleClick={() => onReload(tab.path)}
            >
              {dirty && (
                <span className="dirtyDot" title="Ungespeichert" aria-label="Ungespeichert">
                  ●
                </span>
              )}
              {name}
            </button>
            <button
              type="button"
              className="editorTabClose"
              aria-label={'Tab schließen: ' + tab.path}
              title="Tab schließen (Strg+W)"
              onClick={() => onClose(tab.path)}
            >
              ×
            </button>
          </div>
        )
      })}
      <button
        type="button"
        className="restoreTab"
        aria-label="Geschlossenen Tab wiederherstellen"
        title="Geschlossenen Tab wiederherstellen"
        disabled={closedCount === 0}
        onClick={onRestore}
      >
        ↶ Tab
      </button>
    </div>
  )
}

export function FindBar({
  replace,
  query,
  replacement,
  caseSensitive,
  wholeWord,
  matchIndex,
  matchCount,
  onQuery,
  onReplacement,
  onCase,
  onWord,
  onPrev,
  onNext,
  onReplace,
  onReplaceAll,
  onClose,
}: {
  replace: boolean
  query: string
  replacement: string
  caseSensitive: boolean
  wholeWord: boolean
  matchIndex: number
  matchCount: number
  onQuery: (value: string) => void
  onReplacement: (value: string) => void
  onCase: (value: boolean) => void
  onWord: (value: boolean) => void
  onPrev: () => void
  onNext: () => void
  onReplace: () => void
  onReplaceAll: () => void
  onClose: () => void
}) {
  return (
    <div className="editorFind" role="search" aria-label="Suchen und Ersetzen">
      <input
        aria-label="Suchbegriff"
        placeholder="Suchen"
        value={query}
        autoFocus
        spellCheck={false}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (e.shiftKey) onPrev()
            else onNext()
          }
          if (e.key === 'Escape') {
            e.preventDefault()
            onClose()
          }
        }}
      />
      <span className="findCount" role="status">
        {matchCount ? matchIndex + 1 + ' / ' + matchCount : query ? '0 Treffer' : ''}
      </span>
      <button type="button" aria-label="Vorheriger Treffer" onClick={onPrev} disabled={!matchCount}>
        ↑
      </button>
      <button type="button" aria-label="Nächster Treffer" onClick={onNext} disabled={!matchCount}>
        ↓
      </button>
      <label>
        <input type="checkbox" checked={caseSensitive} onChange={(e) => onCase(e.target.checked)} />
        Groß/klein
      </label>
      <label>
        <input type="checkbox" checked={wholeWord} onChange={(e) => onWord(e.target.checked)} />
        Ganzes Wort
      </label>
      {replace && (
        <>
          <input
            aria-label="Ersetzen durch"
            placeholder="Ersetzen durch"
            value={replacement}
            spellCheck={false}
            onChange={(e) => onReplacement(e.target.value)}
          />
          <button type="button" onClick={onReplace} disabled={!matchCount}>
            Ersetzen
          </button>
          <button type="button" onClick={onReplaceAll} disabled={!matchCount}>
            Alle ersetzen
          </button>
        </>
      )}
      <button type="button" aria-label="Suche schließen" onClick={onClose}>
        ×
      </button>
    </div>
  )
}

function HunkLines({ hunk }: { hunk: DiffHunk }) {
  const pairs = Math.max(hunk.removed.length, hunk.added.length)
  const lines = []
  for (let i = 0; i < hunk.removed.length; i++) {
    lines.push(
      <div className="diffLine del" key={'del' + i}>
        <span className="diffNo">{hunk.oldStart + i + 1}</span>
        <span className="diffSign">−</span>
        <span>{hunk.removed[i]}</span>
      </div>,
    )
  }
  for (let i = 0; i < hunk.added.length; i++) {
    lines.push(
      <div className="diffLine add" key={'add' + i}>
        <span className="diffNo">{hunk.newStart + i + 1}</span>
        <span className="diffSign">+</span>
        <span>{hunk.added[i]}</span>
      </div>,
    )
  }
  if (pairs > 0 && hunk.removed.length === 1 && hunk.added.length === 1) {
    const parts = inlineParts(hunk.removed[0], hunk.added[0])
    return (
      <div className="diffLines">
        <div className="diffLine del">
          <span className="diffNo">{hunk.oldStart + 1}</span>
          <span className="diffSign">−</span>
          <span>
            {parts.before.map((part, i) => (
              <span key={i} className={part.changed ? 'inlineChanged' : ''}>
                {part.text}
              </span>
            ))}
          </span>
        </div>
        <div className="diffLine add">
          <span className="diffNo">{hunk.newStart + 1}</span>
          <span className="diffSign">+</span>
          <span>
            {parts.after.map((part, i) => (
              <span key={i} className={part.changed ? 'inlineChanged' : ''}>
                {part.text}
              </span>
            ))}
          </span>
        </div>
      </div>
    )
  }
  return <div className="diffLines">{lines}</div>
}

export function DiffPanel({
  tab,
  hunks,
  rejected,
  onToggle,
  onApply,
  onBack,
  busy,
}: {
  tab: EditorTab
  hunks: DiffHunk[]
  rejected: Set<number>
  onToggle: (index: number) => void
  onApply: () => void
  onBack: () => void
  busy: boolean
}) {
  const kept = hunks.length - rejected.size
  return (
    <div className="editorDiff" aria-label="Änderungsvergleich">
      <h4>
        Änderungen · {tab.path} · {hunks.length} {hunks.length === 1 ? 'Block' : 'Blöcke'}
      </h4>
      {hunks.length === 0 && <p>Keine Textänderung.</p>}
      {hunks.map((hunk) => {
        const checked = !rejected.has(hunk.index)
        return (
          <section key={hunk.index} className="diffHunk">
            <div className="diffHead">
              <label>
                <input
                  type="checkbox"
                  aria-label={'Änderung ' + (hunk.index + 1) + ' übernehmen'}
                  checked={checked}
                  onChange={() => onToggle(hunk.index)}
                />
                {checked ? 'Übernehmen' : 'Verwerfen'}
              </label>
              <span>
                alt {hunk.oldStart + 1}–{hunk.oldEnd || hunk.oldStart} · neu {hunk.newStart + 1}–
                {hunk.newEnd || hunk.newStart}
              </span>
            </div>
            <HunkLines hunk={hunk} />
          </section>
        )
      })}
      <div className="bar">
        <button
          type="button"
          className="primary"
          disabled={busy || hunks.length === 0}
          onClick={onApply}
        >
          Auswahl anwenden ({kept})
        </button>
        <button type="button" onClick={onBack} disabled={busy}>
          Weiter bearbeiten
        </button>
      </div>
      <small>
        Nicht ausgewählte Blöcke werden auf den gespeicherten Stand zurückgesetzt. Erst „Änderungen
        speichern“ schreibt die Datei.
      </small>
    </div>
  )
}

export function ConflictPanel({
  path,
  baseRaw,
  draft,
  external,
  busy,
  onLoadExternal,
  onKeepDraft,
  onBack,
}: {
  path: string
  baseRaw: string
  draft: string
  external: Source
  busy: boolean
  onLoadExternal: () => void
  onKeepDraft: () => void
  onBack: () => void
}) {
  const hunks = diffLines(baseRaw, external.text).hunks
  return (
    <div className="editorConflict" role="alert" aria-label="Konflikt vor dem Speichern">
      <h4>Externe Änderung erkannt · {path}</h4>
      <small>
        Die Datei wurde außerhalb des Editors geändert. Der Entwurf wird nicht automatisch
        gespeichert und die fremde Änderung nicht automatisch überschrieben. Bitte bewusst wählen.
      </small>
      {hunks.length === 0 ? (
        <small>
          Die externe Fassung hat keinen sichtbaren Textunterschied zum geladenen Stand.
        </small>
      ) : (
        hunks.map((hunk) => (
          <section key={hunk.index} className="diffHunk">
            <div className="diffHead">
              <span>
                Fremde Änderung {hunk.index + 1}: alt {hunk.oldStart + 1}–
                {hunk.oldEnd || hunk.oldStart} · neu {hunk.newStart + 1}–
                {hunk.newEnd || hunk.newStart}
              </span>
            </div>
            <HunkLines hunk={hunk} />
          </section>
        ))
      )}
      <div className="bar">
        <button type="button" className="primary" disabled={busy} onClick={onLoadExternal}>
          Externe Fassung laden
        </button>
        <button type="button" disabled={busy} onClick={onKeepDraft}>
          Meinen Entwurf trotzdem speichern
        </button>
        <button type="button" disabled={busy} onClick={onBack}>
          Weiter bearbeiten
        </button>
      </div>
      <small>
        „Externe Fassung laden“ ersetzt den Entwurf. „Meinen Entwurf trotzdem speichern“
        überschreibt die fremde Änderung erst nach ausdrücklicher Bestätigung. Der Entwurf bleibt in
        beiden Fällen zunächst als lokaler Entwurf gesichert.
      </small>
    </div>
  )
}

export function ComparePreview({ before, after }: { before: string; after: string }) {
  return (
    <div className="changes">
      {[before, after].map((text, index) => (
        <div key={index}>
          <strong>{index ? 'Vorschlag' : 'Original'}</strong>
          <pre>{normalizeNewlines(text)}</pre>
        </div>
      ))}
    </div>
  )
}

export function DraftRecovery({
  drafts,
  onRestore,
  onDismiss,
}: {
  drafts: EditorDraft[]
  onRestore: (draft: EditorDraft) => void
  onDismiss: (draft: EditorDraft) => void
}) {
  if (!drafts.length) return null
  return (
    <div className="editorRecovery" role="status">
      <b>
        {drafts.length} {drafts.length === 1 ? 'ungesicherter Entwurf' : 'ungesicherte Entwürfe'}{' '}
        gefunden
      </b>
      {drafts.map((draft) => (
        <span key={draft.path}>
          <button type="button" onClick={() => onRestore(draft)}>
            {draft.path} wiederherstellen
          </button>
          <button
            type="button"
            aria-label={'Entwurf verwerfen: ' + draft.path}
            onClick={() => onDismiss(draft)}
          >
            ×
          </button>
        </span>
      ))}
    </div>
  )
}
