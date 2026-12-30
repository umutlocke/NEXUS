import { expect, it } from 'vitest'
import {
  activateTab,
  activeTab,
  closeTab,
  dirtyTabs,
  editTab,
  emptyTabs,
  fromSession,
  isDirty,
  makeTab,
  maxClosed,
  maxTabs,
  openTab,
  redoEdit,
  restoreClosed,
  revertTab,
  toSession,
  undoEdit,
  updateTab,
  applyDraft,
  markSaved,
} from '../shared/editor-tabs'
import type { EditorDraft } from '../shared/editor'

const tab = (path: string, text = 'a\n') => makeTab({ path, text, baseVersion: 'a'.repeat(64) })

it('öffnet mehrere Dateien in eigenen Tabs und behält je Datei den Cursor', () => {
  let state = emptyTabs()
  state = openTab(state, tab('src/a.ts', 'a\n'))
  state = openTab(state, tab('src/b.ts', 'b\n'))
  expect(state.tabs.map((t) => t.path)).toEqual(['src/a.ts', 'src/b.ts'])
  expect(state.active).toBe('src/b.ts')
  state = editTab(state, 'src/a.ts', 'a\nx', { line: 2, column: 2, offset: 3 })
  state = activateTab(state, 'src/a.ts')
  state = activateTab(state, 'src/b.ts')
  expect(activeTab(state)?.path).toBe('src/b.ts')
  expect(state.tabs.find((t) => t.path === 'src/a.ts')?.cursor).toEqual({
    line: 2,
    column: 2,
    offset: 3,
  })
  // Opening an already open file only activates it and does not discard edits.
  state = openTab(state, tab('src/a.ts', 'neu'))
  expect(state.tabs).toHaveLength(2)
  expect(activeTab(state)?.text).toBe('a\nx')
})

it('kennzeichnet ungespeicherte Änderungen und speichert sauber', () => {
  let state = openTab(emptyTabs(), tab('a.ts'))
  expect(isDirty(activeTab(state)!)).toBe(false)
  state = editTab(state, 'a.ts', 'geändert', { line: 1, column: 2, offset: 1 })
  expect(isDirty(activeTab(state)!)).toBe(true)
  expect(dirtyTabs(state)).toHaveLength(1)
  state = markSaved(state, 'a.ts', 'geändert', 'b'.repeat(64))
  expect(isDirty(activeTab(state)!)).toBe(false)
  expect(dirtyTabs(state)).toHaveLength(0)
  expect(activeTab(state)?.baseVersion).toBe('b'.repeat(64))
})

it('schließt Tabs, wählt einen Nachbarn und stellt geschlossene Tabs wieder her', () => {
  let state = emptyTabs()
  for (const path of ['a', 'b', 'c']) state = openTab(state, tab(path))
  state = activateTab(state, 'b')
  state = closeTab(state, 'b')
  expect(state.tabs.map((t) => t.path)).toEqual(['a', 'c'])
  expect(state.active).toBe('c')
  state = closeTab(state, 'c')
  expect(state.active).toBe('a')
  const restored = restoreClosed(state)
  expect(restored.restored?.path).toBe('c')
  expect(restored.state.tabs.map((t) => t.path)).toEqual(['a', 'c'])
  expect(restored.state.active).toBe('c')
  const second = restoreClosed(restored.state, 'b')
  expect(second.state.tabs.map((t) => t.path)).toEqual(['a', 'b', 'c'])
  expect(restoreClosed(second.state, 'fehlt').restored).toBeUndefined()
})

it('begrenzt Tabs und den Wiederherstellungsstapel', () => {
  let state = emptyTabs()
  for (let i = 0; i < maxTabs; i++) state = openTab(state, tab('f' + i))
  state = openTab(state, tab('letzte'))
  expect(state.tabs).toHaveLength(maxTabs)
  expect(state.tabs.at(-1)?.path).toBe('letzte')
  expect(state.tabs[0].path).toBe('f1')
  let restored = emptyTabs()
  for (let i = 0; i < maxClosed + 5; i++)
    restored = closeTab(openTab(restored, tab('c' + i)), 'c' + i)
  expect(restored.closed).toHaveLength(maxClosed)
  expect(restoreClosed(openTab(emptyTabs(), tab('x'))).restored).toBeUndefined()
})

it('führt Rückgängig und Wiederholen je Tab getrennt', () => {
  let state = openTab(emptyTabs(), tab('a.ts', 'start'))
  state = editTab(state, 'a.ts', 'start1', { line: 1, column: 7, offset: 6 })
  state = editTab(state, 'a.ts', 'start12', { line: 1, column: 8, offset: 7 })
  expect(activeTab(state)?.undo).toHaveLength(2)
  state = undoEdit(state, 'a.ts')
  expect(activeTab(state)?.text).toBe('start1')
  state = undoEdit(state, 'a.ts')
  expect(activeTab(state)?.text).toBe('start')
  expect(undoEdit(state, 'a.ts')).toBe(state)
  state = redoEdit(state, 'a.ts')
  expect(activeTab(state)?.text).toBe('start1')
  state = editTab(state, 'a.ts', 'neu', { line: 1, column: 1 })
  expect(activeTab(state)?.redo).toEqual([])
  expect(revertTab(state, 'a.ts').tabs[0].text).toBe('start')
})

it('übernimmt Entwürfe und stellt eine Sitzung nur für dasselbe Projekt wieder her', () => {
  let state = openTab(emptyTabs(), tab('a.ts', 'alt'))
  state = editTab(state, 'a.ts', 'entwurf', { line: 2, column: 3, offset: 4 }, { mergeKey: 'x' })
  const draft: EditorDraft = {
    project: '11111111-1111-4111-8111-111111111111',
    path: 'a.ts',
    text: 'wiederhergestellt',
    baseText: 'alt',
    baseRaw: 'alt',
    baseVersion: 'c'.repeat(64),
    cursor: { line: 1, column: 4 },
    encoding: 'utf-8',
    bom: true,
    eol: 'mixed',
    updated: Date.now(),
  }
  const applied = applyDraft(state.tabs[0], draft)
  expect(applied.text).toBe('wiederhergestellt')
  expect(applied.baseText).toBe('alt')
  expect(applied.bom).toBe(true)
  expect(applied.eol).toBe('mixed')
  const saved = toSession({ ...state, tabs: [applied, tab('b.ts')], active: 'b.ts' }, draft.project)
  expect(saved.tabs.map((t) => t.path)).toEqual(['a.ts', 'b.ts'])
  const restored = fromSession(draft.project, saved, (path) =>
    path === 'a.ts' ? applied : path === 'b.ts' ? tab('b.ts') : null,
  )
  expect(restored.tabs.map((t) => t.path)).toEqual(['a.ts', 'b.ts'])
  expect(restored.active).toBe('b.ts')
  expect(
    fromSession('22222222-2222-4222-8222-222222222222', saved, () => tab('a.ts')).tabs,
  ).toEqual([])
  // Missing files are skipped and active falls back to the first restored tab.
  const partial = fromSession(draft.project, saved, (path) => (path === 'a.ts' ? applied : null))
  expect(partial.tabs.map((t) => t.path)).toEqual(['a.ts'])
  expect(partial.active).toBe('a.ts')
})

it('behält den Cursor bei einer Tab-Aktualisierung', () => {
  let state = openTab(emptyTabs(), tab('a.ts'))
  state = updateTab(state, 'a.ts', { cursor: { line: 3, column: 2 } })
  expect(activeTab(state)?.cursor).toEqual({ line: 3, column: 2 })
  expect(updateTab(state, 'fehlt', { text: 'x' })).toBe(state)
})
