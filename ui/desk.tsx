import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as Press,
  type PointerEvent as Point,
  type ReactNode,
} from 'react'
import {
  BookOpen,
  Columns2,
  Files,
  FolderOpen,
  Kanban,
  LayoutDashboard,
  LayoutPanelLeft,
  ListChecks,
  Maximize2,
  MessageSquare,
  Minimize2,
  Network,
  PanelBottom,
  PanelLeft,
  Plus,
  Rows2,
  Search,
  Square,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import type { Snapshot } from '../shared/api'
import { labels } from '../shared/models'
import type { Project } from '../shared/project'
import type { Hit } from '../shared/results'
import { Backup } from './backup'
import { Board } from './board'
import { Chats } from './chats'
import { Connections } from './connections'
import { Dashboard } from './dashboard'
import { HaltButton } from './emergency'
import { Library } from './library'
import { Results } from './results'
import {
  condition,
  decisions,
  folder,
  pair,
  reason,
  running,
  timeline,
  useSummary,
  type Goal,
  type Problem,
} from './desk-data'
import * as desk from './desk-layout'
import { docks, viewNames, views, type Dock, type Layout, type Tab, type View } from './desk-layout'
import { AgentPane, Decisions, Entries, Gone, Processes, ProjectPane } from './desk-panels'
import './desk.css'

const GraphView = lazy(async () => ({ default: (await import('./network.js')).Network }))
const store = 'desk-layout'
const favorite = 'desk-favorite'
const icons = {
  dash: LayoutDashboard,
  board: Kanban,
  chats: MessageSquare,
  graph: Network,
  library: BookOpen,
  results: Files,
  agent: UserRound,
  room: Users,
  project: FolderOpen,
}
const dockNames: Record<Dock, string> = {
  terminal: 'Terminal',
  errors: 'Fehler',
  processes: 'Prozesse',
  events: 'Ereignisse',
  links: 'Verbindungen',
  data: 'Daten',
}
const shapes = [
  ['focus', 'Ein Bereich'],
  ['pair', 'Zwei Mitarbeiter'],
  ['team', 'Zwei Mitarbeiter und Chat'],
] as const
const mac = navigator.platform.startsWith('Mac')
const ctrl = mac ? 'Cmd' : 'Strg'
const shortcuts = [
  [ctrl + '+K', 'Öffnen und Befehle suchen'],
  ['F6', 'Zum nächsten Bereich, auch aus dem Terminal'],
  [ctrl + '+1 bis 6', 'Bereich direkt wählen'],
  [ctrl + '+Bild auf/ab', 'Tab wechseln'],
  [ctrl + '+B', 'Navigation ein- oder ausblenden'],
  [ctrl + '+J', 'Unteren Bereich ein- oder ausblenden'],
  [ctrl + '+Umschalt+E', 'Entscheidungen ein- oder ausblenden'],
  [ctrl + '+Umschalt+X', 'Notstopp'],
]
const percent = (n: number) => n * 100 + '%'
const split = (t: Tab) => t.split(':') as [keyof typeof icons, string | undefined]

/** Shows an element that is kept elsewhere, so the terminals survive every change of view. */
export function Slot({ node }: { node: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current!.append(node)
    return () => node.remove()
  }, [node])
  return <div ref={ref} className="deskSlot" />
}

function Grip({
  label,
  vertical,
  value,
  min,
  max,
  step,
  style,
  set,
  drag,
}: {
  label: string
  /** The line stands upright and moves sideways. */
  vertical: boolean
  value: number
  min: number
  max: number
  step: number
  style?: CSSProperties
  set: (value: number) => void
  drag: (e: Point<HTMLDivElement>) => void
}) {
  function press(e: Press) {
    const [less, more] = vertical ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    const next =
      e.key === less
        ? value - step
        : e.key === more
          ? value + step
          : e.key === 'Home'
            ? min
            : e.key === 'End'
              ? max
              : undefined
    if (next === undefined) return
    e.preventDefault()
    set(Math.min(max, Math.max(min, next)))
  }
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(value)}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      className={'deskGrip ' + (vertical ? 'upright' : 'level')}
      style={style}
      onKeyDown={press}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e)
      }}
    />
  )
}

type Choice = { key: string; label: string; hint: string; tab?: Tab; run?: () => void }
function Palette({
  choices,
  pick,
  close,
}: {
  choices: Choice[]
  pick: (c: Choice, beside: boolean) => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [query, search] = useState('')
  const [at, move] = useState(0)
  useEffect(() => ref.current?.showModal(), [])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = choices
    .filter((c) => words.every((w) => (c.label + ' ' + c.hint).toLowerCase().includes(w)))
    .slice(0, 50)
  const index = Math.min(at, found.length - 1)
  useEffect(() => {
    ref.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <dialog ref={ref} className="deskPalette" aria-label="Öffnen" onClose={close}>
      <input
        role="combobox"
        aria-label="Öffnen und Befehle"
        aria-expanded
        aria-controls="deskChoices"
        aria-activedescendant={found[index] ? 'deskChoice' + index : undefined}
        placeholder="Mitarbeiter, Chat, Projekt, Aufgabe oder Befehl"
        value={query}
        onChange={(e) => {
          search(e.target.value)
          move(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const step = e.key === 'ArrowDown' ? 1 : -1
            if (found.length) move((index + step + found.length) % found.length)
          } else if (e.key === 'Enter' && found[index]) {
            e.preventDefault()
            pick(found[index], e.shiftKey)
          }
        }}
      />
      <div id="deskChoices" role="listbox" aria-label="Treffer">
        {found.map((c, i) => (
          <div
            key={c.key}
            id={'deskChoice' + i}
            role="option"
            aria-selected={i === index}
            onPointerMove={() => i !== index && move(i)}
            onClick={(e) => pick(c, e.shiftKey)}
          >
            <span>{c.label}</span>
            <small>{c.hint}</small>
          </div>
        ))}
        {!found.length && <p className="deskEmpty">Keine Treffer</p>}
      </div>
      <small>Eingabe öffnet · mit Umschalt daneben in einem neuen Bereich · Esc schließt</small>
    </dialog>
  )
}

export type DeskProps = {
  data: Snapshot
  hidden: boolean
  /** Holds the one terminal panel of the app. */
  terminal: HTMLElement
  showTerminal: (visible: boolean) => void
  /** The project window is open. Its changes are read when it closes. */
  editing: boolean
  openRun: (id: string) => void
  compose: () => void
  manage: () => void
  projects: () => void
  share: (hit: Hit) => void
}

export function Desk(props: DeskProps) {
  const { data, hidden, terminal, showTerminal, editing, openRun, compose, manage } = props
  const [layout, set] = useState<Layout>(() => desk.restore(localStorage.getItem(store)))
  const [folders, list] = useState<Project[]>([])
  const [problems, record] = useState<Problem[]>([])
  const [notice, tell] = useState('')
  const [searching, search] = useState(false)
  const [drawer, pull] = useState<'nav' | 'side' | ''>('')
  const [dragged, drag] = useState<Tab>()
  const [space, measure] = useState({ w: 1200, h: 600 })
  const [whole, measureWhole] = useState({ w: 1200, h: 700 })
  // Pages are created on first sight and then stay, so drafts survive a change of tabs.
  const [visited, visit] = useState<Tab[]>([])
  const [items, target] = useState<Partial<Record<Tab, { item: string; n: number }>>>({})
  const root = useRef<HTMLDivElement>(null)
  const center = useRef<HTMLDivElement>(null)
  const fail = (e: unknown) => {
    record((old) => [...old.slice(-49), { time: Date.now(), text: reason(e) }])
    tell(reason(e))
  }
  const summary = useSummary(data, hidden, fail)
  const waiting = useMemo(() => decisions(summary), [summary])
  const events = useMemo(
    () => timeline(data.runs, summary, problems),
    [data.runs, summary, problems],
  )
  const errors = events.filter((e) => e.bad)
  const fresh = errors.filter((e) => e.time > layout.seen).length

  const saved = useRef(layout)
  saved.current = layout
  useEffect(() => {
    const timer = setTimeout(() => localStorage.setItem(store, JSON.stringify(layout)), 200)
    return () => clearTimeout(timer)
  }, [layout])
  useEffect(() => {
    const flush = () => localStorage.setItem(store, JSON.stringify(saved.current))
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])
  useEffect(() => {
    if (hidden || editing) return
    window.nexus.projects().then(list).catch(fail)
  }, [hidden, editing])
  useEffect(() => {
    const watch = new ResizeObserver(() => {
      const a = center.current!,
        b = root.current!
      // A hidden page has no size. The last one stays valid.
      if (a.clientWidth) measure({ w: a.clientWidth, h: a.clientHeight })
      if (b.clientWidth) measureWhole({ w: b.clientWidth, h: b.clientHeight })
    })
    watch.observe(center.current!)
    watch.observe(root.current!)
    return () => watch.disconnect()
  }, [])
  const narrow = whole.w < 1100
  const navOpen = narrow ? drawer === 'nav' : layout.nav.open
  const sideOpen = narrow ? drawer === 'side' : layout.side.open
  const dockTab = layout.dock.tab
  const terminalOn = !hidden && layout.dock.open && dockTab === 'terminal'
  useEffect(() => {
    showTerminal(terminalOn)
  }, [terminalOn])

  const areas = desk.groups(layout.root)
  const { boxes, handles } = desk.place(layout.root)
  const crowded = areas.length > 1 && !desk.fits(layout.root, space.w, space.h)
  const single = areas.length > 1 && (layout.single || crowded)
  const current = desk.focused(layout)
  const shown = areas
    .filter((g) => g.active && (!single || g.id === layout.focus))
    .map((g) => g.active as Tab)
  useEffect(() => {
    if (hidden) return
    const all = desk.tabs(layout.root)
    visit((old) => {
      const next = [...new Set([...old, ...shown])].filter((t) => all.includes(t))
      return next.length === old.length && next.every((t, i) => t === old[i]) ? old : next
    })
  }, [shown.join(), layout.root, hidden])

  function focusTab(id = '') {
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLElement>(
          '[data-region="area"]' + (id && `[data-area="${id}"]`) + ' [aria-selected=true]',
        )
        ?.focus(),
    )
  }
  /** Splits as wanted, or turned if only that leaves enough room in every area. */
  function divide(tab: Tab, dir: 'row' | 'column', target?: string) {
    const turned = dir === 'row' ? 'column' : 'row'
    const at = [target ?? layout.focus]
    // Without a chosen place the largest area may give way as well.
    if (!target) {
      const size = ({ box }: (typeof boxes)[number]) => box.w * space.w * box.h * space.h
      at.push([...boxes].sort((a, b) => size(b) - size(a))[0].group.id)
    }
    const tries = at.flatMap((id) =>
      ([dir, turned] as const).map((d) => desk.split(layout, tab, d, id)),
    )
    return tries.find((next) => desk.fits(next.root, space.w, space.h)) ?? tries[0]
  }
  function open(tab: Tab, beside = false) {
    const next = beside ? divide(tab, 'row') : desk.open(layout, tab)
    if (!desk.holder(next.root, tab)) {
      tell('Höchstens ' + desk.maxTabs + ' Tabs. Bitte zuerst einen schließen.')
      return
    }
    tell(
      beside && desk.groups(next.root).length === areas.length && areas.length >= desk.maxGroups
        ? 'Höchstens ' + desk.maxGroups + ' Bereiche nebeneinander.'
        : '',
    )
    pull('')
    const [kind, id] = split(tab)
    set(kind === 'project' ? { ...next, project: id! } : next)
    focusTab(next.focus)
  }
  function go(goal: Goal) {
    if ('run' in goal) return openRun(goal.run)
    const { tab, item } = goal
    if (item) {
      const draft = root.current?.querySelector<HTMLTextAreaElement>(
        `[id="desk-${tab}"] .composer textarea`,
      )
      if (draft?.value.trim() && !window.confirm('Den Entwurf in diesem Chat verwerfen?')) return
      target((old) => ({ ...old, [tab]: { item, n: (old[tab]?.n ?? 0) + 1 } }))
    }
    open(tab)
  }
  function arrange(shape: (typeof shapes)[number][0]) {
    let wanted: Tab[] = current.active ? [current.active] : []
    if (shape !== 'focus') {
      const people = pair(data.team.agents)
      if (people.length < 2) {
        tell(
          'Dafür braucht es zwei aktive Profile mit Position. Lege sie unter „Agenten verwalten“ an.',
        )
        return
      }
      const both = data.rooms.find((r) => people.every((p) => r.members.some((m) => m.id === p.id)))
      const shared = both ?? data.rooms.find((r) => r.members.length > 1)
      wanted = people.map((p) => ('agent:' + p.id) as Tab)
      if (shape === 'team') wanted.push(shared ? `room:${shared.id}` : 'chats')
    }
    tell('')
    set(desk.arrange(layout, shape, wanted))
  }
  function toggle(part: 'nav' | 'side' | 'dock') {
    if (part !== 'dock' && narrow) pull(drawer === part ? '' : part)
    else set({ ...layout, [part]: { ...layout[part], open: !layout[part].open } })
  }
  function showDock(tab: Dock) {
    const again = layout.dock.open && dockTab === tab
    set({ ...layout, dock: { ...layout.dock, tab, open: !again } })
  }
  function close(tab: Tab) {
    const next = desk.close(layout, tab)
    set(next)
    focusTab(next.focus)
  }
  function step(by: number) {
    const { tabs, active } = current
    if (!active) return
    const next = tabs[(tabs.indexOf(active) + by + tabs.length) % tabs.length]
    set(desk.activate(layout, next))
    focusTab(current.id)
  }
  function region(by: number) {
    const all = [...root.current!.querySelectorAll<HTMLElement>('[data-region]')].filter(
      (e) => e.offsetParent,
    )
    const at = all.findIndex((e) => e.contains(document.activeElement))
    const next = all[(at + by + all.length) % all.length]
    const goal =
      next.querySelector<HTMLElement>('[aria-selected=true]') ??
      next.querySelector<HTMLElement>('button:not(:disabled), input, select')
    goal?.focus()
  }
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if (document.querySelector('dialog[open]')) return
    const inTerminal = !!(e.target as HTMLElement).closest?.('.pty')
    const mod = (mac ? e.metaKey : e.ctrlKey) && !e.altKey
    let done = true
    if (e.key === 'F6' && !mod) region(e.shiftKey ? -1 : 1)
    else if (e.key === 'Escape' && drawer) pull('')
    // Every other key belongs to the shell.
    else if (inTerminal || !mod) done = false
    else if (e.shiftKey) {
      if (e.code === 'KeyE') toggle('side')
      else done = false
    } else if (e.code === 'KeyK') search(true)
    else if (e.code === 'KeyB') toggle('nav')
    else if (e.code === 'KeyJ') toggle('dock')
    else if (e.key === 'PageDown') step(1)
    else if (e.key === 'PageUp') step(-1)
    else if (/^[1-6]$/.test(e.key) && areas[+e.key - 1]) {
      const { id } = areas[+e.key - 1]
      set({ ...layout, focus: id })
      focusTab(id)
    } else done = false
    if (!done) return
    e.preventDefault()
    e.stopPropagation()
  }
  useEffect(() => {
    if (hidden) return
    const press = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [hidden])

  function name(tab: Tab): string {
    const [kind, id] = split(tab)
    if (kind === 'agent') return data.team.agents.find((a) => a.id === id)?.name ?? 'Profil fehlt'
    if (kind === 'room') return data.rooms.find((r) => r.id === id)?.title ?? 'Chat fehlt'
    if (kind === 'project') {
      const found = folders.find((p) => p.id === id)
      return found ? folder(found.root) : 'Projekt'
    }
    return viewNames[kind as View]
  }
  function content(tab: Tab, off: boolean): ReactNode {
    const [kind, id] = split(tab)
    const { item, n } = items[tab] ?? { item: undefined, n: 0 }
    switch (kind) {
      case 'agent':
        return (
          <AgentPane
            agent={data.team.agents.find((a) => a.id === id)}
            data={data}
            hidden={off}
            manage={manage}
            compose={compose}
          />
        )
      case 'room':
        return data.rooms.some((r) => r.id === id) ? (
          <Chats key={n} initial={id} target={item} data={data} hidden={off} manage={manage} />
        ) : (
          <Gone text="Diesen Chat gibt es nicht mehr." />
        )
      case 'project':
        return (
          <ProjectPane
            project={folders.find((p) => p.id === id)}
            hidden={off || editing}
            manage={props.projects}
          />
        )
      case 'dash':
        return (
          <Dashboard
            data={data}
            manage={manage}
            visit={(page, goal) =>
              go(page === 'chats' && goal ? { tab: `room:${goal}` } : { tab: page, item: goal })
            }
          />
        )
      case 'board':
        return <Board key={n} initial={item} data={data} hidden={off} />
      case 'chats':
        return <Chats data={data} hidden={off} manage={manage} />
      case 'library':
        return <Library initial={item} data={data} hidden={off} />
      case 'graph':
        return (
          <Suspense fallback={<p>Graph wird geladen …</p>}>
            <GraphView hidden={off} open={async (agent) => open(`agent:${agent}`)} />
          </Suspense>
        )
      case 'results':
        return (
          <Results
            rooms={data.rooms}
            share={props.share}
            jump={(hit) =>
              go(
                hit.kind === 'Auftrag'
                  ? { run: hit.id }
                  : hit.kind === 'Chat'
                    ? { tab: `room:${hit.room}`, item: hit.id }
                    : { tab: hit.kind === 'Aufgabe' ? 'board' : 'library', item: hit.id },
              )
            }
          />
        )
    }
  }

  const agents = data.team.agents.filter((a) => a.state === 'active')
  const beside = (dir: 'row' | 'column') => {
    if (!current.active) return
    if (current.tabs.length < 2) tell('Zum Teilen braucht der Bereich einen zweiten Tab.')
    else if (areas.length >= desk.maxGroups) tell('Höchstens ' + desk.maxGroups + ' Bereiche.')
    else set(divide(current.active, dir))
  }
  const choices = (): Choice[] => [
    ...agents.map((a) => ({
      key: 'agent:' + a.id,
      tab: `agent:${a.id}` as Tab,
      label: a.name,
      hint: 'Mitarbeiter · ' + labels[a.provider],
    })),
    ...data.rooms.map((r) => ({
      key: 'room:' + r.id,
      tab: `room:${r.id}` as Tab,
      label: r.title,
      hint: r.members.length > 1 ? 'Gruppenchat' : 'Direktchat',
    })),
    ...folders.map((p) => ({
      key: 'project:' + p.id,
      tab: `project:${p.id}` as Tab,
      label: folder(p.root),
      hint: 'Projekt',
    })),
    ...views.map((v) => ({ key: v, tab: v, label: viewNames[v], hint: 'Ansicht' })),
    ...shapes.map(([shape, label]) => ({
      key: shape,
      label,
      hint: 'Layout',
      run: () => arrange(shape),
    })),
    ...docks.map((d) => ({
      key: 'dock' + d,
      label: dockNames[d],
      hint: 'Unterer Bereich',
      run: () => set({ ...layout, dock: { ...layout.dock, open: true, tab: d } }),
    })),
    { key: 'right', label: 'Nach rechts teilen', hint: 'Bereich', run: () => beside('row') },
    { key: 'down', label: 'Nach unten teilen', hint: 'Bereich', run: () => beside('column') },
    { key: 'new', label: 'Neuer Auftrag', hint: 'Eigene Seite', run: compose },
    { key: 'team', label: 'Agenten verwalten', hint: 'Fenster', run: manage },
    { key: 'folders', label: 'Projekte verwalten', hint: 'Fenster', run: props.projects },
    ...(summary?.cards ?? []).map((c) => ({
      key: 'task' + c.id,
      label: c.title,
      hint: 'Aufgabe · ' + (c.action ?? c.state),
      run: () => go({ tab: 'board', item: c.id }),
    })),
  ]
  const link = (tab: Tab, extra?: ReactNode) => {
    const Icon = icons[split(tab)[0]]
    return (
      <li key={tab}>
        <button
          className={shown.includes(tab) ? 'selected' : ''}
          title="Mit Umschalt daneben öffnen"
          onClick={(e) => {
            open(tab, e.shiftKey)
          }}
        >
          <Icon />
          <span>{name(tab)}</span>
          {extra}
        </button>
      </li>
    )
  }
  const dockSize = Math.min(layout.dock.size, whole.h * 0.5)
  const providers = Object.values(data.providers)
  const working = running(data)
  const queued = data.queue.jobs.filter((j) => j.state === 'wartet').length
  /** Stops only this job. stop() would end every job and hold the queue. */
  const halt = () =>
    working.length
      ? window.nexus.queueAction({ type: 'cancel', id: working[0].id })
      : window.nexus.stop()
  const full = { x: 0, y: 0, w: 1, h: 1 }
  return (
    <div ref={root} className={'desk' + (narrow ? ' narrow' : '')} hidden={hidden}>
      <div className="deskTools" role="toolbar" aria-label="Arbeitsoberfläche">
        <button
          aria-pressed={navOpen}
          title={'Navigation · ' + ctrl + '+B'}
          onClick={() => toggle('nav')}
        >
          <PanelLeft /> Navigation
        </button>
        <button className="deskSearch" onClick={() => search(true)}>
          <Search /> Öffnen oder suchen <kbd>{ctrl}+K</kbd>
        </button>
        <details
          className="deskMenu"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.currentTarget.open = false
            e.currentTarget.querySelector('summary')?.focus()
          }}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('button')) e.currentTarget.open = false
          }}
        >
          <summary>
            <LayoutPanelLeft /> Layout
          </summary>
          <div>
            {shapes.map(([shape, label]) => (
              <button key={shape} onClick={() => arrange(shape)}>
                {label}
              </button>
            ))}
            <hr />
            <button
              onClick={() => {
                localStorage.setItem(favorite, JSON.stringify(layout))
                tell('Dieses Layout ist als bevorzugt gemerkt.')
              }}
            >
              Als bevorzugt merken
            </button>
            <button
              disabled={!localStorage.getItem(favorite)}
              onClick={() => {
                set({ ...desk.restore(localStorage.getItem(favorite)), seen: layout.seen })
                tell('Bevorzugtes Layout geladen.')
              }}
            >
              Bevorzugtes laden
            </button>
            <button
              onClick={() => {
                if (window.confirm('Alle Tabs schließen und die Aufteilung zurücksetzen?'))
                  set({ ...desk.initial(), project: layout.project, seen: layout.seen })
              }}
            >
              Zurücksetzen
            </button>
          </div>
        </details>
        <span role="status" className="deskNotice">
          {notice}
        </span>
        {notice && (
          <button title="Hinweis schließen" onClick={() => tell('')}>
            <X />
          </button>
        )}
        <div className="spacer" />
        <button
          aria-pressed={layout.dock.open}
          title={'Unterer Bereich · ' + ctrl + '+J'}
          onClick={() => toggle('dock')}
        >
          <PanelBottom /> Unten
        </button>
        <button
          aria-pressed={sideOpen}
          title={'Entscheidungen · ' + ctrl + '+Umschalt+E'}
          onClick={() => toggle('side')}
        >
          <ListChecks /> Entscheidungen
          {!!waiting.length && <span className="deskCount">{waiting.length}</span>}
        </button>
      </div>
      <div className="deskMain">
        {navOpen && (
          <>
            <div
              className="deskNav"
              role="navigation"
              aria-label="Projekte und Mitarbeiter"
              data-region="nav"
              style={{ width: layout.nav.size }}
            >
              <h3>Projekte</h3>
              <ul>
                {folders.map((p) =>
                  link(
                    `project:${p.id}`,
                    layout.project === p.id ? <small>Aktiv</small> : undefined,
                  ),
                )}
              </ul>
              <button onClick={props.projects}>
                <Plus /> {folders.length ? 'Projekte verwalten' : 'Projekt öffnen'}
              </button>
              <h3>Mitarbeiter</h3>
              <ul>
                {agents.map((a) => {
                  const state = condition(data, a)
                  return link(
                    `agent:${a.id}`,
                    <small className={'deskState ' + state.tone}>{state.text}</small>,
                  )
                })}
              </ul>
              <button onClick={manage}>
                <Plus /> Agenten verwalten
              </button>
              <h3>Gruppenchats</h3>
              <ul>
                {data.rooms.filter((r) => r.members.length > 1).map((r) => link(`room:${r.id}`))}
              </ul>
              <h3>Ansichten</h3>
              <ul>{views.map((v) => link(v))}</ul>
              <button onClick={compose}>
                <Plus /> Neuer Auftrag
              </button>
            </div>
            {!narrow && (
              <Grip
                label="Breite der Navigation"
                vertical
                value={layout.nav.size}
                min={desk.range('nav')[0]}
                max={desk.range('nav')[1]}
                step={20}
                set={(v) => set({ ...layout, nav: { open: true, size: desk.clamp('nav', v) } })}
                drag={(e) => {
                  const left = root.current!.getBoundingClientRect().left
                  const size = desk.clamp('nav', e.clientX - left)
                  set({ ...layout, nav: { open: true, size } })
                }}
              />
            )}
          </>
        )}
        <div className="deskMiddle">
          <div ref={center} className="deskCenter">
            {boxes.flatMap(({ group, box }, index) => {
              const front = group.id === layout.focus
              const off = single && !front
              const { x, y, w, h } = single ? full : box
              const place = { left: percent(x), width: percent(w) }
              const take = () => {
                if (!front) set({ ...layout, focus: group.id })
              }
              return [
                <div
                  key={group.id}
                  className={'deskBar' + (front && areas.length > 1 ? ' front' : '')}
                  data-region="area"
                  data-area={group.id}
                  hidden={off}
                  style={{ ...place, top: percent(y) }}
                  onFocus={take}
                  onPointerDown={take}
                  onDragOver={(e) => dragged && e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (dragged) set(desk.move(layout, dragged, group.id))
                    drag(undefined)
                  }}
                >
                  <div role="tablist" aria-label={'Tabs in Bereich ' + (index + 1)}>
                    {group.tabs.map((tab) => {
                      const Icon = icons[split(tab)[0]]
                      const on = group.active === tab
                      return (
                        <div
                          key={tab}
                          role="presentation"
                          className={'deskTab' + (on ? ' on' : '')}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', name(tab))
                            e.dataTransfer.effectAllowed = 'move'
                            // Changing the page during this event would end the drag at once.
                            setTimeout(() => drag(tab))
                          }}
                          onDragEnd={() => drag(undefined)}
                          onDrop={(e) => {
                            if (!dragged) return
                            e.preventDefault()
                            e.stopPropagation()
                            set(desk.move(layout, dragged, group.id, tab))
                            drag(undefined)
                          }}
                        >
                          <button
                            role="tab"
                            id={'desk-tab-' + tab}
                            aria-selected={on}
                            aria-controls={'desk-' + tab}
                            tabIndex={on ? 0 : -1}
                            title={name(tab)}
                            onClick={() => set(desk.activate(layout, tab))}
                            onAuxClick={(e) => e.button === 1 && close(tab)}
                            onKeyDown={(e) => {
                              const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
                              if (e.key === 'Delete') close(tab)
                              else if (by && e.altKey) {
                                const to = areas[(index + by + areas.length) % areas.length]
                                set(desk.move(layout, tab, to.id))
                                focusTab(to.id)
                              } else if (by) step(by)
                              else return
                              e.preventDefault()
                            }}
                          >
                            <Icon />
                            <span>{name(tab)}</span>
                          </button>
                          <button
                            tabIndex={-1}
                            aria-label={name(tab) + ' schließen'}
                            onClick={() => close(tab)}
                          >
                            <X />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                  <button
                    title="Tab hinzufügen"
                    onClick={() => {
                      take()
                      search(true)
                    }}
                  >
                    <Plus />
                  </button>
                  <div className="spacer" />
                  {group.tabs.length > 1 && areas.length < desk.maxGroups && (
                    <>
                      <button
                        title="Aktiven Tab nach rechts teilen"
                        onClick={() => set(divide(group.active as Tab, 'row', group.id))}
                      >
                        <Columns2 />
                      </button>
                      <button
                        title="Aktiven Tab nach unten teilen"
                        onClick={() => set(divide(group.active as Tab, 'column', group.id))}
                      >
                        <Rows2 />
                      </button>
                    </>
                  )}
                  {single && (
                    <button
                      title={
                        (crowded ? 'Zu wenig Platz für alle Bereiche. ' : '') +
                        'Zum nächsten Bereich'
                      }
                      onClick={() => {
                        const { id } = areas[(index + 1) % areas.length]
                        set({ ...layout, focus: id })
                        focusTab(id)
                      }}
                    >
                      Bereich {index + 1} / {areas.length}
                    </button>
                  )}
                  {areas.length > 1 && !crowded && (
                    <button
                      title={single ? 'Alle Bereiche zeigen' : 'Nur diesen Bereich zeigen'}
                      onClick={() => set({ ...layout, focus: group.id, single: !single })}
                    >
                      {single ? <Minimize2 /> : <Maximize2 />}
                    </button>
                  )}
                </div>,
                ...group.tabs.map((tab) => {
                  const away = hidden || off || group.active !== tab
                  return (
                    <div
                      key={tab}
                      id={'desk-' + tab}
                      role="tabpanel"
                      aria-labelledby={'desk-tab-' + tab}
                      className={'deskPane ' + split(tab)[0]}
                      hidden={away}
                      style={{
                        ...place,
                        top: `calc(${percent(y)} + var(--deskBar))`,
                        height: `calc(${percent(h)} - var(--deskBar))`,
                      }}
                      onFocus={take}
                      onPointerDown={take}
                    >
                      {visited.includes(tab) && content(tab, away)}
                    </div>
                  )
                }),
                !group.tabs.length && (
                  <div key={'start' + group.id} className="deskPane deskStart" style={place}>
                    <h2>Was möchtest du öffnen?</h2>
                    <div className="deskButtons">
                      <button className="primary" onClick={() => arrange('team')}>
                        <Users /> Zwei Mitarbeiter und Chat
                      </button>
                      <button onClick={() => open('board')}>
                        <Kanban /> Aufgaben
                      </button>
                      <button onClick={() => open('chats')}>
                        <MessageSquare /> Chats
                      </button>
                      <button onClick={() => open('dash')}>
                        <LayoutDashboard /> Leitstand
                      </button>
                    </div>
                    <dl>
                      {shortcuts.map(([press, text]) => (
                        <div key={press}>
                          <dt>{press}</dt>
                          <dd>{text}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ),
                dragged && !off && !!group.tabs.length && (
                  <div
                    key={'drop' + group.id}
                    className="deskDrop"
                    style={{
                      ...place,
                      top: `calc(${percent(y)} + var(--deskBar))`,
                      height: `calc(${percent(h)} - var(--deskBar))`,
                    }}
                  >
                    {(
                      [
                        ['here', 'Hierher'],
                        ['row', 'Rechts daneben'],
                        ['column', 'Darunter'],
                      ] as const
                    ).map(([where, label]) => (
                      <div
                        key={where}
                        className={where}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault()
                          set(
                            where === 'here'
                              ? desk.move(layout, dragged, group.id)
                              : divide(dragged, where, group.id),
                          )
                          drag(undefined)
                        }}
                      >
                        {label}
                      </div>
                    ))}
                  </div>
                ),
              ]
            })}
            {!single &&
              handles.map(({ split: s, area, x, y, w, h }) => {
                const upright = s.dir === 'row'
                /** Refuses sizes in which an area would become unusable. */
                const apply = (ratio: number) => {
                  const next = desk.resize(layout, s.id, ratio)
                  if (desk.fits(next.root, space.w, space.h)) set(next)
                }
                return (
                  <Grip
                    key={s.id}
                    label={upright ? 'Breite der Bereiche' : 'Höhe der Bereiche'}
                    vertical={upright}
                    value={s.ratio * 100}
                    min={10}
                    max={90}
                    step={5}
                    style={
                      upright
                        ? { left: percent(x), top: percent(y), height: percent(h) }
                        : { left: percent(x), top: percent(y), width: percent(w) }
                    }
                    set={(v) => apply(v / 100)}
                    drag={(e) => {
                      const r = center.current!.getBoundingClientRect()
                      apply(
                        upright
                          ? ((e.clientX - r.left) / r.width - area.x) / area.w
                          : ((e.clientY - r.top) / r.height - area.y) / area.h,
                      )
                    }}
                  />
                )
              })}
          </div>
          {layout.dock.open && (
            <>
              <Grip
                label="Höhe des unteren Bereichs"
                vertical={false}
                // Moving the line up makes the panel larger.
                value={-layout.dock.size}
                min={-desk.range('dock')[1]}
                max={-desk.range('dock')[0]}
                step={20}
                set={(v) =>
                  set({ ...layout, dock: { ...layout.dock, size: desk.clamp('dock', -v) } })
                }
                drag={(e) => {
                  const end = center.current!.parentElement!.getBoundingClientRect().bottom
                  const size = desk.clamp('dock', Math.min(end - e.clientY, whole.h * 0.5))
                  set({ ...layout, dock: { ...layout.dock, size } })
                }}
              />
              <div
                className="deskDock"
                role="region"
                aria-label="Unterer Bereich"
                data-region="dock"
                style={{ height: dockSize }}
              >
                <div className="deskBar">
                  <div role="tablist" aria-label="Unterer Bereich">
                    {docks.map((d) => (
                      <button
                        key={d}
                        role="tab"
                        id={'desk-dock-' + d}
                        aria-selected={dockTab === d}
                        aria-controls="desk-dock"
                        tabIndex={dockTab === d ? 0 : -1}
                        className={'deskTab' + (dockTab === d ? ' on' : '')}
                        onClick={() => set({ ...layout, dock: { ...layout.dock, tab: d } })}
                        onKeyDown={(e) => {
                          const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
                          if (!by) return
                          e.preventDefault()
                          const tab = docks[(docks.indexOf(d) + by + docks.length) % docks.length]
                          set({ ...layout, dock: { ...layout.dock, tab } })
                          document.getElementById('desk-dock-' + tab)?.focus()
                        }}
                      >
                        {dockNames[d]}
                        {d === 'errors' && !!fresh && <span className="deskCount">{fresh}</span>}
                      </button>
                    ))}
                  </div>
                  <div className="spacer" />
                  {dockTab === 'errors' && (
                    <button disabled={!fresh} onClick={() => set({ ...layout, seen: Date.now() })}>
                      Als gesehen markieren
                    </button>
                  )}
                  <button title="Unteren Bereich schließen" onClick={() => toggle('dock')}>
                    <X />
                  </button>
                </div>
                <div
                  id="desk-dock"
                  role="tabpanel"
                  aria-labelledby={'desk-dock-' + dockTab}
                  className={'deskDockBody ' + dockTab}
                >
                  {dockTab === 'terminal' && !hidden && <Slot node={terminal} />}
                  {dockTab === 'errors' && (
                    <Entries list={errors} since={layout.seen} go={go} empty="Keine Fehler." />
                  )}
                  {dockTab === 'processes' && (
                    <Processes data={data} cards={summary?.cards ?? []} fail={fail} go={go} />
                  )}
                  {dockTab === 'events' && (
                    <Entries list={events} go={go} empty="Noch keine Ereignisse." />
                  )}
                  {dockTab === 'links' && (
                    <Connections providers={data.providers} active={!!data.active} />
                  )}
                  {dockTab === 'data' && <Backup active={!!data.active} />}
                </div>
              </div>
            </>
          )}
        </div>
        {sideOpen && (
          <>
            {!narrow && (
              <Grip
                label="Breite der Entscheidungen"
                vertical
                value={-layout.side.size}
                min={-desk.range('side')[1]}
                max={-desk.range('side')[0]}
                step={20}
                set={(v) => set({ ...layout, side: { open: true, size: desk.clamp('side', -v) } })}
                drag={(e) => {
                  const right = root.current!.getBoundingClientRect().right
                  const size = desk.clamp('side', right - e.clientX)
                  set({ ...layout, side: { open: true, size } })
                }}
              />
            )}
            <div
              className="deskSide"
              role="region"
              aria-label="Entscheidungen"
              data-region="side"
              style={{ width: layout.side.size }}
            >
              <h3>
                Entscheidungen
                <button title="Entscheidungen schließen" onClick={() => toggle('side')}>
                  <X />
                </button>
              </h3>
              <Decisions cards={waiting} busy={!!data.active} go={go} />
            </div>
          </>
        )}
        {narrow && drawer && <div className="deskShade" onClick={() => pull('')} />}
      </div>
      <div className="deskStatus" role="region" aria-label="Statusleiste" data-region="status">
        <label>
          <FolderOpen />
          <select
            aria-label="Aktives Projekt"
            value={folders.some((p) => p.id === layout.project) ? layout.project : ''}
            onChange={(e) => set({ ...layout, project: e.target.value })}
          >
            <option value="">Kein Projekt</option>
            {folders.map((p) => (
              <option key={p.id} value={p.id}>
                {folder(p.root)}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => showDock('processes')}>
          <i className={data.active ? 'live' : ''} />
          {working.length > 1
            ? working.length + ' Aufträge laufen'
            : data.active
              ? labels[data.active] + ' arbeitet'
              : 'Leerlauf'}
          {!!queued && ' · ' + queued + (queued === 1 ? ' wartet' : ' warten')}
          {data.queue.held && !!queued && <span className="stopped">· angehalten</span>}
        </button>
        {data.active && working.length < 2 && (
          <button className="stop" onClick={() => void halt().catch(fail)}>
            <Square /> Auftrag stoppen
          </button>
        )}
        <button className={fresh ? 'failed' : ''} onClick={() => showDock('errors')}>
          {fresh === 1 ? '1 neuer Fehler' : fresh ? fresh + ' neue Fehler' : 'Keine neuen Fehler'}
        </button>
        <button onClick={() => showDock('links')}>
          {providers.filter((p) => p.ready).length} / {providers.length} Anbieter bereit
        </button>
        <button aria-pressed={terminalOn} onClick={() => showDock('terminal')}>
          Terminal
        </button>
        <div className="spacer" />
        <small>NEXUS {data.build.version}</small>
        <HaltButton fail={fail} />
      </div>
      {searching && (
        <Palette
          choices={choices()}
          close={() => search(false)}
          pick={(c, aside) => {
            search(false)
            if (c.tab) open(c.tab, aside)
            else c.run?.()
          }}
        />
      )}
    </div>
  )
}
