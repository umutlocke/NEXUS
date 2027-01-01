import { MAX_TERMINAL_SESSIONS } from '../shared/terminal'
import { clearName } from '../shared/text'

export const MAX_SESSION_NAME = 40
export const MAX_SEARCH_MATCHES = 1000
export const DEFAULT_FONT_SIZE = 14
export const MIN_FONT_SIZE = 10
export const MAX_FONT_SIZE = 24

export function changeFontSize(current: number, delta: number) {
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, current + delta))
}

export type TerminalLayout = 'single' | 'columns' | 'rows'
export type TerminalTab = {
  id: string
  name: string
  serial: number
  shell: string
  cwd: string
  project?: string
  exit?: number
}
export type TerminalState = {
  tabs: TerminalTab[]
  activeId: string
  panes: string[]
  layout: TerminalLayout
  nextSerial: number
}
export const emptyTerminalState: TerminalState = {
  tabs: [],
  activeId: '',
  panes: [],
  layout: 'single',
  nextSerial: 1,
}
export type TerminalStateAction =
  | {
      type: 'open'
      id: string
      shell: string
      cwd: string
      project?: string
      split?: 'columns' | 'rows'
    }
  | { type: 'select'; id: string }
  | { type: 'close'; id: string }
  | { type: 'exit'; id: string; exitCode: number }
  | { type: 'rename'; id: string; name: string }
  | { type: 'layout'; layout: TerminalLayout }

export function cleanSessionName(input: string): string | null {
  const value = input.trim()
  if (!value || value.length > MAX_SESSION_NAME || !clearName(value)) return null
  return value
}

export function terminalReducer(state: TerminalState, action: TerminalStateAction): TerminalState {
  switch (action.type) {
    case 'open': {
      if (state.tabs.length >= MAX_TERMINAL_SESSIONS || state.tabs.some((t) => t.id === action.id))
        return state
      const tab: TerminalTab = {
        id: action.id,
        name: action.shell,
        serial: state.nextSerial,
        shell: action.shell,
        cwd: action.cwd,
        ...(action.project ? { project: action.project } : {}),
      }
      const tabs = [...state.tabs, tab]
      const base =
        state.activeId && state.tabs.some((t) => t.id === state.activeId)
          ? state.activeId
          : state.tabs[tabs.length - 2]?.id
      if (action.split && base && base !== tab.id) {
        return {
          ...state,
          tabs,
          activeId: tab.id,
          panes: [base, tab.id],
          layout: action.split,
          nextSerial: state.nextSerial + 1,
        }
      }
      return {
        ...state,
        tabs,
        activeId: tab.id,
        panes: [tab.id],
        layout: 'single',
        nextSerial: state.nextSerial + 1,
      }
    }
    case 'select': {
      if (!state.tabs.some((t) => t.id === action.id) || state.activeId === action.id) return state
      if (state.layout === 'single') return { ...state, activeId: action.id, panes: [action.id] }
      if (state.panes.includes(action.id)) return { ...state, activeId: action.id }
      const panes = [...state.panes]
      const at = panes.indexOf(state.activeId)
      if (at < 0) {
        if (!panes.length)
          return { ...state, activeId: action.id, panes: [action.id], layout: 'single' }
        panes[0] = action.id
      } else panes[at] = action.id
      return { ...state, activeId: action.id, panes }
    }
    case 'close': {
      const index = state.tabs.findIndex((t) => t.id === action.id)
      if (index < 0) return state
      const tabs = state.tabs.filter((t) => t.id !== action.id)
      const visible = state.panes.includes(action.id)
      const active = state.activeId === action.id
      if (!visible && !active) return { ...state, tabs }
      if (state.layout === 'single') {
        let activeId = state.activeId
        if (active || !tabs.some((t) => t.id === activeId)) {
          const next = tabs[index] ?? tabs[index - 1]
          activeId = next?.id ?? ''
        }
        return {
          ...state,
          tabs,
          activeId,
          panes: activeId ? [activeId] : [],
          layout: 'single',
        }
      }
      const panes = state.panes.filter((id) => id !== action.id)
      if (panes.length >= 2) {
        const activeId = panes.includes(state.activeId) ? state.activeId : panes[0]!
        return { ...state, tabs, activeId, panes, layout: state.layout }
      }
      let activeId = panes[0]
      if (!activeId) {
        const next = tabs[index] ?? tabs[index - 1]
        activeId = next?.id ?? ''
      }
      return {
        ...state,
        tabs,
        activeId,
        panes: activeId ? [activeId] : [],
        layout: 'single',
      }
    }
    case 'exit':
      if (!state.tabs.some((t) => t.id === action.id)) return state
      return {
        ...state,
        tabs: state.tabs.map((t) => (t.id === action.id ? { ...t, exit: action.exitCode } : t)),
      }
    case 'rename': {
      const name = cleanSessionName(action.name)
      if (!name || !state.tabs.some((t) => t.id === action.id)) return state
      return {
        ...state,
        tabs: state.tabs.map((t) => (t.id === action.id ? { ...t, name } : t)),
      }
    }
    case 'layout': {
      if (action.layout === 'single') {
        if (state.layout === 'single') return state
        const panes = state.activeId ? [state.activeId] : state.panes.slice(0, 1)
        return { ...state, layout: 'single', panes, activeId: panes[0] ?? '' }
      }
      if (state.layout === 'single' || state.panes.length < 2) return state
      return { ...state, layout: action.layout }
    }
  }
}

export type TextMatch = { line: number; column: number; length: number }

export function findTextMatches(lines: readonly string[], query: string): TextMatch[] {
  if (!query) return []
  const needle = query.toLowerCase()
  const matches: TextMatch[] = []
  for (let line = 0; line < lines.length && matches.length < MAX_SEARCH_MATCHES; line++) {
    const text = lines[line] ?? ''
    const haystack = text.toLowerCase()
    let from = 0
    while (matches.length < MAX_SEARCH_MATCHES) {
      const column = haystack.indexOf(needle, from)
      if (column < 0) break
      matches.push({ line, column, length: query.length })
      from = column + Math.max(1, needle.length)
    }
  }
  return matches
}
