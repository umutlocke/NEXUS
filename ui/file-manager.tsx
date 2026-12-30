import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { Folder, FileCode2, RefreshCw, ArrowUp, Undo2 } from 'lucide-react'
import type {
  FileEntry,
  FileKind,
  FileListing,
  FileOperationResult,
  FileOpRecord,
  FilePreview,
  FilePreviewInput,
} from '../shared/file-ops'
import './file-manager.css'

const api = window.nexus
const actionLabel: Record<FilePreview['action'], string> = {
  create: 'Erstellen',
  move: 'Verschieben',
  copy: 'Kopieren',
  duplicate: 'Duplizieren',
  delete: 'Löschen',
}

type Pending = {
  preview: FilePreview
  apply: (token: string) => Promise<FileOperationResult>
}

type EditDialog =
  | { kind: 'create'; entryKind: FileKind; target: string }
  | { kind: 'rename' | 'move' | 'copy'; path: string; target: string }

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Dateioperation fehlgeschlagen.'

const parentOf = (path: string) => path.split('/').slice(0, -1).join('/')
const baseName = (path: string) => path.split('/').pop() ?? path

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1).replace('.', ',') + ' KiB'
  if (bytes < 1024 * 1024 * 1024)
    return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MiB'
  return (bytes / (1024 * 1024 * 1024)).toFixed(1).replace('.', ',') + ' GiB'
}

const dateFormat = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})
const formatDate = (value: number) => dateFormat.format(new Date(value))

export function FileManager({
  id,
  writable,
  onOpenFile,
  onChanged,
}: {
  id: string
  writable: boolean
  onOpenFile?: (path: string) => void
  onChanged?: () => void
}) {
  const [listing, setListing] = useState<FileListing>()
  const [path, setPath] = useState('')
  const [history, setHistory] = useState<FileOpRecord[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'name' | 'size' | 'date'>('name')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [queue, setQueue] = useState<Pending[]>([])
  const [dialog, setDialog] = useState<EditDialog | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; path: string } | null>(null)
  const [dragOver, setDragOver] = useState('')
  const busyRef = useRef(false)

  async function perform(fn: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function load(where: string, keep = false) {
    let result: FileListing
    try {
      result = await api.fileList({ id, path: where })
    } catch (e) {
      if (!where) throw e
      result = await api.fileList({ id, path: '' })
    }
    setListing(result)
    setPath(result.path)
    if (!keep) {
      setSelected(new Set())
      setQuery('')
    } else {
      setSelected(
        (prev) =>
          new Set([...prev].filter((p) => result.entries.some((entry) => entry.path === p))),
      )
    }
    try {
      setHistory(await api.fileHistory({ id }))
    } catch (e) {
      setError(errorText(e))
    }
  }

  useEffect(() => {
    void perform(async () => {
      await load('')
    })
  }, [])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('keydown', key)
    }
  }, [menu])

  const entries = listing?.entries ?? []
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = entries.filter((entry) => !needle || entry.name.toLowerCase().includes(needle))
    return [...filtered].sort((a, b) => {
      if (sort === 'size') return b.size - a.size || a.name.localeCompare(b.name, 'de')
      if (sort === 'date') return b.modified - a.modified || a.name.localeCompare(b.name, 'de')
      return (
        Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name, 'de', { numeric: true })
      )
    })
  }, [entries, query, sort])
  const chosen = entries.filter((entry) => selected.has(entry.path))
  const single = chosen.length === 1 ? chosen[0] : undefined
  const menuEntry = menu ? entries.find((entry) => entry.path === menu.path) : undefined

  const entryVersion = (target: string) => entries.find((entry) => entry.path === target)?.version

  function toggle(target: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(target)) next.delete(target)
      else next.add(target)
      return next
    })
  }

  function openEntry(entry: FileEntry) {
    setMenu(null)
    if (entry.folder) {
      void perform(() => load(entry.path))
    } else if (onOpenFile) {
      onOpenFile(entry.path)
    } else {
      setError('Datei kann nicht im Editor geöffnet werden.')
    }
  }

  async function applyPreview(
    input: FilePreviewInput,
    preview: FilePreview,
    token = preview.token,
  ): Promise<FileOperationResult> {
    switch (input.action) {
      case 'move':
        return api.moveEntry({
          id,
          from: input.from,
          to: input.to,
          expected: entryVersion(input.from),
          previewToken: token,
        })
      case 'copy':
        return api.copyEntry({
          id,
          from: input.from,
          to: input.to,
          expected: entryVersion(input.from),
          previewToken: token,
        })
      case 'duplicate':
        return api.duplicateEntry({
          id,
          path: input.path,
          expected: entryVersion(input.path),
          previewToken: token,
        })
      case 'delete': {
        const expected = input.paths
          .map((p) => ({ path: p, version: entryVersion(p) }))
          .filter((item): item is { path: string; version: string } => !!item.version)
        return api.deleteEntries({
          id,
          paths: input.paths,
          ...(expected.length ? { expected } : {}),
          previewToken: token,
          confirmed: true,
        })
      }
      case 'create':
        return api.createEntry({ id, path: input.path, kind: input.kind })
    }
  }

  async function requestOperation(input: FilePreviewInput) {
    await perform(async () => {
      const preview = await api.previewFileOperation(input)
      if (preview.blocked) throw Error(preview.reason || 'Aktion nicht möglich.')
      if (preview.requiresConfirm) {
        setQueue([
          {
            preview,
            apply: (token) => applyPreview(input, preview, token),
          },
        ])
        return
      }
      const result = await applyPreview(input, preview)
      setNote(result.message)
      onChanged?.()
      await load(path, true)
    })
  }

  async function confirmPending() {
    const first = queue[0]
    if (!first || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const result = await first.apply(first.preview.token)
      setNote(result.message)
      onChanged?.()
      await load(path, true)
    } catch (e) {
      setError(errorText(e))
      try {
        await load(path, true)
      } catch {}
    } finally {
      setQueue((prev) => prev.slice(1))
      busyRef.current = false
      setBusy(false)
    }
  }

  async function submitDialog() {
    const current = dialog
    if (!current) return
    if (current.kind === 'create') {
      const name = current.target
      await perform(async () => {
        if (!name.trim()) throw Error('Name eingeben.')
        if (/[\\/]/.test(name)) throw Error('Nur Dateinamen eingeben.')
        const target = [path, name.trim()].filter(Boolean).join('/')
        const result = await api.createEntry({ id, path: target, kind: current.entryKind })
        setNote(result.message)
        setDialog(null)
        onChanged?.()
        await load(path, true)
      })
      return
    }
    setDialog(null)
    const target =
      current.kind === 'rename'
        ? [parentOf(current.path), current.target.trim()].filter(Boolean).join('/')
        : current.target.trim()
    if (current.kind === 'copy') {
      void requestOperation({ id, action: 'copy', from: current.path, to: target })
    } else {
      void requestOperation({ id, action: 'move', from: current.path, to: target })
    }
  }

  async function undoOperation(op: FileOpRecord) {
    setMenu(null)
    await perform(async () => {
      const result = await api.undoFileOperation({ id, opId: op.id })
      setNote(result.message)
      onChanged?.()
      await load(path, true)
    })
  }

  async function copyPath(target: string) {
    setMenu(null)
    try {
      await navigator.clipboard.writeText(target)
      setError('')
      setNote('Projektpfad kopiert: ' + target)
    } catch {
      setError('Zwischenablage nicht verfügbar.')
    }
  }

  async function revealEntry(entry: FileEntry) {
    setMenu(null)
    await perform(async () => {
      await api.revealEntry({ id, path: entry.path })
      setNote('Im System-Dateimanager gezeigt.')
    })
  }

  function openCreate(entryKind: FileKind) {
    setMenu(null)
    setDialog({ kind: 'create', entryKind, target: '' })
  }

  function openEdit(kind: 'rename' | 'move' | 'copy', entry: FileEntry) {
    setMenu(null)
    if (!entry) return
    setDialog({
      kind,
      path: entry.path,
      target: kind === 'rename' ? entry.name : entry.path,
    })
  }

  function requestDelete(paths: string[]) {
    setMenu(null)
    if (!paths.length) {
      setError('Keine Einträge ausgewählt.')
      return
    }
    void requestOperation({ id, action: 'delete', paths })
  }

  async function dropOn(folder: string, event: ReactDragEvent) {
    event.preventDefault()
    event.stopPropagation()
    setDragOver('')
    if (!writable || busyRef.current) return
    let paths: string[] = []
    try {
      const raw = event.dataTransfer.getData('application/x-nexus-paths')
      if (raw) paths = JSON.parse(raw) as string[]
      else {
        const singlePath = event.dataTransfer.getData('text/plain')
        if (singlePath) paths = [singlePath]
      }
    } catch {
      paths = []
    }
    paths = paths.filter((p) => typeof p === 'string' && p && parentOf(p) !== folder)
    if (!paths.length) return
    await perform(async () => {
      const queued: Pending[] = []
      let lastMessage = ''
      for (const source of paths) {
        if (source === folder || folder.startsWith(source + '/')) {
          throw Error('Ordner kann nicht in sich selbst verschoben werden.')
        }
        const target = [folder, baseName(source)].filter(Boolean).join('/')
        const input: FilePreviewInput = { id, action: 'move', from: source, to: target }
        const preview = await api.previewFileOperation(input)
        if (preview.blocked) throw Error(preview.reason || 'Verschieben nicht möglich.')
        if (preview.requiresConfirm) {
          queued.push({ preview, apply: (token) => applyPreview(input, preview, token) })
        } else {
          const result = await applyPreview(input, preview)
          lastMessage = result.message
        }
      }
      if (lastMessage) setNote(lastMessage)
      onChanged?.()
      await load(path)
      if (queued.length) setQueue(queued)
    })
  }

  function dragStart(event: ReactDragEvent, entry: FileEntry) {
    if (!writable) {
      event.preventDefault()
      return
    }
    const paths = selected.has(entry.path) && selected.size ? [...selected] : [entry.path]
    event.dataTransfer.setData('application/x-nexus-paths', JSON.stringify(paths))
    event.dataTransfer.setData('text/plain', entry.path)
    event.dataTransfer.effectAllowed = 'move'
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (queue.length) {
      if (event.key === 'Escape') setQueue((prev) => prev.slice(1))
      return
    }
    if (dialog) {
      if (event.key === 'Escape') setDialog(null)
      return
    }
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select')) return
    const ctrl = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (ctrl && key === 'a') {
      event.preventDefault()
      setSelected(new Set(visible.map((entry) => entry.path)))
    } else if (ctrl && key === 'c' && single) {
      event.preventDefault()
      void copyPath(single.path)
    } else if (ctrl && !event.shiftKey && key === 'n' && writable) {
      event.preventDefault()
      setDialog({ kind: 'create', entryKind: 'file', target: '' })
    } else if (ctrl && event.shiftKey && key === 'n' && writable) {
      event.preventDefault()
      setDialog({ kind: 'create', entryKind: 'folder', target: '' })
    } else if (ctrl && key === 'd' && single && writable) {
      event.preventDefault()
      void requestOperation({ id, action: 'duplicate', path: single.path })
    } else if (event.key === 'F2' && single && writable) {
      event.preventDefault()
      openEdit('rename', single)
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && chosen.length && writable) {
      event.preventDefault()
      requestDelete(chosen.map((entry) => entry.path))
    } else if (event.key === 'Escape') {
      setMenu(null)
      setDragOver('')
    }
  }

  const crumbs = path ? path.split('/') : []
  const pending = queue[0]

  return (
    <div className="fm" tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="fm-bar">
        <button
          title="Übergeordneten Ordner öffnen"
          disabled={!path || busy}
          onClick={() => void perform(() => load(parentOf(path)))}
        >
          <ArrowUp />
        </button>
        <div className="fm-crumbs">
          <button
            className={['fm-crumb', dragOver === '' ? 'over' : ''].join(' ')}
            disabled={busy}
            onClick={() => void perform(() => load(''))}
            onDragOver={(e) => {
              if (!writable) return
              e.preventDefault()
              setDragOver('')
            }}
            onDragLeave={() => setDragOver('')}
            onDrop={(e) => void dropOn('', e)}
          >
            Projektordner
          </button>
          {crumbs.map((part, index) => {
            const target = crumbs.slice(0, index + 1).join('/')
            return (
              <span key={target}>
                <span className="fm-sep">/</span>
                <button
                  className={['fm-crumb', dragOver === target ? 'over' : ''].join(' ')}
                  disabled={busy}
                  onClick={() => void perform(() => load(target))}
                  onDragOver={(e) => {
                    if (!writable) return
                    e.preventDefault()
                    setDragOver(target)
                  }}
                  onDragLeave={() => setDragOver('')}
                  onDrop={(e) => void dropOn(target, e)}
                >
                  {part}
                </button>
              </span>
            )
          })}
        </div>
        <button
          title="Liste aktualisieren"
          disabled={busy}
          onClick={() => void perform(() => load(path, true))}
        >
          <RefreshCw />
        </button>
      </div>

      <div className="fm-toolbar">
        <button
          disabled={!writable || busy}
          onClick={() => openCreate('file')}
          title="Neue Datei (Strg+N)"
        >
          Neue Datei
        </button>
        <button
          disabled={!writable || busy}
          onClick={() => openCreate('folder')}
          title="Neuer Ordner (Strg+Umschalt+N)"
        >
          Neuer Ordner
        </button>
        <button
          disabled={!writable || busy || !single}
          onClick={() => single && openEdit('rename', single)}
          title="Umbenennen (F2)"
        >
          Umbenennen
        </button>
        <button
          disabled={!writable || busy || !single}
          onClick={() => single && openEdit('copy', single)}
          title="In einen anderen Pfad kopieren"
        >
          Kopieren
        </button>
        <button
          disabled={!writable || busy || !single}
          onClick={() => single && openEdit('move', single)}
          title="In einen anderen Pfad verschieben"
        >
          Verschieben
        </button>
        <button
          disabled={!writable || busy || !single}
          onClick={() =>
            single && void requestOperation({ id, action: 'duplicate', path: single.path })
          }
          title="Duplizieren (Strg+D)"
        >
          Duplizieren
        </button>
        <button
          disabled={!writable || busy || !chosen.length}
          onClick={() => requestDelete(chosen.map((entry) => entry.path))}
          title="In den Wiederherstellungsbereich löschen (Entf)"
        >
          Löschen
        </button>
        <button
          disabled={busy || !single}
          onClick={() => single && void copyPath(single.path)}
          title="Projektpfad kopieren (Strg+C)"
        >
          Pfad kopieren
        </button>
        <button
          disabled={busy || !single}
          onClick={() => single && void revealEntry(single)}
          title="Im System-Dateimanager zeigen"
        >
          Im System-Dateimanager zeigen
        </button>
        {busy && (
          <button onClick={() => void api.cancelFileOperation({ id })}>
            Dateioperation abbrechen
          </button>
        )}
      </div>

      <div className="fm-filter">
        <input
          aria-label="Dateien durchsuchen"
          placeholder="Suchen und filtern …"
          value={query}
          disabled={busy}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Sortierung"
          value={sort}
          onChange={(e) => setSort(e.target.value as 'name' | 'size' | 'date')}
        >
          <option value="name">Nach Name</option>
          <option value="size">Nach Größe</option>
          <option value="date">Nach Änderungsdatum</option>
        </select>
        <label className="fm-check">
          <input
            type="checkbox"
            aria-label="Alle sichtbaren Einträge auswählen"
            checked={!!visible.length && visible.every((entry) => selected.has(entry.path))}
            disabled={!visible.length}
            onChange={(e) =>
              setSelected(
                e.target.checked
                  ? new Set([...selected, ...visible.map((entry) => entry.path)])
                  : new Set(
                      [...selected].filter((p) => !visible.some((entry) => entry.path === p)),
                    ),
              )
            }
          />
          Alle
        </label>
        <small>
          {visible.length} von {entries.length} · {chosen.length} ausgewählt
          {listing?.truncated ? ' · Liste gekürzt' : ''}
          {!writable ? ' · schreibgeschützt' : ''}
        </small>
      </div>

      {(error || note) && (
        <div className={error ? 'fm-msg error' : 'fm-msg'} role="status" aria-live="polite">
          <span>{error || note}</span>
          <button
            aria-label="Hinweis schließen"
            onClick={() => {
              setError('')
              setNote('')
            }}
          >
            ×
          </button>
        </div>
      )}

      <div
        className={['fm-list', dragOver === '' && path ? 'drop-root' : ''].join(' ')}
        onDragOver={(e) => {
          if (writable && e.target === e.currentTarget) {
            e.preventDefault()
          }
        }}
        onDrop={(e) => {
          if (e.target === e.currentTarget) void dropOn(path, e)
        }}
      >
        {visible.map((entry) => (
          <div
            key={entry.path}
            className={[
              'fm-row',
              selected.has(entry.path) ? 'selected' : '',
              dragOver === entry.path ? 'drop-target' : '',
            ].join(' ')}
            draggable={writable && !busy}
            onDragStart={(e) => dragStart(e, entry)}
            onDragOver={(e) => {
              if (!writable || !entry.folder) return
              e.preventDefault()
              e.stopPropagation()
              setDragOver(entry.path)
            }}
            onDragLeave={() => {
              if (dragOver === entry.path) setDragOver('')
            }}
            onDrop={(e) => {
              if (entry.folder) void dropOn(entry.path, e)
            }}
            onClick={(e) => {
              if ((e.target as HTMLElement).tagName === 'INPUT') return
              toggle(entry.path)
              setMenu(null)
            }}
            onDoubleClick={() => openEntry(entry)}
            onContextMenu={(e) => {
              e.preventDefault()
              if (!selected.has(entry.path)) setSelected(new Set([entry.path]))
              setMenu({
                x: Math.min(e.clientX, window.innerWidth - 240),
                y: Math.min(e.clientY, window.innerHeight - 300),
                path: entry.path,
              })
            }}
          >
            <input
              type="checkbox"
              aria-label={'Auswählen ' + entry.name}
              checked={selected.has(entry.path)}
              disabled={busy}
              onChange={() => toggle(entry.path)}
              onClick={(e) => e.stopPropagation()}
            />
            {entry.folder ? <Folder /> : <FileCode2 />}
            <span className="fm-name" title={entry.path}>
              {entry.name}
              {entry.readonly && <em title="Schreibgeschützt"> · gesperrt</em>}
            </span>
            <span className="fm-size">{entry.folder ? 'Ordner' : formatSize(entry.size)}</span>
            <span className="fm-date">{formatDate(entry.modified)}</span>
            <button
              className="fm-open"
              disabled={busy}
              title={entry.folder ? 'Ordner öffnen' : 'Im Editor öffnen'}
              onClick={(e) => {
                e.stopPropagation()
                openEntry(entry)
              }}
            >
              Öffnen
            </button>
          </div>
        ))}
        {listing && !entries.length && <small className="fm-empty">Ordner ist leer.</small>}
        {listing && entries.length > 0 && !visible.length && (
          <small className="fm-empty">Keine Einträge passen zum Filter.</small>
        )}
        {!listing && <small className="fm-empty">Wird geladen …</small>}
      </div>

      <details className="fm-history">
        <summary>Verlauf und Wiederherstellung</summary>
        <div className="fm-history-list">
          {history.map((op) => (
            <div key={op.id} className="fm-history-row">
              <span className="fm-history-label">{op.label}</span>
              <small>{formatDate(op.time)}</small>
              {op.undone ? (
                <em>zurückgenommen</em>
              ) : (
                <button
                  disabled={!writable || busy}
                  onClick={() => void undoOperation(op)}
                  title={
                    op.restore
                      ? 'Gelöschte Einträge aus der Sicherung wiederherstellen'
                      : 'Diese Dateioperation zurücknehmen'
                  }
                >
                  <Undo2 />
                  {op.restore ? 'Wiederherstellen' : 'Zurücknehmen'}
                </button>
              )}
            </div>
          ))}
          {!history.length && <small>Noch keine Dateioperationen.</small>}
        </div>
      </details>

      <small className="fm-help">
        Klicken wählt aus · Doppelklick öffnet · Rechtsklick zeigt Befehle · Ziehen auf Ordner
        verschiebt · F2 umbenennen · Entf löschen · Strg+C Pfad kopieren · Strg+D duplizieren ·
        Strg+N neue Datei · Strg+Umschalt+N neuer Ordner · Strg+A alles auswählen
      </small>

      {menu && menuEntry && (
        <div
          className="fm-menu"
          role="menu"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {!menuEntry.folder && (
            <button role="menuitem" onClick={() => openEntry(menuEntry)}>
              Im Editor öffnen
            </button>
          )}
          {menuEntry.folder && (
            <button role="menuitem" onClick={() => openEntry(menuEntry)}>
              Ordner öffnen
            </button>
          )}
          <button
            role="menuitem"
            disabled={!writable || busy}
            onClick={() => openEdit('rename', menuEntry)}
          >
            Umbenennen
          </button>
          <button
            role="menuitem"
            disabled={!writable || busy}
            onClick={() => openEdit('copy', menuEntry)}
          >
            Kopieren nach …
          </button>
          <button
            role="menuitem"
            disabled={!writable || busy}
            onClick={() => void requestOperation({ id, action: 'duplicate', path: menuEntry.path })}
          >
            Duplizieren
          </button>
          <button
            role="menuitem"
            disabled={!writable || busy}
            onClick={() => openEdit('move', menuEntry)}
          >
            Verschieben nach …
          </button>
          <button
            role="menuitem"
            disabled={!writable || busy}
            onClick={() => requestDelete([menuEntry.path])}
          >
            Löschen
          </button>
          <button role="menuitem" onClick={() => void copyPath(menuEntry.path)}>
            Pfad kopieren
          </button>
          <button role="menuitem" onClick={() => void revealEntry(menuEntry)}>
            Im System-Dateimanager zeigen
          </button>
        </div>
      )}

      {dialog && (
        <div className="fm-overlay" onMouseDown={() => setDialog(null)}>
          <form
            className="fm-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={
              dialog.kind === 'create'
                ? dialog.entryKind === 'file'
                  ? 'Neue Datei'
                  : 'Neuer Ordner'
                : dialog.kind === 'rename'
                  ? 'Umbenennen'
                  : dialog.kind === 'copy'
                    ? 'Kopieren'
                    : 'Verschieben'
            }
            onMouseDown={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault()
              void submitDialog()
            }}
          >
            <b>
              {dialog.kind === 'create'
                ? dialog.entryKind === 'file'
                  ? 'Neue Datei erstellen'
                  : 'Neuen Ordner erstellen'
                : dialog.kind === 'rename'
                  ? 'Eintrag umbenennen'
                  : dialog.kind === 'copy'
                    ? 'Eintrag kopieren'
                    : 'Eintrag verschieben'}
            </b>
            <small>Aktueller Ordner: {path || 'Projektordner'}</small>
            <label>
              {dialog.kind === 'create'
                ? dialog.entryKind === 'file'
                  ? 'Dateiname'
                  : 'Ordnername'
                : dialog.kind === 'rename'
                  ? 'Neuer Name'
                  : 'Zielpfad im Projekt'}
              <input
                autoFocus
                value={dialog.target ?? ''}
                maxLength={255}
                disabled={busy}
                placeholder={
                  dialog.kind === 'create'
                    ? dialog.entryKind === 'file'
                      ? 'notiz.md'
                      : 'neuer-ordner'
                    : dialog.kind === 'rename'
                      ? 'neuer-name.txt'
                      : 'ziel/name.txt'
                }
                onChange={(e) => setDialog({ ...dialog, target: e.target.value })}
              />
            </label>
            <div className="fm-dialog-actions">
              <button type="button" disabled={busy} onClick={() => setDialog(null)}>
                Dialog schließen
              </button>
              <button className="primary" type="submit" disabled={busy}>
                {dialog.kind === 'create'
                  ? dialog.entryKind === 'file'
                    ? 'Datei erstellen'
                    : 'Ordner erstellen'
                  : dialog.kind === 'rename'
                    ? 'Umbenennen ausführen'
                    : dialog.kind === 'copy'
                      ? 'Kopieren ausführen'
                      : 'Verschieben ausführen'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pending && (
        <div className="fm-overlay">
          <div
            className="fm-dialog fm-preview"
            role="dialog"
            aria-modal="true"
            aria-label="Vorschau Dateioperation"
          >
            <b>Vorschau: {actionLabel[pending.preview.action]}</b>
            <small>
              {pending.preview.totalFiles} Datei(en) · {formatSize(pending.preview.totalBytes)} ·{' '}
              {pending.preview.items.length} Eintrag/Einträge
              {queue.length > 1 ? ` · ${queue.length - 1} weitere Aktion(en) folgen` : ''}
            </small>
            {pending.preview.warnings.map((warning) => (
              <small key={warning} className="fm-warning">
                {warning}
              </small>
            ))}
            <div className="fm-preview-items">
              {pending.preview.items.slice(0, 80).map((item, index) => (
                <div key={item.path + ':' + index} className="fm-preview-row">
                  <span>{item.path}</span>
                  {item.target && <span>→ {item.target}</span>}
                  {item.kind === 'folder' && <em>Ordner</em>}
                  {item.kind === 'file' && <em>{formatSize(item.size)}</em>}
                </div>
              ))}
              {pending.preview.items.length > 80 && (
                <small>… und {pending.preview.items.length - 80} weitere Einträge</small>
              )}
            </div>
            {pending.preview.action === 'delete' && (
              <small>
                Die Einträge werden gesichert und können über „Verlauf und Wiederherstellung“
                zurückgeholt werden.
              </small>
            )}
            <div className="fm-dialog-actions">
              <button disabled={busy} onClick={() => setQueue((prev) => prev.slice(1))}>
                Vorschau schließen
              </button>
              <button className="primary" disabled={busy} onClick={() => void confirmPending()}>
                {busy ? 'Wird ausgeführt …' : 'Ausführen bestätigen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
