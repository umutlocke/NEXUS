import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FileCode2,
  GitCompare,
  Redo2,
  RefreshCw,
  Replace,
  Search,
  Undo2,
  WrapText,
} from 'lucide-react'
import type { Snapshot } from '../shared/api'
import type { EditorDraft } from '../shared/editor'
import {
  activateTab,
  activeTab,
  applyDraft,
  closeTab,
  editTab,
  emptyTabs,
  isDirty,
  makeTab,
  markSaved,
  openTab,
  redoEdit,
  restoreClosed,
  revertTab,
  toSession,
  undoEdit,
  updateTab,
  type EditorTab,
  type EditorTabsState,
} from '../shared/editor-tabs'
import {
  autoIndent,
  detectLanguage,
  findMatches,
  indentSelection,
  languageLabels,
  lineColumnAt,
  normalizeNewlines,
  offsetAt,
  replaceAll,
  replaceRange,
  restoreLineEndings,
  tokenize,
} from '../shared/editor-text'
import { diffLines, revertHunks } from '../shared/editor-diff'
import type { Source } from '../shared/project'
import { capabilities } from '../shared/capabilities'
import { labels, local } from '../shared/models'
import {
  ComparePreview,
  ConflictPanel,
  DiffPanel,
  DraftRecovery,
  EditorTabStrip,
  FindBar,
} from './editor-parts'
import './editor.css'

const api = window.nexus

const eolLabel = { lf: 'LF', crlf: 'CRLF', mixed: 'gemischt', none: 'ohne Zeilenende' }
const encodingLabel = { 'utf-8': 'UTF-8', 'utf-16le': 'UTF-16 LE', 'utf-16be': 'UTF-16 BE' }

export function CodeEditor({
  project,
  writable,
  requestedPath,
  requestToken,
  resetToken,
  data,
  onDirty,
  onActivePath,
  onError,
}: {
  project: string
  writable: boolean
  requestedPath: string
  requestToken: number
  resetToken: number
  data: Snapshot
  onDirty: (dirty: boolean) => void
  onActivePath: (path: string) => void
  onError: (error: unknown) => void
}) {
  const [state, setState] = useState<EditorTabsState>(emptyTabs)
  const stateRef = useRef(state)
  stateRef.current = state
  const [loaded, setLoaded] = useState(false)
  const [drafts, setDrafts] = useState<EditorDraft[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState(false)
  const [rejected, setRejected] = useState<Set<number>>(new Set())
  const [compare, setCompare] = useState<{ before: string; after: string } | null>(null)
  const [conflict, setConflict] = useState<{ path: string; external: Source } | null>(null)
  const [conflictOpen, setConflictOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [matchIndex, setMatchIndex] = useState(0)
  const [wrap, setWrap] = useState(false)
  const [agent, setAgent] = useState('')
  const [instruction, setInstruction] = useState('')
  const [proposing, send] = useState(false)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const preRef = useRef<HTMLPreElement>(null)
  const gutterRef = useRef<HTMLDivElement>(null)
  const pendingSelection = useRef<{ path: string; start: number; end: number } | null>(null)
  const lastReset = useRef(resetToken)
  const loadedRef = useRef(false)

  const active = activeTab(state)
  const dirty = !!active && isDirty(active)
  const language = active ? detectLanguage(active.path) : 'text'
  const lines = useMemo(() => (active ? active.text.split('\n') : []), [active?.text])
  const tokens = useMemo(
    () => (active ? tokenize(active.text, language) : []),
    [active?.text, language],
  )
  const matches = useMemo(
    () => (active ? findMatches(active.text, query, { caseSensitive, wholeWord }) : []),
    [active?.text, query, caseSensitive, wholeWord],
  )
  const hunks = useMemo(
    () => (active && preview ? diffLines(active.baseText, active.text).hunks : []),
    [active?.baseText, active?.text, preview],
  )
  const profiles = data.team.agents.filter((a) => a.state === 'active' && a.position)
  const selectedAgent = profiles.find((a) => a.id === agent)

  const clearError = () => onError('')
  const fail = (e: unknown) => onError(e)

  useEffect(() => {
    onDirty(state.tabs.some(isDirty))
  }, [state.tabs])

  useEffect(() => {
    const current = stateRef.current
    if (!current.active) return
    onActivePath(current.active)
  }, [state.active])

  // Block closing the window or switching the project with unsaved tabs.
  useEffect(() => {
    if (!state.tabs.some(isDirty)) return
    const prevent = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', prevent)
    return () => window.removeEventListener('beforeunload', prevent)
  }, [state.tabs])

  // Restore the project session and matching drafts after a restart or crash.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [session, draftList] = await Promise.all([
          api.editorSession(project),
          api.editorDrafts(project),
        ])
        const tabs: EditorTab[] = []
        if (session) {
          for (const saved of session.tabs.slice(0, 24)) {
            try {
              const source = await api.source({ id: project, path: saved.path })
              let tab = makeTab({
                path: saved.path,
                text: source.text,
                rawText: source.text,
                baseVersion: source.version,
                encoding: source.encoding,
                bom: source.bom,
                eol: source.eol,
                cursor: saved.cursor,
                scrollTop: saved.scrollTop,
              })
              tab = { ...tab, sourceUndo: source.undo }
              const draft = draftList.find((d) => d.path === saved.path)
              if (draft) tab = applyDraft(tab, draft)
              tabs.push(tab)
            } catch {
              // Missing or unreadable files are skipped without losing other tabs.
            }
          }
        }
        if (cancelled) return
        const next: EditorTabsState = {
          tabs,
          active: tabs.some((tab) => tab.path === session?.active)
            ? session!.active
            : (tabs[0]?.path ?? ''),
          closed: [],
        }
        setState(next)
        setDrafts(draftList.filter((d) => !tabs.some((tab) => tab.path === d.path)))
        if (tabs.some((tab) => isDirty(tab))) setNotice('Ungesicherte Entwürfe wiederhergestellt.')
      } catch (e) {
        if (!cancelled) fail(e)
      } finally {
        if (!cancelled) {
          loadedRef.current = true
          setLoaded(true)
        }
      }
    })()
    return () => {
      cancelled = true
      loadedRef.current = false
    }
  }, [project])

  // Open a file requested by the file tree.
  useEffect(() => {
    if (!loaded || !requestedPath) return
    let cancelled = false
    void (async () => {
      try {
        const existing = stateRef.current.tabs.find((tab) => tab.path === requestedPath)
        if (existing) {
          setState((st) => activateTab(st, requestedPath))
          return
        }
        const source = await api.source({ id: project, path: requestedPath })
        const draftList = await api.editorDrafts(project)
        if (cancelled) return
        let tab = makeTab({
          path: requestedPath,
          text: source.text,
          rawText: source.text,
          baseVersion: source.version,
          encoding: source.encoding,
          bom: source.bom,
          eol: source.eol,
        })
        tab = { ...tab, sourceUndo: source.undo }
        const draft = draftList.find((d) => d.path === requestedPath)
        if (draft) {
          tab = applyDraft(tab, draft)
          setNotice('Ungesicherter Entwurf wiederhergestellt.')
          setDrafts((list) => list.filter((d) => d.path !== requestedPath))
        }
        setState((st) => openTab(st, tab))
        setPreview(false)
        setRejected(new Set())
        setCompare(null)
        clearError()
      } catch (e) {
        if (!cancelled) fail(e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loaded, requestToken, requestedPath, project])

  // Reset all tabs after a clean Git operation or branch switch.
  useEffect(() => {
    if (lastReset.current === resetToken) return
    lastReset.current = resetToken
    if (!loaded) return
    setState(emptyTabs())
    setPreview(false)
    setRejected(new Set())
    setCompare(null)
    setConflict(null)
    setConflictOpen(false)
    onActivePath('')
  }, [resetToken, loaded])

  // Persist dirty drafts with a short debounce. Drafts are also written before a crash can lose them.
  useEffect(() => {
    if (!loaded) return
    const timer = setTimeout(() => {
      for (const tab of state.tabs) {
        if (!isDirty(tab)) continue
        void api
          .saveEditorDraft({
            project,
            path: tab.path,
            text: tab.text,
            baseVersion: tab.baseVersion,
            baseText: tab.baseText,
            baseRaw: tab.rawBase,
            cursor: tab.cursor,
            encoding: tab.encoding,
            bom: tab.bom,
            eol: tab.eol,
          })
          .catch(() => {})
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [state.tabs, loaded, project])

  // Persist the tab list, cursor positions and scroll positions per project.
  useEffect(() => {
    if (!loaded) return
    const timer = setTimeout(() => {
      void api.saveEditorSession(toSession(state, project)).catch(() => {})
    }, 350)
    return () => clearTimeout(timer)
  }, [state.tabs, state.active, state.closed, loaded, project])

  useEffect(() => {
    if (!active || !areaRef.current) return
    const area = areaRef.current
    const pending = pendingSelection.current
    if (pending && pending.path === active.path) {
      pendingSelection.current = null
      area.focus()
      area.setSelectionRange(pending.start, pending.end)
    } else {
      const offset =
        active.cursor.offset ?? offsetAt(active.text, active.cursor.line, active.cursor.column)
      const clamped = Math.max(0, Math.min(offset, active.text.length))
      area.setSelectionRange(clamped, clamped)
      area.scrollTop = active.scrollTop
    }
    syncOverlay()
  }, [active?.path, active?.text])

  useEffect(() => {
    const visible = () => {
      if (document.visibilityState === 'hidden') return
      void checkExternal()
    }
    window.addEventListener('focus', visible)
    return () => window.removeEventListener('focus', visible)
  }, [])

  useEffect(() => {
    if (matchIndex >= matches.length) setMatchIndex(0)
  }, [matches.length, matchIndex])

  useEffect(() => {
    if (active) return
    clearError()
  }, [active?.path])

  function syncOverlay() {
    const area = areaRef.current
    if (!area) return
    if (preRef.current) {
      preRef.current.scrollTop = area.scrollTop
      preRef.current.scrollLeft = area.scrollLeft
    }
    if (gutterRef.current) gutterRef.current.scrollTop = area.scrollTop
  }

  function syncCursor() {
    const area = areaRef.current
    const current = activeTab(stateRef.current)
    if (!area || !current) return
    const cursor = lineColumnAt(current.text, area.selectionStart)
    const scrollTop = area.scrollTop
    setState((st) => updateTab(st, current.path, { cursor, scrollTop }))
  }

  function selectTab(path: string) {
    const next = activateTab(stateRef.current, path)
    if (next === stateRef.current) return
    setState(next)
    setPreview(false)
    setRejected(new Set())
    setCompare(null)
    setConflictOpen(false)
    setNotice('')
  }

  function closeTabAction(path: string) {
    const current = stateRef.current
    const tab = current.tabs.find((item) => item.path === path)
    if (!tab) return
    if (
      isDirty(tab) &&
      !window.confirm('Tab „' + path + '“ hat ungespeicherte Änderungen. Wirklich schließen?')
    )
      return
    const next = closeTab(current, path)
    if (next === current) return
    setState(next)
    if (current.active === path) {
      setPreview(false)
      setRejected(new Set())
      setCompare(null)
      setConflictOpen(false)
    }
  }

  function restoreClosedAction() {
    const result = restoreClosed(stateRef.current)
    if (!result.restored) return
    setState(result.state)
    setPreview(false)
    setRejected(new Set())
    setCompare(null)
  }

  function cycleTab(direction: number) {
    const current = stateRef.current
    if (current.tabs.length < 2) return
    const index = current.tabs.findIndex((tab) => tab.path === current.active)
    const next = current.tabs[(index + direction + current.tabs.length) % current.tabs.length]
    selectTab(next.path)
  }

  function applyText(text: string, start: number, end: number, mergeKey?: string) {
    const tab = activeTab(stateRef.current)
    if (!tab || !writable) return
    pendingSelection.current = { path: tab.path, start, end }
    const cursor = lineColumnAt(text, start)
    setState((st) => editTab(st, tab.path, text, cursor, { mergeKey }))
  }

  function changeText(value: string) {
    const tab = activeTab(stateRef.current)
    if (!tab || !writable) return
    const area = areaRef.current
    const selectionStart = area?.selectionStart ?? value.length
    const previous = tab.text
    const mergeKey = Math.abs(value.length - previous.length) <= 1 ? 'type' : undefined
    const cursor = lineColumnAt(value, selectionStart)
    setState((st) => editTab(st, tab.path, value, cursor, { mergeKey }))
  }

  function undo() {
    const tab = activeTab(stateRef.current)
    if (!tab || !tab.undo.length) return
    const previous = tab.undo[tab.undo.length - 1]
    const offset = Math.min(tab.cursor.offset ?? 0, previous.length)
    const cursor = lineColumnAt(previous, offset)
    pendingSelection.current = { path: tab.path, start: offset, end: offset }
    setState((st) => undoEdit(st, tab.path, cursor))
  }

  function redo() {
    const tab = activeTab(stateRef.current)
    if (!tab || !tab.redo.length) return
    const next = tab.redo[tab.redo.length - 1]
    const offset = Math.min(tab.cursor.offset ?? 0, next.length)
    const cursor = lineColumnAt(next, offset)
    pendingSelection.current = { path: tab.path, start: offset, end: offset }
    setState((st) => redoEdit(st, tab.path, cursor))
  }

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  async function saveTab(
    path: string,
    options: { version?: string; rawBase?: string } = {},
  ): Promise<boolean> {
    const tab = stateRef.current.tabs.find((item) => item.path === path)
    if (!tab) return false
    if (!writable) {
      const message = 'Projekt ist schreibgeschützt. Editor und Git-Schreiben zuerst freischalten.'
      fail(Error(message))
      return false
    }
    setBusy(true)
    clearError()
    setNotice('')
    try {
      const raw = restoreLineEndings(tab.text, options.rawBase ?? tab.rawBase)
      const source = await api.writeSource({
        id: project,
        path,
        version: options.version ?? tab.baseVersion,
        text: raw,
      })
      setState((st) => markSaved(st, path, source.text, source.version, source.text, source.undo))
      await api.removeEditorDraft({ project, path }).catch(() => {})
      setConflict((current) => (current?.path === path ? null : current))
      setConflictOpen(false)
      setPreview(false)
      setRejected(new Set())
      setCompare(null)
      setNotice('Gespeichert.')
      return true
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      fail(e)
      if (/extern geändert|zwischenzeitlich/.test(message)) {
        try {
          const external = await api.source({ id: project, path })
          setConflict({ path, external })
          setConflictOpen(true)
        } catch {
          // The save error remains visible even if the external version cannot be read.
        }
      }
      return false
    } finally {
      setBusy(false)
    }
  }

  async function sourceUndo() {
    const tab = activeTab(stateRef.current)
    if (!tab || !writable || isDirty(tab) || !tab.sourceUndo) return
    setBusy(true)
    clearError()
    try {
      const source = await api.writeSource({
        id: project,
        path: tab.path,
        version: tab.baseVersion,
      })
      setState((st) =>
        markSaved(st, tab.path, source.text, source.version, source.text, source.undo),
      )
      await api.removeEditorDraft({ project, path: tab.path }).catch(() => {})
      setNotice('Letzte Speicherung zurückgenommen.')
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  async function discardTab() {
    const tab = activeTab(stateRef.current)
    if (!tab) return
    setState((st) => revertTab(st, tab.path))
    await api.removeEditorDraft({ project, path: tab.path }).catch(() => {})
    setPreview(false)
    setRejected(new Set())
    setCompare(null)
    setConflict((current) => (current?.path === tab.path ? null : current))
    setConflictOpen(false)
    clearError()
    setNotice('Entwurf verworfen.')
  }

  async function reloadTab(path: string) {
    const tab = stateRef.current.tabs.find((item) => item.path === path)
    if (!tab) return
    if (isDirty(tab) && !window.confirm('Ungespeicherten Entwurf verwerfen und Datei neu laden?'))
      return
    await run(async () => {
      const source = await api.source({ id: project, path })
      const offset = Math.min(tab.cursor.offset ?? 0, source.text.length)
      setState((st) =>
        updateTab(st, path, {
          rawBase: source.text,
          baseText: normalizeNewlines(source.text),
          text: normalizeNewlines(source.text),
          baseVersion: source.version,
          encoding: source.encoding,
          bom: source.bom,
          eol: source.eol,
          cursor: lineColumnAt(normalizeNewlines(source.text), offset),
          undo: [],
          redo: [],
          merge: undefined,
          sourceUndo: source.undo,
        }),
      )
      await api.removeEditorDraft({ project, path }).catch(() => {})
      setPreview(false)
      setRejected(new Set())
      setCompare(null)
      setConflict((current) => (current?.path === path ? null : current))
      setConflictOpen(false)
      clearError()
      setNotice('Datei neu geladen.')
    })
  }

  async function loadExternal() {
    if (!conflict) return
    const { path, external } = conflict
    setBusy(true)
    try {
      const normalized = normalizeNewlines(external.text)
      setState((st) => {
        const tab = st.tabs.find((item) => item.path === path)
        if (!tab) return st
        const offset = Math.min(tab.cursor.offset ?? 0, normalized.length)
        return updateTab(st, path, {
          rawBase: external.text,
          baseText: normalized,
          text: normalized,
          baseVersion: external.version,
          encoding: external.encoding,
          bom: external.bom,
          eol: external.eol,
          cursor: lineColumnAt(normalized, offset),
          undo: [],
          redo: [],
          merge: undefined,
          sourceUndo: external.undo,
        })
      })
      await api.removeEditorDraft({ project, path }).catch(() => {})
      setConflict(null)
      setConflictOpen(false)
      setPreview(false)
      setCompare(null)
      clearError()
      setNotice('Externe Fassung geladen.')
    } finally {
      setBusy(false)
    }
  }

  async function keepDraft() {
    if (!conflict) return
    if (
      !window.confirm(
        'Fremde Änderungen überschreiben? Die externe Fassung der Datei wird durch den Entwurf ersetzt.',
      )
    )
      return
    const { path, external } = conflict
    await saveTab(path, { version: external.version, rawBase: external.text })
  }

  async function checkExternal() {
    const tab = activeTab(stateRef.current)
    if (!tab || busy) return
    try {
      const source = await api.source({ id: project, path: tab.path })
      const current = stateRef.current.tabs.find((item) => item.path === tab.path)
      if (!current || current.baseVersion === source.version) return
      if (isDirty(current)) {
        setConflict({ path: current.path, external: source })
        setConflictOpen(true)
        return
      }
      const normalized = normalizeNewlines(source.text)
      setState((st) => {
        const latest = st.tabs.find((item) => item.path === tab.path)
        if (!latest || isDirty(latest)) return st
        return updateTab(st, tab.path, {
          rawBase: source.text,
          baseText: normalized,
          text: normalized,
          baseVersion: source.version,
          encoding: source.encoding,
          bom: source.bom,
          eol: source.eol,
          sourceUndo: source.undo,
        })
      })
      setNotice('Datei extern geändert – neu geladen.')
    } catch {
      // The file may be gone or locked. The next explicit action reports the error.
    }
  }

  function goMatch(direction: number) {
    if (!active || !matches.length) return
    const index = (matchIndex + direction + matches.length) % matches.length
    setMatchIndex(index)
    const match = matches[index]
    const area = areaRef.current
    if (!area) return
    pendingSelection.current = { path: active.path, start: match.start, end: match.end }
    area.focus()
    area.setSelectionRange(match.start, match.end)
    setState((st) => updateTab(st, active.path, { cursor: lineColumnAt(active.text, match.start) }))
  }

  function replaceCurrent() {
    if (!active || !writable || !matches.length) return
    const index = Math.min(matchIndex, matches.length - 1)
    const match = matches[index]
    const text = replaceRange(active.text, match.start, match.end, replacement)
    const cursor = match.start + replacement.length
    applyText(text, cursor, cursor)
    setMatchIndex(index)
  }

  function replaceEvery() {
    if (!active || !writable || !matches.length) return
    const result = replaceAll(active.text, query, replacement, { caseSensitive, wholeWord })
    if (!result.count) return
    const cursor = Math.min(active.cursor.offset ?? 0, result.text.length)
    applyText(result.text, cursor, cursor)
    setNotice(result.count + ' Treffer ersetzt.')
  }

  function applySelection() {
    if (!active) return
    const text = revertHunks(active.text, hunks, [...rejected])
    const cursor = Math.min(active.cursor.offset ?? 0, text.length)
    setState((st) => editTab(st, active.path, text, lineColumnAt(text, cursor)))
    setPreview(false)
    setRejected(new Set())
    setNotice('Auswahl übernommen.')
  }

  function toggleWrap() {
    setWrap(!wrap)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const tab = activeTab(stateRef.current)
    if (!tab) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && key === 's') {
      e.preventDefault()
      void saveTab(tab.path)
      return
    }
    if (mod && key === 'f') {
      e.preventDefault()
      setFindOpen(true)
      setReplaceOpen(false)
      return
    }
    if (mod && key === 'h') {
      e.preventDefault()
      setFindOpen(true)
      setReplaceOpen(true)
      return
    }
    if (mod && e.key === 'Tab') {
      e.preventDefault()
      cycleTab(e.shiftKey ? -1 : 1)
      return
    }
    if (mod && key === 'w' && !e.shiftKey) {
      e.preventDefault()
      closeTabAction(tab.path)
      return
    }
    if (mod && key === 'z' && !e.shiftKey) {
      e.preventDefault()
      undo()
      return
    }
    if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) {
      e.preventDefault()
      redo()
      return
    }
    if (e.key === 'Escape') {
      setFindOpen(false)
      return
    }
    if (!writable) return
    const target = e.currentTarget
    const start = target.selectionStart
    const end = target.selectionEnd
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const result = autoIndent(tab.text, start, end, language)
      applyText(result.text, result.start, result.end)
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      const result = indentSelection(tab.text, start, end, e.shiftKey)
      applyText(result.text, result.start, result.end)
    }
  }

  async function requestProposal() {
    const tab = activeTab(stateRef.current)
    if (!tab || !selectedAgent || proposing || busy) return
    send(true)
    clearError()
    setNotice('')
    try {
      const result = await api.proposeFile({
        id: project,
        path: tab.path,
        agent,
        instruction,
        version: tab.baseVersion,
      })
      const before = tab.text
      const after = normalizeNewlines(result)
      const cursor = lineColumnAt(after, Math.min(tab.cursor.offset ?? 0, after.length))
      setState((st) => editTab(st, tab.path, after, cursor))
      setCompare({ before, after })
      setPreview(false)
    } catch (e) {
      fail(e)
    } finally {
      send(false)
    }
  }

  async function restoreDraft(draft: EditorDraft) {
    await run(async () => {
      const existing = stateRef.current.tabs.find((tab) => tab.path === draft.path)
      if (existing) {
        setState((st) => ({
          ...st,
          tabs: st.tabs.map((tab) => (tab.path === draft.path ? applyDraft(tab, draft) : tab)),
          active: draft.path,
        }))
      } else {
        const source = await api.source({ id: project, path: draft.path })
        let tab = makeTab({
          path: draft.path,
          text: source.text,
          rawText: source.text,
          baseVersion: source.version,
          encoding: source.encoding,
          bom: source.bom,
          eol: source.eol,
        })
        tab = applyDraft(tab, draft)
        setState((st) => openTab(st, tab))
      }
      setDrafts((list) => list.filter((item) => item.path !== draft.path))
      setNotice('Entwurf wiederhergestellt.')
    })
  }

  async function dismissDraft(draft: EditorDraft) {
    if (!window.confirm('Entwurf für „' + draft.path + '“ endgültig verwerfen?')) return
    await api.removeEditorDraft({ project, path: draft.path }).catch(() => {})
    setDrafts((list) => list.filter((item) => item.path !== draft.path))
  }

  const status = active ? (
    <div className="editorStatus" role="status">
      <span>
        Zeile {active.cursor.line}, Spalte {active.cursor.column}
      </span>
      <span>{lines.length} Zeilen</span>
      <span>{languageLabels[language]}</span>
      <span>
        {encodingLabel[active.encoding]}
        {active.bom ? ' mit BOM' : ''}
      </span>
      <span>{eolLabel[active.eol]}</span>
      <span>{wrap ? 'Zeilenumbruch an' : 'Zeilenumbruch aus'}</span>
      <span>{writable ? 'Bearbeitbar' : 'Schreibgeschützt'}</span>
      <span>{dirty ? 'Ungespeichert' : 'Gespeichert'}</span>
      {notice && <span>{notice}</span>}
    </div>
  ) : null

  if (!active)
    return (
      <div className="codeEditor">
        <div className="blank">
          <FileCode2 size={40} />
          <h2>Datei auswählen</h2>
          <p>UTF-8/UTF-16 · bis 256 KiB · versteckte Dateien ausgeblendet</p>
        </div>
        <DraftRecovery
          drafts={drafts}
          onRestore={(d) => void restoreDraft(d)}
          onDismiss={(d) => void dismissDraft(d)}
        />
      </div>
    )

  const showConflict = !!conflict && conflict.path === active.path && conflictOpen

  return (
    <div className="codeEditor">
      <EditorTabStrip
        tabs={state.tabs}
        active={state.active}
        closedCount={state.closed.length}
        onSelect={selectTab}
        onClose={closeTabAction}
        onRestore={restoreClosedAction}
        onReload={(path) => void reloadTab(path)}
      />
      {showConflict && (
        <ConflictPanel
          path={conflict.path}
          baseRaw={active.rawBase}
          draft={active.text}
          external={conflict.external}
          busy={busy}
          onLoadExternal={() => void loadExternal()}
          onKeepDraft={() => void keepDraft()}
          onBack={() => setConflictOpen(false)}
        />
      )}
      <div className="bar editorToolbar">
        <b className="editorPath" title={active.path}>
          {dirty ? '● ' : ''}
          {active.path}
        </b>
        <button
          type="button"
          aria-label="Datei neu laden"
          title="Datei neu laden"
          disabled={busy}
          onClick={() => void reloadTab(active.path)}
        >
          <RefreshCw />
        </button>
        <button
          type="button"
          aria-label="Bearbeitung rückgängig"
          title="Rückgängig (Strg+Z)"
          disabled={busy || !writable || !active.undo.length}
          onClick={undo}
        >
          <Undo2 />
        </button>
        <button
          type="button"
          aria-label="Bearbeitung wiederholen"
          title="Wiederholen (Strg+Y)"
          disabled={busy || !writable || !active.redo.length}
          onClick={redo}
        >
          <Redo2 />
        </button>
        <button
          type="button"
          className={findOpen && !replaceOpen ? 'active' : ''}
          title="Suchen (Strg+F)"
          onClick={() => {
            setFindOpen(true)
            setReplaceOpen(false)
          }}
        >
          <Search /> Suchen
        </button>
        <button
          type="button"
          className={findOpen && replaceOpen ? 'active' : ''}
          title="Ersetzen (Strg+H)"
          onClick={() => {
            setFindOpen(true)
            setReplaceOpen(true)
          }}
        >
          <Replace /> Ersetzen
        </button>
        <button
          type="button"
          className={wrap ? 'active' : ''}
          title="Zeilenumbruch umschalten"
          aria-pressed={wrap}
          onClick={toggleWrap}
        >
          <WrapText /> Umbruch
        </button>
        {dirty && !preview && !compare && (
          <button
            type="button"
            title="Änderungsvergleich öffnen"
            onClick={() => {
              setPreview(true)
              setRejected(new Set())
              setCompare(null)
            }}
          >
            <GitCompare /> Vergleichen
          </button>
        )}
        {active.sourceUndo && !dirty && writable && (
          <button
            type="button"
            title="Letzte Speicherung dieser Datei zurücknehmen"
            disabled={busy}
            onClick={() => void sourceUndo()}
          >
            <Undo2 /> Rückgängig
          </button>
        )}
        {dirty && (
          <button type="button" disabled={busy} onClick={() => void discardTab()}>
            Verwerfen
          </button>
        )}
        {dirty && (
          <button
            type="button"
            className="primary"
            disabled={busy || !writable}
            onClick={() => void saveTab(active.path)}
          >
            Änderungen speichern
          </button>
        )}
      </div>
      {findOpen && !preview && !compare && (
        <FindBar
          replace={replaceOpen}
          query={query}
          replacement={replacement}
          caseSensitive={caseSensitive}
          wholeWord={wholeWord}
          matchIndex={matchIndex}
          matchCount={matches.length}
          onQuery={(value) => {
            setQuery(value)
            setMatchIndex(0)
          }}
          onReplacement={setReplacement}
          onCase={(value) => {
            setCaseSensitive(value)
            setMatchIndex(0)
          }}
          onWord={(value) => {
            setWholeWord(value)
            setMatchIndex(0)
          }}
          onPrev={() => goMatch(-1)}
          onNext={() => goMatch(1)}
          onReplace={replaceCurrent}
          onReplaceAll={replaceEvery}
          onClose={() => setFindOpen(false)}
        />
      )}
      {compare ? (
        <ComparePreview before={compare.before} after={compare.after} />
      ) : preview ? (
        <DiffPanel
          tab={active}
          hunks={hunks}
          rejected={rejected}
          onToggle={(index) =>
            setRejected((old) => {
              const next = new Set(old)
              if (next.has(index)) next.delete(index)
              else next.add(index)
              return next
            })
          }
          onApply={applySelection}
          onBack={() => setPreview(false)}
          busy={busy}
        />
      ) : (
        <>
          {writable && !dirty && (
            <details className="suggestion">
              <summary>Agentenvorschlag</summary>
              <small>
                Der gesamte gespeicherte Text (max. 24.000 Zeichen), Dateiname und Auftrag gehen
                einmal an das Profil. Vorher sensible Inhalte entfernen.{' '}
                {selectedAgent &&
                  !local(selectedAgent.provider) &&
                  'Online · kann Kontingent verbrauchen.'}
              </small>
              <div className="bar">
                <select
                  disabled={busy}
                  aria-label="Dateiprofil"
                  value={agent}
                  onChange={(e) => setAgent(e.target.value)}
                >
                  <option value="">Profil wählen</option>
                  {profiles.map((a) => (
                    <option
                      key={a.id}
                      value={a.id}
                      disabled={
                        !capabilities(a.provider, data.providers[a.provider], a.model).available
                      }
                    >
                      {a.name} · {labels[a.provider]} · {a.model || 'Standard'} ·{' '}
                      {data.providers[a.provider].label}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Änderungsauftrag"
                  disabled={busy}
                  value={instruction}
                  placeholder="Was soll sich ändern?"
                  maxLength={2000}
                  onChange={(e) => setInstruction(e.target.value)}
                />
                {proposing ? (
                  <button type="button" onClick={() => void api.stop()}>
                    Vorschlag stoppen
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !selectedAgent ||
                      !capabilities(
                        selectedAgent.provider,
                        data.providers[selectedAgent.provider],
                        selectedAgent.model,
                      ).available ||
                      !instruction.trim() ||
                      !!data.active ||
                      active.text.length > 24000
                    }
                    onClick={() => void requestProposal()}
                  >
                    Vorschlag anfordern
                  </button>
                )}
              </div>
            </details>
          )}
          <div className="editorBody">
            <div className="editorGutter" ref={gutterRef} aria-hidden="true">
              {lines.map((_, index) => (
                <div key={index} className={index + 1 === active.cursor.line ? 'active' : ''}>
                  {index + 1}
                </div>
              ))}
            </div>
            <div className="editorSurface">
              <pre
                ref={preRef}
                className={'editorHighlight' + (wrap ? ' wrap' : '')}
                aria-hidden="true"
              >
                <code>
                  {tokens.map((token, index) => (
                    <span key={index} className={'tok ' + token.type}>
                      {token.text}
                    </span>
                  ))}
                  {active.text.endsWith('\n') ? ' ' : ''}
                </code>
              </pre>
              <textarea
                ref={areaRef}
                className={'editorArea' + (wrap ? ' wrap' : '')}
                aria-label="Dateiinhalt"
                wrap={wrap ? 'soft' : 'off'}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                readOnly={!writable || busy}
                value={active.text}
                onChange={(e) => changeText(e.target.value)}
                onKeyDown={onKeyDown}
                onSelect={syncCursor}
                onClick={syncCursor}
                onKeyUp={syncCursor}
                onScroll={syncOverlay}
              />
            </div>
          </div>
        </>
      )}
      {status}
      <DraftRecovery
        drafts={drafts}
        onRestore={(d) => void restoreDraft(d)}
        onDismiss={(d) => void dismissDraft(d)}
      />
    </div>
  )
}
