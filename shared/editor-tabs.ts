import type {
  EditorCursor,
  EditorDraft,
  EditorEncoding,
  EditorEol,
  EditorSessionInput,
} from './editor'
const normalizeNewlines = (text: string) => text.replace(/\r\n|\r/g, '\n')

export type EditorTab = {
  path: string
  rawBase: string
  baseText: string
  text: string
  baseVersion: string
  cursor: EditorCursor
  scrollTop: number
  encoding: EditorEncoding
  bom: boolean
  eol: EditorEol
  undo: string[]
  redo: string[]
  merge?: string
  sourceUndo: boolean
}

export type ClosedTab = { tab: EditorTab; index: number }
export type EditorTabsState = { tabs: EditorTab[]; active: string; closed: ClosedTab[] }

export const maxTabs = 24
export const maxClosed = 20
export const maxHistory = 200

export const emptyTabs = (): EditorTabsState => ({ tabs: [], active: '', closed: [] })
export const isDirty = (tab: Pick<EditorTab, 'baseText' | 'text'>) => tab.text !== tab.baseText
export const activeTab = (state: EditorTabsState) =>
  state.tabs.find((tab) => tab.path === state.active)
export const dirtyTabs = (state: EditorTabsState) => state.tabs.filter(isDirty)

export function makeTab(input: {
  path: string
  text: string
  baseVersion: string
  encoding?: EditorEncoding
  bom?: boolean
  eol?: EditorEol
  cursor?: EditorCursor
  scrollTop?: number
  rawText?: string
}): EditorTab {
  const normalized = normalizeNewlines(input.text)
  return {
    path: input.path,
    rawBase: input.rawText ?? input.text,
    baseText: normalized,
    text: normalized,
    baseVersion: input.baseVersion,
    cursor: input.cursor ?? { line: 1, column: 1, offset: 0 },
    scrollTop: input.scrollTop ?? 0,
    encoding: input.encoding ?? 'utf-8',
    bom: input.bom ?? false,
    eol: input.eol ?? 'lf',
    undo: [],
    redo: [],
    sourceUndo: false,
  }
}

export function activateTab(state: EditorTabsState, path: string): EditorTabsState {
  if (!state.tabs.some((tab) => tab.path === path)) return state
  return state.active === path ? state : { ...state, active: path }
}

export function openTab(state: EditorTabsState, tab: EditorTab): EditorTabsState {
  const existing = state.tabs.find((item) => item.path === tab.path)
  if (existing) return activateTab(state, tab.path)
  const tabs = [...state.tabs, tab]
  const dropped = tabs.length > maxTabs ? tabs.splice(0, tabs.length - maxTabs) : []
  return {
    tabs,
    active: tab.path,
    closed: state.closed.filter((entry) => !dropped.some((d) => d.path === entry.tab.path)),
  }
}

export function updateTab(
  state: EditorTabsState,
  path: string,
  patch: Partial<EditorTab>,
): EditorTabsState {
  if (!state.tabs.some((tab) => tab.path === path)) return state
  return {
    ...state,
    tabs: state.tabs.map((tab) => (tab.path === path ? { ...tab, ...patch, path } : tab)),
  }
}

export function closeTab(state: EditorTabsState, path: string): EditorTabsState {
  const index = state.tabs.findIndex((tab) => tab.path === path)
  if (index < 0) return state
  const tab = state.tabs[index]
  const tabs = state.tabs.filter((item) => item.path !== path)
  const active =
    state.active === path ? (tabs[Math.min(index, tabs.length - 1)]?.path ?? '') : state.active
  const closed = [...state.closed.filter((entry) => entry.tab.path !== path), { tab, index }].slice(
    -maxClosed,
  )
  return { tabs, active, closed }
}

export function restoreClosed(
  state: EditorTabsState,
  path?: string,
): { state: EditorTabsState; restored?: EditorTab } {
  const index = path
    ? state.closed.findIndex((entry) => entry.tab.path === path)
    : state.closed.length - 1
  if (index < 0) return { state }
  const entry = state.closed[index]
  if (state.tabs.some((tab) => tab.path === entry.tab.path))
    return {
      state: { ...state, closed: state.closed.filter((_, i) => i !== index) },
    }
  if (state.tabs.length >= maxTabs) return { state }
  const tabs = [...state.tabs]
  tabs.splice(Math.min(entry.index, tabs.length), 0, entry.tab)
  return {
    restored: entry.tab,
    state: {
      tabs,
      active: entry.tab.path,
      closed: state.closed.filter((_, i) => i !== index),
    },
  }
}

/** Applies an edit and keeps the cursor. Consecutive edits with the same key share one undo step. */
export function editTab(
  state: EditorTabsState,
  path: string,
  text: string,
  cursor: EditorCursor,
  options: { mergeKey?: string } = {},
): EditorTabsState {
  const tab = state.tabs.find((item) => item.path === path)
  if (!tab) return state
  if (text === tab.text) return updateTab(state, path, { cursor })
  const merge = !!options.mergeKey && tab.merge === options.mergeKey && tab.undo.length > 0
  let undo = tab.undo
  if (!merge) {
    undo = [...tab.undo, tab.text]
    if (undo.length > maxHistory) undo = undo.slice(undo.length - maxHistory)
  }
  return updateTab(state, path, {
    text,
    cursor,
    undo,
    redo: [],
    merge: options.mergeKey,
  })
}

export function undoEdit(
  state: EditorTabsState,
  path: string,
  cursor?: EditorCursor,
): EditorTabsState {
  const tab = state.tabs.find((item) => item.path === path)
  if (!tab || !tab.undo.length) return state
  const previous = tab.undo[tab.undo.length - 1]
  return updateTab(state, path, {
    text: previous,
    undo: tab.undo.slice(0, -1),
    redo: [...tab.redo, tab.text].slice(-maxHistory),
    merge: undefined,
    ...(cursor ? { cursor } : {}),
  })
}

export function redoEdit(
  state: EditorTabsState,
  path: string,
  cursor?: EditorCursor,
): EditorTabsState {
  const tab = state.tabs.find((item) => item.path === path)
  if (!tab || !tab.redo.length) return state
  const next = tab.redo[tab.redo.length - 1]
  return updateTab(state, path, {
    text: next,
    redo: tab.redo.slice(0, -1),
    undo: [...tab.undo, tab.text].slice(-maxHistory),
    merge: undefined,
    ...(cursor ? { cursor } : {}),
  })
}

export function markSaved(
  state: EditorTabsState,
  path: string,
  text: string,
  version: string,
  rawText?: string,
  sourceUndo = false,
) {
  const normalized = normalizeNewlines(text)
  return updateTab(state, path, {
    text: normalized,
    baseText: normalized,
    rawBase: rawText ?? text,
    baseVersion: version,
    undo: [],
    redo: [],
    merge: undefined,
    sourceUndo,
  })
}

export function revertTab(state: EditorTabsState, path: string, cursor?: EditorCursor) {
  const tab = state.tabs.find((item) => item.path === path)
  if (!tab) return state
  return updateTab(state, path, {
    text: tab.baseText,
    cursor: cursor ?? { line: 1, column: 1, offset: 0 },
    undo: [],
    redo: [],
    merge: undefined,
  })
}

export function applyDraft(base: EditorTab, draft: EditorDraft): EditorTab {
  return {
    ...base,
    baseVersion: draft.baseVersion,
    baseText: draft.baseText,
    rawBase: draft.baseRaw,
    text: draft.text,
    cursor: draft.cursor,
    encoding: draft.encoding,
    bom: draft.bom,
    eol: draft.eol,
    undo: [],
    redo: [],
    sourceUndo: false,
  }
}

export function toSession(state: EditorTabsState, project: string): EditorSessionInput {
  const active = state.tabs.some((tab) => tab.path === state.active)
    ? state.active
    : (state.tabs[0]?.path ?? '')
  return {
    project,
    tabs: state.tabs.map((tab) => ({
      path: tab.path,
      cursor: tab.cursor,
      scrollTop: tab.scrollTop,
    })),
    active,
    closed: state.closed.map((entry) => entry.tab.path),
  }
}

export function fromSession(
  project: string,
  session: EditorSessionInput,
  load: (path: string) => EditorTab | null,
): EditorTabsState {
  if (session.project !== project) return emptyTabs()
  const tabs: EditorTab[] = []
  for (const saved of session.tabs) {
    if (tabs.length >= maxTabs) break
    const tab = load(saved.path)
    if (!tab) continue
    tabs.push({ ...tab, cursor: saved.cursor, scrollTop: saved.scrollTop })
  }
  const active = tabs.some((tab) => tab.path === session.active)
    ? session.active
    : (tabs[0]?.path ?? '')
  return { tabs, active, closed: [] }
}
