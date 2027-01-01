import { useEffect, useReducer, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  FolderOpen,
  List,
  Minimize2,
  Pencil,
  Plus,
  Rows2,
  Search,
  TerminalSquare,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import '@xterm/xterm/css/xterm.css'
import './console.css'
import type { TerminalAction } from '../shared/api'
import type { Project } from '../shared/project'
import { MAX_TERMINAL_SESSIONS, type TerminalOptions } from '../shared/terminal'
import {
  changeFontSize,
  cleanSessionName,
  DEFAULT_FONT_SIZE,
  emptyTerminalState,
  findTextMatches,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  terminalReducer,
  type TerminalTab,
  type TextMatch,
} from './terminal-state'

type Channel = { term: Terminal; fit: FitAddon }

function SessionView({
  channel,
  visible,
  focused,
  ended,
  fontSize,
  onActivate,
}: {
  channel: Channel
  visible: boolean
  focused: boolean
  ended: boolean
  fontSize: number
  onActivate: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current!
    const { term, fit } = channel
    term.open(el)
    const observer = new ResizeObserver(() => {
      if (el.clientWidth && el.clientHeight) fit.fit()
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      term.dispose()
    }
  }, [channel])
  useEffect(() => {
    channel.term.options.disableStdin = ended
  }, [channel, ended])
  useEffect(() => {
    channel.term.options.fontSize = fontSize
    const el = ref.current
    if (visible && el?.clientWidth && el?.clientHeight) channel.fit.fit()
  }, [channel, fontSize, visible])
  useEffect(() => {
    if (visible && focused) {
      channel.fit.fit()
      channel.term.focus()
    }
  }, [visible, focused, channel])
  return (
    <div
      ref={ref}
      hidden={!visible}
      className={'pty' + (visible && focused ? ' focused' : '')}
      onMouseDown={() => {
        if (!focused) onActivate()
      }}
    />
  )
}

export function ConsolePanel({ visible }: { visible: boolean }) {
  const [state, dispatch] = useReducer(terminalReducer, emptyTerminalState)
  const { tabs } = state
  const [options, setOptions] = useState<TerminalOptions>({ names: [], shells: [], cwd: '' })
  const [ready, setReady] = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const [shell, chooseShell] = useState('')
  const [project, chooseProject] = useState('')
  const [error, warn] = useState('')
  const [pending, setPending] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null)
  const [showOverview, setShowOverview] = useState(false)
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<TextMatch[]>([])
  const [matchIndex, setMatchIndex] = useState(0)
  const [searchVersion, setSearchVersion] = useState(0)
  const searchOpenRef = useRef(false)
  const searchKeyRef = useRef('')
  const searchInput = useRef<HTMLInputElement>(null)
  const sessions = useRef(new Map<string, Channel>())
  const fail = (e: unknown) => warn(String(e))

  const active = tabs.find((t) => t.id === state.activeId)
  const selectedProject = projects.find((p) => p.id === project)
  const selectedCwd = selectedProject?.root || options.cwd

  useEffect(() => {
    const api = window.nexus
    void api
      .shells()
      .then((info) => {
        setOptions(info)
        chooseShell((current) => (info.names.includes(current) ? current : (info.names[0] ?? '')))
      })
      .catch(fail)
      .finally(() => setReady(true))
    return api.listen((event) => {
      const channel = sessions.current.get(event.id)
      if (!channel) return
      if ('data' in event)
        channel.term.write(event.data, () => {
          if (searchOpenRef.current) setSearchVersion((value) => value + 1)
        })
      else {
        channel.term.options.disableStdin = true
        dispatch({ type: 'exit', id: event.id, exitCode: event.exitCode })
      }
    })
  }, [])

  // Folders can be added or removed on other pages in the meantime.
  useEffect(() => {
    if (visible) void window.nexus.projects().then(setProjects).catch(fail)
  }, [visible])

  useEffect(() => {
    const ids = new Set(tabs.map((t) => t.id))
    for (const id of sessions.current.keys()) if (!ids.has(id)) sessions.current.delete(id)
  }, [tabs])

  useEffect(() => {
    if (project && !projects.some((p) => p.id === project)) chooseProject('')
  }, [projects, project])

  useEffect(() => {
    if (active || !searchOpen) return
    searchOpenRef.current = false
    setSearchOpen(false)
    setQuery('')
    setMatches([])
    setMatchIndex(0)
    searchKeyRef.current = ''
  }, [active, searchOpen])

  useEffect(() => {
    if (!searchOpen || !query) {
      setMatches([])
      setMatchIndex(0)
      searchKeyRef.current = ''
      return
    }
    const channel = sessions.current.get(state.activeId)
    if (!channel) {
      setMatches([])
      setMatchIndex(0)
      return
    }
    const buffer = channel.term.buffer.active
    const lines: string[] = []
    for (let line = 0; line < buffer.length; line++)
      lines.push(buffer.getLine(line)?.translateToString(true) ?? '')
    const found = findTextMatches(lines, query)
    const key = query + '\0' + state.activeId
    setMatches(found)
    if (searchKeyRef.current !== key) {
      searchKeyRef.current = key
      setMatchIndex(0)
    } else setMatchIndex((current) => (found.length ? Math.min(current, found.length - 1) : 0))
  }, [searchOpen, query, state.activeId, searchVersion])

  useEffect(() => {
    if (!searchOpen) return
    const channel = sessions.current.get(state.activeId)
    if (!channel) return
    const match =
      query && matches.length ? matches[Math.min(matchIndex, matches.length - 1)] : undefined
    if (!match) {
      channel.term.clearSelection()
      return
    }
    channel.term.scrollToLine(match.line)
    channel.term.select(match.column, match.line, match.length)
  }, [searchOpen, query, state.activeId, matches, matchIndex])

  useEffect(() => {
    if (searchOpen) searchInput.current?.focus()
  }, [searchOpen])

  function send(action: TerminalAction) {
    void window.nexus.terminal(action).catch(fail)
  }

  async function create(split?: 'columns' | 'rows') {
    if (pending || !shell || tabs.length >= MAX_TERMINAL_SESSIONS) return
    warn('')
    setPending(true)
    const id = crypto.randomUUID()
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'Consolas, Menlo, monospace',
      fontSize,
      scrollback: 5000,
      theme: { background: '#111110', foreground: '#f2f1e9', cursor: '#91bfe8' },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    sessions.current.set(id, { term, fit })
    term.onData((data) => send({ type: 'write', id, data }))
    term.onResize(({ cols, rows }) => {
      send({ type: 'resize', id, cols, rows })
      // xterm 6.0.0 draws the last selection again after a resize, even if it was cleared.
      if (!term.hasSelection()) term.clearSelection()
    })
    const chosen = projects.find((p) => p.id === project)
    dispatch({
      type: 'open',
      id,
      shell,
      cwd: chosen?.root ?? options.cwd,
      ...(chosen ? { project: chosen.id } : {}),
      ...(split ? { split } : {}),
    })
    try {
      await window.nexus.terminal({
        type: 'open',
        id,
        shell,
        ...(chosen ? { project: chosen.id } : {}),
      })
    } catch (e) {
      fail(e)
      dispatch({ type: 'close', id })
    } finally {
      setPending(false)
    }
  }

  async function close(id: string) {
    if (pending) return
    warn('')
    try {
      await window.nexus.terminal({ type: 'close', id })
      dispatch({ type: 'close', id })
      setRenaming((current) => (current?.id === id ? null : current))
    } catch (e) {
      fail(e)
    }
  }

  async function addFolder() {
    if (choosing) return
    setChoosing(true)
    warn('')
    try {
      const before = new Set(projects.map((p) => p.id))
      const next = await window.nexus.pickProject()
      setProjects(next)
      const added = next.find((p) => !before.has(p.id))
      if (added) chooseProject(added.id)
    } catch (e) {
      fail(e)
    } finally {
      setChoosing(false)
    }
  }

  function beginRename(tab: TerminalTab) {
    warn('')
    setRenaming({ id: tab.id, value: tab.name })
  }

  function finishRename(save: boolean) {
    if (!renaming) return
    if (!save) {
      setRenaming(null)
      return
    }
    const name = cleanSessionName(renaming.value)
    if (!name) {
      warn('Sitzungsname: 1 bis 40 Zeichen ohne Steuer- oder Richtungszeichen.')
      return
    }
    dispatch({ type: 'rename', id: renaming.id, name })
    setRenaming(null)
    warn('')
  }

  function chooseLayout(layout: 'columns' | 'rows') {
    if (!active || pending) return
    if (state.layout === 'single') {
      void create(layout)
      return
    }
    dispatch({ type: 'layout', layout })
  }

  function collapseLayout() {
    if (state.layout !== 'single') dispatch({ type: 'layout', layout: 'single' })
  }

  function openSearch() {
    if (!active) return
    searchOpenRef.current = true
    setSearchOpen(true)
  }

  function closeSearch() {
    const channel = sessions.current.get(state.activeId)
    channel?.term.clearSelection()
    searchOpenRef.current = false
    setSearchOpen(false)
    setQuery('')
    setMatches([])
    setMatchIndex(0)
    searchKeyRef.current = ''
    if (visible && state.panes.includes(state.activeId)) channel?.term.focus()
  }

  function toggleSearch() {
    if (searchOpen) closeSearch()
    else openSearch()
  }

  function stepMatch(delta: number) {
    if (!matches.length) return
    setMatchIndex(
      (current) =>
        (Math.min(current, matches.length - 1) + delta + matches.length) % matches.length,
    )
  }

  return (
    <div className="console" hidden={!visible}>
      <div className="tools" role="toolbar" aria-label="Terminalwerkzeuge">
        <select aria-label="Shell" value={shell} onChange={(e) => chooseShell(e.target.value)}>
          {options.names.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Projektordner"
          title={selectedCwd}
          value={selectedProject ? project : ''}
          onChange={(e) => chooseProject(e.target.value)}
        >
          <option value="">NEXUS-Arbeitsordner</option>
          {projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.root}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="iconButton"
          title="Projektordner freigeben …"
          aria-label="Projektordner freigeben"
          disabled={choosing}
          onClick={() => void addFolder()}
        >
          <FolderOpen />
        </button>
        <button
          type="button"
          className="new"
          disabled={!shell || pending || tabs.length >= MAX_TERMINAL_SESSIONS}
          onClick={() => void create()}
        >
          <Plus />
          <span>Neues Terminal</span>
        </button>
        <button
          type="button"
          className="iconButton"
          title="Aktive Sitzung umbenennen"
          aria-label="Aktive Sitzung umbenennen"
          disabled={!active || pending || !!renaming}
          onClick={() => active && beginRename(active)}
        >
          <Pencil />
        </button>
        <span className="toolGroup" role="group" aria-label="Terminal teilen">
          <button
            type="button"
            className="iconButton"
            title={
              state.layout === 'single'
                ? 'Vertikal teilen · neues Terminal nebeneinander'
                : 'Nebeneinander anordnen'
            }
            aria-label="Vertikal teilen"
            aria-pressed={state.layout === 'columns'}
            disabled={
              !active ||
              pending ||
              (state.layout === 'single' && (!shell || tabs.length >= MAX_TERMINAL_SESSIONS))
            }
            onClick={() => chooseLayout('columns')}
          >
            <Columns2 />
          </button>
          <button
            type="button"
            className="iconButton"
            title={
              state.layout === 'single'
                ? 'Horizontal teilen · neues Terminal untereinander'
                : 'Untereinander anordnen'
            }
            aria-label="Horizontal teilen"
            aria-pressed={state.layout === 'rows'}
            disabled={
              !active ||
              pending ||
              (state.layout === 'single' && (!shell || tabs.length >= MAX_TERMINAL_SESSIONS))
            }
            onClick={() => chooseLayout('rows')}
          >
            <Rows2 />
          </button>
          <button
            type="button"
            className="iconButton"
            title="Teilung aufheben"
            aria-label="Einzelansicht anzeigen"
            disabled={state.layout === 'single'}
            onClick={collapseLayout}
          >
            <Minimize2 />
          </button>
        </span>
        <span className="toolGroup" role="group" aria-label="Schriftgröße">
          <button
            type="button"
            className="iconButton"
            title="Schrift verkleinern"
            aria-label="Schrift verkleinern"
            disabled={fontSize <= MIN_FONT_SIZE}
            onClick={() => setFontSize((size) => changeFontSize(size, -1))}
          >
            <ZoomOut />
          </button>
          <span className="fontSize" title="Schriftgröße">
            {fontSize} px
          </span>
          <button
            type="button"
            className="iconButton"
            title="Schrift vergrößern"
            aria-label="Schrift vergrößern"
            disabled={fontSize >= MAX_FONT_SIZE}
            onClick={() => setFontSize((size) => changeFontSize(size, 1))}
          >
            <ZoomIn />
          </button>
        </span>
        <button
          type="button"
          className="iconButton"
          title="Im Terminal suchen"
          aria-label="Im Terminal suchen"
          aria-pressed={searchOpen}
          disabled={!active}
          onClick={toggleSearch}
        >
          <Search />
        </button>
        <button
          type="button"
          className="overviewToggle"
          aria-pressed={showOverview}
          onClick={() => setShowOverview((value) => !value)}
        >
          <List />
          <span>Sitzungen ({tabs.length})</span>
        </button>
      </div>
      {error && (
        <p className="hint" role="alert">
          {error}
        </p>
      )}
      <div className="sessions" role="tablist" aria-label="Terminalsitzungen">
        {tabs.map((t) => {
          const ended = t.exit !== undefined
          return (
            <div
              key={t.id}
              className={
                'sessionTab' +
                (state.activeId === t.id ? ' selected' : '') +
                (ended ? ' ended' : ' active')
              }
            >
              {renaming?.id === t.id ? (
                <form
                  className="renameForm"
                  onSubmit={(e) => {
                    e.preventDefault()
                    finishRename(true)
                  }}
                >
                  <input
                    aria-label="Sitzungsname"
                    autoFocus
                    maxLength={40}
                    value={renaming.value}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setRenaming({ id: renaming.id, value: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault()
                        e.stopPropagation()
                        finishRename(false)
                      }
                    }}
                    onBlur={() => {
                      if (!renaming) return
                      if (cleanSessionName(renaming.value)) finishRename(true)
                      else finishRename(false)
                    }}
                  />
                </form>
              ) : (
                <button
                  type="button"
                  className="sessionName"
                  role="tab"
                  aria-selected={state.activeId === t.id}
                  aria-label={`${t.serial} · ${t.name} · ${ended ? 'Beendet' : 'Aktiv'}`}
                  title={`${t.name} · ${ended ? 'Beendet (Exit ' + t.exit + ')' : 'Aktiv'} · ${t.shell} · ${t.cwd}`}
                  onClick={() => dispatch({ type: 'select', id: t.id })}
                  onDoubleClick={() => beginRename(t)}
                >
                  <span className={'statusDot ' + (ended ? 'ended' : 'active')} aria-hidden />
                  {t.serial} · {t.name}
                  {ended ? ' · Exit ' + t.exit : ''}
                </button>
              )}
              <button
                type="button"
                title="Sitzung beenden"
                aria-label={`${t.name} beenden`}
                disabled={pending}
                onClick={() => void close(t.id)}
              >
                <X />
              </button>
            </div>
          )
        })}
      </div>
      {active && searchOpen && (
        <div className="searchBar" role="search" aria-label="Suche im Terminalverlauf">
          <Search aria-hidden />
          <input
            ref={searchInput}
            type="search"
            aria-label="Suchbegriff"
            placeholder="Im Verlauf suchen …"
            maxLength={100}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                closeSearch()
              } else if (e.key === 'Enter') {
                e.preventDefault()
                stepMatch(e.shiftKey ? -1 : 1)
              }
            }}
          />
          <span className="matchCount" aria-live="polite">
            {query
              ? `${matches.length ? Math.min(matchIndex, matches.length - 1) + 1 : 0} / ${matches.length}`
              : '0 / 0'}
          </span>
          <button
            type="button"
            title="Vorheriger Treffer"
            aria-label="Vorheriger Treffer"
            disabled={!matches.length}
            onClick={() => stepMatch(-1)}
          >
            <ChevronUp />
          </button>
          <button
            type="button"
            title="Nächster Treffer"
            aria-label="Nächster Treffer"
            disabled={!matches.length}
            onClick={() => stepMatch(1)}
          >
            <ChevronDown />
          </button>
          <button
            type="button"
            title="Suche schließen"
            aria-label="Suche schließen"
            onClick={closeSearch}
          >
            <X />
          </button>
        </div>
      )}
      <div className={'terminalViews layout-' + state.layout}>
        {!tabs.length ? (
          <div className="emptyTerm">
            <TerminalSquare size={36} />
            <h2>Lokales Terminal</h2>
            {!ready ? (
              <p>Shells werden gesucht …</p>
            ) : options.names.length ? (
              <>
                <p>Wähle eine Shell und öffne ein neues Terminal.</p>
                <p>Deine Befehle laufen mit deinen Benutzerrechten im Projektordner.</p>
              </>
            ) : (
              <p>Keine unterstützte Shell gefunden.</p>
            )}
          </div>
        ) : (
          tabs.map((t) => {
            const channel = sessions.current.get(t.id)
            if (!channel) return null
            const shown = visible && state.panes.includes(t.id)
            return (
              <SessionView
                key={t.id}
                channel={channel}
                visible={shown}
                focused={state.activeId === t.id}
                ended={t.exit !== undefined}
                fontSize={fontSize}
                onActivate={() => dispatch({ type: 'select', id: t.id })}
              />
            )
          })
        )}
        {showOverview && (
          <div className="overview" role="region" aria-label="Sitzungsübersicht">
            <div className="overviewHead">
              <strong>Sitzungsübersicht</strong>
              <small>
                {tabs.filter((t) => t.exit === undefined).length} aktiv ·{' '}
                {tabs.filter((t) => t.exit !== undefined).length} beendet
              </small>
            </div>
            {!tabs.length ? (
              <p className="overviewEmpty">Keine Sitzungen.</p>
            ) : (
              <ul>
                {tabs.map((t) => {
                  const ended = t.exit !== undefined
                  return (
                    <li
                      key={t.id}
                      className={
                        (ended ? 'ended' : 'active') + (state.activeId === t.id ? ' focused' : '')
                      }
                    >
                      <button
                        type="button"
                        className="overviewMain"
                        title={`${t.name} · ${ended ? 'Beendet (Exit ' + t.exit + ')' : 'Aktiv'} · ${t.shell} · ${t.cwd}`}
                        onClick={() => dispatch({ type: 'select', id: t.id })}
                      >
                        <span className={'statusDot ' + (ended ? 'ended' : 'active')} aria-hidden />
                        <span className="overviewText">
                          <strong>
                            {t.serial} · {t.name}
                          </strong>
                          <small>
                            {ended ? 'Beendet · Exit ' + t.exit : 'Aktiv'} · {t.shell} · {t.cwd}
                          </small>
                        </span>
                      </button>
                      <button
                        type="button"
                        title="Sitzung umbenennen"
                        aria-label={`${t.name} umbenennen`}
                        disabled={pending}
                        onClick={() => beginRename(t)}
                      >
                        <Pencil />
                      </button>
                      <button
                        type="button"
                        title="Sitzung beenden"
                        aria-label={`${t.name} beenden`}
                        disabled={pending}
                        onClick={() => void close(t.id)}
                      >
                        <X />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </div>
      <small className="shellNote">
        Von dir gestartet · Läuft im Hintergrund weiter, auch nach einem Notstopp. × beendet die
        Sitzung.
      </small>
    </div>
  )
}
