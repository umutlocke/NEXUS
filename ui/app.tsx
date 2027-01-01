import { paidApi } from '../shared/models'
import { Connections } from './connections'
import { Backup } from './backup'
import { EmergencyBar, HaltButton } from './emergency'
import { capabilities } from '../shared/capabilities'
import { VaultPicker } from './vault'
import { Collab } from './collab'
import { Desk, Slot, type DeskProps } from './desk'
import { goalOf } from './desk-data'
import { Elapsed, useAlerts } from './activity'
import { plain } from './errors'
import { Finder, subjects, type Choice } from './finder'
import { Help } from './help'
import { readPlace, savePrefs, useLight, usePrefs } from './prefs'
import { Settings, settingChoices, type Category } from './settings'
import { match, show, type ShortcutId } from './shortcuts'
import type { Project } from '../shared/project'
import { Results } from './results'
import { Setup, SetupBanner } from './onboarding'
import type { Onboarding } from '../shared/onboarding'
import { Files } from 'lucide-react'
import { local, labels } from '../shared/models'
import { other, reviewer, reviewOptions } from '../shared/api'
import { lazy, memo, Suspense, useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  Blocks,
  Plus,
  FolderOpen,
  LayoutDashboard,
  Compass,
  ClipboardCheck,
  RefreshCw,
  ArrowRight,
  ArrowUp,
  Square,
  Database,
  History,
  PanelLeft,
  ChevronRight,
  Terminal,
  Kanban,
  LayoutPanelLeft,
  CircleHelp,
  Settings2,
  Search,
  BookOpen,
  Network,
  Asterisk,
  Workflow,
  UserRound,
  Users,
  FileText,
  CodeXml,
  ListChecks,
  CircleCheck,
  CircleAlert,
  CircleStop,
  LoaderCircle,
  Sun,
  Moon,
  ArrowLeftRight,
  MessageSquare,
} from 'lucide-react'
import type { Bridge, Message, Provider, Snapshot, Request } from '../shared/api'
import { askText, contextLimit, rules, type Policy } from '../shared/api'
import './style.css'
import { TeamEditor } from './team'
import { Chats } from './chats'
import { CopyButton, MessageText } from './message'
import { Workspace } from './workspace'
import { Skills } from './skills'
import { Board } from './board'
import { Landing, OrbitMark } from './landing'
import { House } from 'lucide-react'
import { Dashboard } from './dashboard'
import { MemoryPicker } from './memory-picker'
import { Library } from './library'
import { Beta } from './beta'
import './workbench.css'
import './comfort.css'
const GraphView = lazy(async () => ({ default: (await import('./network.js')).Network }))
const ConsolePanel = lazy(async () => ({ default: (await import('./console.js')).ConsolePanel }))

declare global {
  interface Window {
    nexus: Bridge
  }
}
const api = window.nexus
const names = { ...labels, user: 'Du' }
const icons = {
  ollama: Database,
  studio: Database,
  openai: Terminal,
  anthropic: Terminal,
  compatible: Terminal,
  codex: Terminal,
  claude: Asterisk,
  user: UserRound,
}
const states = {
  done: 'Abgeschlossen',
  running: 'In Arbeit',
  failed: 'Fehler',
  stopped: 'Gestoppt',
}
const indicators = {
  done: CircleCheck,
  running: LoaderCircle,
  failed: CircleAlert,
  stopped: CircleStop,
}
const time = (n: number) =>
  new Date(n).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const templates = [
  {
    label: 'Konzept prüfen',
    Icon: FileText,
    text: 'Prüfe das folgende Konzept auf Annahmen, Risiken und offene Fragen.\n\n',
  },
  {
    label: 'Code analysieren',
    Icon: CodeXml,
    text: 'Analysiere diesen Code auf Fehler und schlage konkrete Verbesserungen vor.\n\n',
  },
  {
    label: 'Projekt planen',
    Icon: ListChecks,
    text: 'Erstelle einen Projektplan mit Meilensteinen, Abhängigkeiten und Abnahmekriterien für folgendes Vorhaben.\n\n',
  },
]
function Avatar({ id }: { id: Message['sender'] }) {
  const Icon = icons[id]
  return (
    <span className={'avatar ' + id}>
      <Icon size={21} />
    </span>
  )
}

/** Drawn only when runs, search or selection change, not with every chat message. */
const Runs = memo(function Runs({
  runs,
  term,
  selected,
  open,
}: {
  runs: Snapshot['runs']
  term: string
  selected: string
  open: RefObject<(id: string) => void>
}) {
  const [limit, more] = useState(100)
  useEffect(() => more(100), [term])
  const history = term ? runs.filter((r) => r.title.toLowerCase().includes(term)) : runs
  // An older run opened from another view is still shown as selected.
  const shown = Math.max(limit, history.findIndex((r) => r.id === selected) + 1)
  return (
    <>
      {!runs.length && <p>Hier erscheinen deine Aufträge.</p>}
      {runs.length > 0 && !history.length && <p>Keine Treffer.</p>}
      {history.slice(0, shown).map((r) => {
        const Icon = indicators[r.state]
        return (
          <button
            key={r.id}
            className={selected === r.id ? 'selected' : ''}
            onClick={() => open.current(r.id)}
          >
            <Icon className={r.state} />
            <div>
              <b>{r.title}</b>
              <small>
                {r.context ? '↳ Folgefrage · ' : ''}
                {new Date(r.created).toLocaleDateString('de-DE')} · {time(r.created)}
              </small>
            </div>
          </button>
        )
      })}
      {history.length > shown && (
        <button onClick={() => more(shown + 100)}>Ältere Aufträge anzeigen</button>
      )}
    </>
  )
})
const pages = [
  'start',
  'home',
  'dash',
  'chats',
  'board',
  'graph',
  'library',
  'results',
  'setup',
  'desk',
  'settings',
] as const
type Page = (typeof pages)[number]
const pageNames: Partial<Record<string, string>> = {
  desk: 'Arbeitsoberfläche',
  start: 'Startseite',
  dash: 'Leitstand',
  board: 'Aufgaben',
  chats: 'Chats',
  results: 'Ergebnisse',
  library: 'Wissen',
}
function App() {
  const settings = usePrefs()
  const light = useLight()
  // Read once. The setup and unknown pages are not restored.
  const [place] = useState(() =>
    readPlace(
      settings.resume ? localStorage : { getItem: () => null },
      pages.filter((p) => p !== 'setup'),
    ),
  )
  const [preview, stream] = useState('')
  const [data, setData] = useState<Snapshot>()
  const [id, select] = useState(place.run)
  const [messages, setMessages] = useState<Message[]>([])
  const [judge, setJudge] = useState<Provider>()
  const [author, setAuthor] = useState<Provider>('codex')
  const [mode, setMode] = useState<Request['mode']>('review')
  const [prompt, edit] = useState(place.prompt)
  const [following, setFollowing] = useState(false)
  const [question, setQuestion] = useState('')
  const [chosen, setChosen] = useState<Message['sender'][]>([])
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const [sidebar, toggle] = useState(place.sidebar)
  const [managing, manage] = useState(false)
  const [blueprint, prepare] = useState<{ name: string; instructions: string }>()
  const [initialProject, focusProject] = useState<string>()
  const [workspace, setWorkspace] = useState(false)
  const [shared, share] = useState<{ title: string; body: string } | null>()
  const [skillOpen, openSkills] = useState(false)
  const [beta, showBeta] = useState(false)
  const [agents, pick] = useState<NonNullable<Request['agents']>>({})
  const [dock, setDock] = useState<'terminal' | 'links' | 'events' | 'backup' | null>(null)
  const terminal = dock === 'terminal'
  const [search, setSearch] = useState('')
  const [split, setSplit] = useState(false)
  const [vault, setVault] = useState('')
  const [knowledge, attach] = useState<Request['knowledge']>()
  const [page, navigate] = useState<Page>(place.page as Page)
  const [category, categorize] = useState<Category>('general')
  const [finding, find] = useState(false)
  const [helping, help] = useState(false)
  const [projects, list] = useState<Project[]>([])
  const [wish, want] = useState<DeskProps['wish']>()
  const [direct, goTo] = useState('')
  const [setup, setSetup] = useState<Onboarding>()
  // Stays once opened, so its drafts and tabs survive other pages.
  const [deskOpen, openDesk] = useState(place.page === 'desk')
  const [deskSidebar, toggleDesk] = useState(false)
  const [deskTerminal, showTerminal] = useState(false)
  const [consoleHost] = useState(() => document.createElement('div'))
  function visit(next: typeof page, target = '') {
    setDock(null)
    goTo(target)
    navigate(next)
  }
  const graph = page === 'graph',
    chats = page === 'chats',
    board = page === 'board',
    library = page === 'library',
    dash = page === 'dash',
    desk = page === 'desk'
  const [loaded, loadTerminal] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const fail = (e: unknown) => warn(plain(e))
  useEffect(() => {
    let seq = 0,
      packets = 0
    const offPreview = api.onPreview((text) => {
      packets++
      stream(text)
    })
    const load = async () => {
      const token = ++seq,
        packet = packets
      const next = await api.snapshot()
      const items = id ? await api.messages(id) : []
      if (token === seq) {
        if (packet === packets) stream(next.preview)
        // Keeping the same list avoids drawing the whole history after every message.
        setData((old) =>
          old && JSON.stringify(old.runs) === JSON.stringify(next.runs)
            ? { ...next, runs: old.runs }
            : next,
        )
        setMessages(items)
      }
    }
    const update = () => {
      void load().catch(fail)
    }
    const off = api.subscribe(update)
    update()
    return () => {
      seq++
      offPreview()
      off()
    }
  }, [id])
  useEffect(() => {
    bottom.current?.scrollIntoView()
  }, [messages])
  useEffect(() => {
    api.onboarding({ type: 'read' }).then(setSetup, fail)
  }, [])
  useAlerts(data)
  useEffect(() => {
    if (!settings.resume) return
    const run = data && !data.runs.some((r) => r.id === id) ? '' : id
    localStorage.setItem('place', JSON.stringify({ page, run, sidebar, prompt }))
  }, [settings.resume, page, id, sidebar, prompt, !data])
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--text', String(settings.text / 100))
    root.dataset.motion = settings.motion
  }, [settings.text, settings.motion])
  const press = useRef<(id: ShortcutId) => void>(() => {})
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('.pty') || document.querySelector('dialog[open]'))
        return
      const hit = match(e, 'all')
      if (!hit) return
      e.preventDefault()
      press.current(hit)
    }
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [])
  const openRun = useRef<(id: string) => void>(null!)
  openRun.current = open
  if (!data)
    return (
      <main className="shell loading">
        <p role={error ? 'alert' : 'status'}>{error || 'NEXUS wird geladen …'}</p>
        {error && <button onClick={() => location.reload()}>Erneut versuchen</button>}
      </main>
    )
  const { providers, active, runs } = data
  const run = runs.find((r) => r.id === id)
  // Other jobs may run at the same time. Only this one may show its progress here.
  const job = data.queue.jobs.find((j) => j.kind === 'Auftrag' && j.item === id)
  const working = job?.state === 'läuft' ? active : null
  const first = run?.author ?? author
  const review = (run?.mode ?? mode) === 'review'
  const second = run
    ? reviewer(first, run.cast)
    : review && judge && reviewOptions(first).includes(judge)
      ? judge
      : other(first)
  const mixed = review && local(first) !== local(second)
  const checking = Object.values(providers).some((s) => s.label.startsWith('Wird'))
  // Offered to empty profiles or after a pause. An existing profile only shows the entry on the left.
  const inviting =
    setup?.status === 'open' ||
    (setup?.status === 'new' &&
      setup.fresh &&
      !runs.length &&
      !data.rooms.length &&
      !data.team.units.length &&
      !data.team.positions.length &&
      !data.team.agents.length)
  const total = messages.reduce((n, m) => n + (chosen.includes(m.sender) ? m.body.length : 0), 0)
  const value = following ? question : prompt
  const participants: Provider[] = review ? [first, second] : [first]
  const permissions = new Set<string>()
  const term = search.trim().toLowerCase()
  let blocked = ''
  for (const p of participants) {
    const saved = run?.cast?.[p]
    const wanted = run ? saved?.id : agents[p]
    const checks: (keyof Policy)[] = local(p) ? [] : ['online']
    if (paidApi(p)) checks.push('paidModels')
    if (review) checks.push('review')
    if (following || vault || knowledge?.length) checks.push('context')
    if (!local(p) && (following || knowledge?.length))
      permissions.add('Aktuelles Konto für ' + names[p] + ' bestätigen')
    if (!wanted) {
      for (const key of checks) permissions.add(askText(key, following ? '' : vault))
      if (paidApi(p)) blocked = 'API-Profil mit Modell wählen.'
      if (local(p)) blocked = 'Lokales Profil mit Modellkennung auswählen.'
      continue
    }
    const current = data.team.agents.find((a) => a.id === wanted)
    if (
      !current ||
      current.state !== 'active' ||
      !current.position ||
      current.provider !== p ||
      (saved &&
        (saved.position !== current.position || (saved.model ?? '') !== (current.model ?? '')))
    ) {
      blocked = run
        ? 'Die frühere Besetzung ist nicht verfügbar. Starte einen neuen Auftrag.'
        : 'Profil für ' + names[p] + ' nicht mehr verfügbar. Bitte neu auswählen.'
      break
    }
    const role = data.team.positions.find((r) => r.id === current.position)
    if (providers[p].ready && !capabilities(p, providers[p], (saved ?? current).model).available)
      blocked = paidApi(p)
        ? 'API-Modell im Profil prüfen.'
        : local(p)
          ? 'Lokales Modell nicht verfügbar. Modellkennung im Profil prüfen.'
          : 'Diese CLI unterstützt nur das Standardmodell. Profil prüfen.'
    for (const key of checks)
      if (role?.policy[key] === 'ask') permissions.add(askText(key, following ? '' : vault))
    const denied = checks.find((key) => role?.policy[key] === 'deny')
    if (denied) {
      blocked = role?.name + ' verbietet die Aktion „' + rules[denied] + '“.'
      break
    }
  }
  const unavailable = participants.find((p) => !providers[p].ready)
  function startIssue() {
    if (data?.emergency.since) return 'Notstopp aktiv.'
    if (!following && vault && (!local(author) || mode !== 'direct' || knowledge?.length))
      return 'Obsidian entfernen oder lokalen Direktauftrag ohne weiteres Wissen wählen.'
    if (paidApi(unavailable))
      return names[unavailable!] + ' unter Verbindungen für diese Sitzung aktivieren.'
    if (blocked) return blocked
    if (mixed && !run && (!agents[first] || !agents[second]))
      return 'Für gemischte Reviews beide Profile auswählen.'
    if (checking) return 'Verbindungen werden geprüft …'
    if (unavailable)
      return (
        names[unavailable] +
        (local(unavailable)
          ? ' starten und ein Modell laden.'
          : ' in der CLI anmelden und Verbindung prüfen.')
      )
    if (busy) return 'Auftrag wird gestartet …'
    if (following && run?.state !== 'done') return 'Auftrag noch nicht abgeschlossen.'
    if (following && total > contextLimit) return 'Weniger Kontext auswählen.'
    if (following && !chosen.length) return 'Nachrichten für die Folgefrage auswählen.'
    if (!value.trim()) return following ? 'Folgefrage eingeben.' : 'Auftrag eingeben.'
    return ''
  }
  const reason = startIssue()
  const enabled = !reason
  function resetContext() {
    setFollowing(false)
    setChosen([])
    setQuestion('')
  }
  async function directChat(id: string) {
    const a = data?.team.agents.find((p) => p.id === id && p.state === 'active' && p.position)
    if (!a) throw Error('Profil ist nicht aktiv oder ohne Position.')
    const room = data?.rooms.find(
      (r) =>
        r.members.length === 1 &&
        r.members[0].id === id &&
        r.members[0].position === a.position &&
        r.members[0].provider === a.provider,
    )
    const key = room?.id ?? (await api.createRoom({ title: a.name, members: [id] }))
    visit('chats', key)
  }
  function open(key: string) {
    setVault('')
    attach(undefined)
    visit('home')
    if (key !== id) resetContext()
    setDock(null)
    if (key !== id) setMessages([])
    select(key)
    warn('')
  }
  async function submit() {
    if (!enabled) return
    setBusy(true)
    try {
      const key = await api.start(
        following && run
          ? {
              prompt: question,
              mode: run.mode,
              author: run.author,
              context: { source: run.id, senders: chosen },
            }
          : {
              prompt,
              mode,
              author,
              knowledge,
              vault: vault || undefined,
              agents:
                mode === 'review'
                  ? { [author]: agents[author], [second]: agents[second] }
                  : { [author]: agents[author] },
            },
      )
      if (!following) edit('')
      open(key)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }
  function card(p: Provider, role: string) {
    const completed = messages.some((m) => m.sender === p)
    const status = providers[p]
    const options = data!.team.agents.filter(
      (a) => a.provider === p && a.position && a.state === 'active',
    )
    const selected = options.find((a) => a.id === agents[p])
    const old = run?.cast?.[p]
    return (
      <article className={working === p && run?.state === 'running' ? 'working' : ''}>
        <Avatar id={p} />
        <div>
          <small className="roleLabel">
            {p === first ? '01' : '02'} / {role}
          </small>
          <strong>{names[p]}</strong>
          {old && (
            <small title={old.instructions}>
              {old.name} · {old.role} · {old.model || 'CLI-Standard'}
            </small>
          )}
          {!run && (options.length > 0 || agents[p]) && (
            <select
              className="profileChoice"
              aria-label={'Profil für ' + names[p]}
              value={agents[p] ?? ''}
              onChange={(e) => pick({ ...agents, [p]: e.target.value || undefined })}
            >
              <option value="">Standard</option>
              {agents[p] && !selected && (
                <option disabled value={agents[p]}>
                  Nicht verfügbar
                </option>
              )}
              {options.map((a) => (
                <option
                  key={a.id}
                  value={a.id}
                  disabled={status.ready && !capabilities(p, status, a.model).available}
                >
                  {a.name} · {data!.team.positions.find((pos) => pos.id === a.position)?.name}
                </option>
              ))}
            </select>
          )}
          {!run && selected && (
            <small className="chosenModel">{selected.model || 'CLI-Standard'}</small>
          )}
        </div>
        <span
          className={'badge ' + ((run ? completed : status.ready) ? 'ok' : '')}
          title={run ? undefined : status.version || status.label}
        >
          <i />
          {run
            ? completed
              ? 'Fertig'
              : run.state === 'running'
                ? working === p
                  ? 'Aktiv'
                  : 'Wartet'
                : 'Kein Ergebnis'
            : status.label}
        </span>
      </article>
    )
  }
  /** Orders have their own page. Everything else opens as a tab of the workspace. */
  function hand(goal: NonNullable<DeskProps['wish']>['goal'], beside = false) {
    if ('run' in goal) return open(goal.run)
    openDesk(true)
    want({ goal, beside })
    visit('desk')
  }
  const toDesk = () => {
    openDesk(true)
    visit('desk')
  }
  const configure = (c: Category) => {
    categorize(c)
    visit('settings')
  }
  const act = (id: ShortcutId, run: () => void, hint = 'Ansicht', words = ''): Choice => ({
    key: 'go:' + id,
    label: { new: 'Neuer Auftrag', projects: 'Projekte verwalten' }[id as string] ?? pageNames[id]!,
    hint: hint + ' · ' + show(id),
    words,
    run,
  })
  const actions: Choice[] = [
    act('new', () => open(''), 'Aktion', 'auftrag starten fragen'),
    ...(desk
      ? []
      : [
          act('desk', toDesk),
          { key: 'start', label: 'Startseite', hint: 'Ansicht', run: () => visit('start') },
          act('dash', () => visit('dash')),
          act('board', () => visit('board')),
          act('chats', () => visit('chats')),
          act('results', () => visit('results')),
          act('library', () => visit('library')),
          { key: 'graph', label: 'Graph', hint: 'Ansicht', run: () => visit('graph') },
        ]),
    { key: 'team', label: 'Agenten verwalten', hint: 'Fenster', run: () => manage(true) },
    act('projects', () => setWorkspace(true), 'Fenster', 'ordner git dateien'),
    { key: 'skills', label: 'Skills', hint: 'Fenster', run: () => openSkills(true) },
    { key: 'space', label: 'Teambereich', hint: 'Fenster', run: () => share(null) },
    ...(setup
      ? [{ key: 'setup', label: 'Einrichtung', hint: 'Ansicht', run: () => visit('setup') }]
      : []),
    {
      key: 'light',
      label: light ? 'Dunkle Darstellung' : 'Helle Darstellung',
      hint: 'Aktion',
      run: () => savePrefs({ theme: light ? 'dark' : 'light' }),
    },
    ...(checking || active
      ? []
      : [
          {
            key: 'check',
            label: 'Verbindungen prüfen',
            hint: 'Aktion',
            run: () => void api.refresh().catch(fail),
          },
        ]),
    { key: 'help', label: 'Hilfe zu dieser Ansicht', hint: show('help'), run: () => help(true) },
    { key: 'beta', label: 'Beta-Test', hint: 'Fenster', run: () => showBeta(true) },
    ...settingChoices(configure),
  ]
  press.current = (id) => {
    // The workspace has its own search, navigation and lower area.
    if (desk && ['find', 'nav', 'dock'].includes(id)) return
    if (id === 'find') {
      void api.projects().then(list, fail)
      find(true)
    } else if (id === 'help') help(true)
    else if (id === 'new') open('')
    else if (id === 'projects') setWorkspace(true)
    else if (id === 'nav') toggle(!sidebar)
    else if (id === 'dock') {
      loadTerminal(true)
      setDock(terminal ? null : 'terminal')
    } else if (id === 'desk') toDesk()
    else if (id === 'settings') visit('settings')
    else visit(id as Page)
  }
  return (
    <div className={'shell ' + (light ? 'light' : '')}>
      {workspace && (
        <Workspace
          initial={initialProject}
          data={data}
          close={() => {
            setWorkspace(false)
            focusProject(undefined)
          }}
        />
      )}
      {shared !== undefined && (
        <Collab
          seed={shared}
          close={() => share(undefined)}
          useProfile={(value) => {
            share(undefined)
            prepare(value)
            manage(true)
          }}
        />
      )}
      {skillOpen && (
        <Skills
          data={data}
          close={() => openSkills(false)}
          insert={
            page === 'home' && (!run || following)
              ? (text) => {
                  if ((text + value).length > 12000) {
                    window.alert('Auftrag zu lang. Bitte kürzen.')
                    return
                  }
                  ;(following ? setQuestion : edit)(text + value)
                  openSkills(false)
                }
              : undefined
          }
        />
      )}
      {helping && <Help page={page} close={() => help(false)} />}
      {finding && (
        <Finder
          choices={[...subjects(data, projects), ...actions]}
          projects={projects}
          close={() => find(false)}
          jump={(hit) => {
            find(false)
            hand(goalOf(hit))
          }}
          pick={(c, beside) => {
            find(false)
            if (c.tab) hand({ tab: c.tab, item: c.item }, beside)
            else c.run?.()
          }}
        />
      )}
      {beta && <Beta build={data.build} close={() => showBeta(false)} />}
      {managing && (
        <TeamEditor
          blueprint={blueprint}
          team={data.team}
          providers={providers}
          close={() => {
            prepare(undefined)
            manage(false)
          }}
        />
      )}
      {(desk ? deskSidebar : sidebar) && (
        <aside>
          <div className="brand">
            <OrbitMark />
            NEXUS
          </div>
          <button className={page === 'start' ? 'selected' : ''} onClick={() => visit('start')}>
            <House /> Startseite
          </button>
          <div className="domain">Ausführen</div>
          <button
            className={desk ? 'selected' : ''}
            onClick={() => {
              openDesk(true)
              visit('desk')
            }}
          >
            <LayoutPanelLeft /> Arbeitsoberfläche
          </button>
          <button className={dash ? 'selected' : ''} onClick={() => visit('dash')}>
            <LayoutDashboard /> Leitstand
          </button>
          <button
            className={'new' + (page === 'home' && !run ? ' selected' : '')}
            onClick={() => open('')}
          >
            <Plus /> Neuer Auftrag
          </button>
          <button className={board ? 'selected' : ''} onClick={() => visit('board')}>
            <Kanban /> Aufgaben
          </button>
          <button className={chats ? 'selected' : ''} onClick={() => visit('chats')}>
            <MessageSquare /> Chats
          </button>
          <button className={page === 'results' ? 'selected' : ''} onClick={() => visit('results')}>
            <Files /> Ergebnisse
          </button>
          <div className="domain">Kontext</div>
          <button onClick={() => share(null)}>
            <Users />
            Teambereich
          </button>
          <button onClick={() => setWorkspace(true)}>
            <FolderOpen /> Projekte
          </button>
          <button className={library ? 'selected' : ''} onClick={() => visit('library')}>
            <BookOpen /> Wissen
          </button>
          <button className={graph ? 'selected' : ''} onClick={() => visit('graph')}>
            <Network /> Graph
          </button>
          <div className="domain">System</div>
          <button onClick={() => openSkills(true)}>
            <Blocks /> Skills
          </button>
          <button onClick={() => manage(true)}>
            <Users /> Agenten verwalten
          </button>
          <button
            className={page === 'setup' ? 'selected' : ''}
            disabled={!setup}
            onClick={() => visit('setup')}
          >
            <Compass /> Einrichtung
          </button>
          <button
            className={page === 'settings' ? 'selected' : ''}
            title={'Einstellungen · ' + show('settings')}
            onClick={() => visit('settings')}
          >
            <Settings2 /> Einstellungen
          </button>
          <h4>
            <History />
            Verlauf <span>{runs.length}</span>
          </h4>
          {runs.length > 0 && (
            <input
              className="historySearch"
              type="search"
              aria-label="Verlauf durchsuchen"
              placeholder="Verlauf durchsuchen"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}
          <nav>
            <Runs runs={runs} term={term} selected={id} open={openRun} />
          </nav>
          <div className="local">
            <Database />
            Lokale Historie
          </div>
        </aside>
      )}
      <main>
        <header>
          <button
            title="Seitenleiste"
            onClick={() => (desk ? toggleDesk(!deskSidebar) : toggle(!sidebar))}
          >
            <PanelLeft />
          </button>
          <span className="workspaceName">{setup?.workspace || 'Arbeitsbereich'}</span>{' '}
          <ChevronRight />
          <b>
            {page === 'start'
              ? 'Startseite'
              : desk
                ? 'Arbeitsoberfläche'
                : page === 'settings'
                  ? 'Einstellungen'
                  : page === 'results'
                    ? 'Ergebnisse'
                    : dash
                      ? 'Leitstand'
                      : library
                        ? 'Wissen'
                        : graph
                          ? 'Graph'
                          : board
                            ? 'Aufgaben'
                            : chats
                              ? 'Nachrichten'
                              : page === 'setup'
                                ? 'Einrichtung'
                                : run
                                  ? 'Auftrag'
                                  : 'Neuer Auftrag'}
          </b>
          <div className="spacer" />
          <button
            title="Verbindungen prüfen"
            disabled={checking || !!active}
            onClick={() => api.refresh().catch(fail)}
          >
            <RefreshCw className={checking ? 'spin' : ''} />
            <span className="wide">Verbindungen prüfen</span>
          </button>
          {!desk && (
            <button
              title={'Suchen und öffnen · ' + show('find')}
              onClick={() => press.current('find')}
            >
              <Search />
            </button>
          )}
          {!desk && <HaltButton fail={fail} />}
          <button title={'Hilfe zu dieser Ansicht · ' + show('help')} onClick={() => help(true)}>
            <CircleHelp />
          </button>
          <button
            title="Darstellung wechseln"
            onClick={() => savePrefs({ theme: light ? 'dark' : 'light' })}
          >
            {light ? <Moon /> : <Sun />}
          </button>
        </header>
        <EmergencyBar state={data.emergency} />
        {deskOpen && (
          <Desk
            data={data}
            hidden={!desk}
            terminal={consoleHost}
            showTerminal={(visible) => {
              if (visible) loadTerminal(true)
              showTerminal(visible)
            }}
            editing={workspace}
            openRun={open}
            compose={() => open('')}
            manage={() => manage(true)}
            projects={() => setWorkspace(true)}
            share={(hit) => share({ title: hit.title.slice(0, 140), body: hit.snippet })}
            actions={actions}
            wish={wish}
          />
        )}
        {page === 'settings' && (
          <Settings
            at={category}
            open={categorize}
            data={data}
            workspace={setup?.workspace ?? ''}
            editing={workspace}
            checking={checking}
            refresh={() => void api.refresh().catch(fail)}
            fail={fail}
            go={{
              manage: () => manage(true),
              skills: () => openSkills(true),
              projects: () => setWorkspace(true),
              setup: setup && (() => visit('setup')),
              library: () => visit('library'),
              compose: () => open(''),
              beta: () => showBeta(true),
              team: () => share(null),
            }}
          />
        )}
        {page === 'results' && (
          <Results
            share={(hit) => share({ title: hit.title.slice(0, 140), body: hit.snippet })}
            rooms={data.rooms}
            jump={(hit) => {
              if (hit.kind === 'Auftrag') open(hit.id)
              else if (hit.kind === 'Chat') visit('chats', hit.room + '/' + hit.id)
              else visit(hit.kind === 'Aufgabe' ? 'board' : 'library', hit.id)
            }}
          />
        )}
        {page === 'setup' && setup && (
          <Setup
            state={setup}
            data={data}
            change={setSetup}
            close={() => visit('home')}
            start={() => open('')}
            manage={() => manage(true)}
          />
        )}
        {page === 'start' && (
          <Landing
            projectsOpen={workspace}
            project={(id) => {
              focusProject(id)
              setWorkspace(true)
            }}
            data={data}
            open={open}
            visit={visit}
            desk={() => {
              openDesk(true)
              visit('desk')
            }}
            setup={!!setup && inviting}
            draft={!!prompt.trim()}
          />
        )}
        {dash && <Dashboard data={data} visit={visit} manage={() => manage(true)} />}
        {graph && (
          <Suspense fallback={<p>Graph wird geladen …</p>}>
            <GraphView hidden={false} open={directChat} />
          </Suspense>
        )}
        {chats && (
          <Chats
            initial={direct.split('/')[0]}
            target={direct.split('/')[1]}
            data={data}
            hidden={false}
            manage={() => manage(true)}
          />
        )}
        {board && <Board initial={direct} data={data} hidden={false} />}
        {library && <Library initial={direct} hidden={false} data={data} />}
        <section hidden={page !== 'home'} className={'bench' + (run ? ' executionView' : '')}>
          {!run && setup && inviting && (
            <SetupBanner
              state={setup}
              open={() => visit('setup')}
              hide={() => void api.onboarding({ type: 'hide' }).then(setSetup, fail)}
            />
          )}
          <div className="bar benchTitle">
            {!run && <h1>Neuer Auftrag</h1>}
            {run ? (
              <h3>
                {review ? 'Review' : 'Direkt'} ·{' '}
                {job?.state === 'wartet' ? 'Wartet' : states[run.state]}
              </h3>
            ) : (
              <div className="tabs" role="group" aria-label="Auftragsmodus">
                <button
                  aria-pressed={!review}
                  className={!review ? 'selected' : ''}
                  onClick={() => setMode('direct')}
                >
                  <MessageSquare />
                  Direkt
                </button>
                <button
                  aria-pressed={review}
                  className={review ? 'selected' : ''}
                  disabled={paidApi(author)}
                  onClick={() => setMode('review')}
                >
                  <Workflow />
                  Review
                </button>
              </div>
            )}
            <div className="spacer" />
            {run && review && (
              <button aria-pressed={split} onClick={() => setSplit(!split)}>
                {split ? 'Untereinander' : 'Nebeneinander'}
              </button>
            )}
            {run?.context && (
              <button
                title={'Übernommen von ' + run.context.senders.map((s) => names[s]).join(', ')}
                onClick={() => open(run.context!.source)}
              >
                ← Ursprung öffnen
              </button>
            )}
            {!run && (
              <>
                <select
                  aria-label="Anbieter für den Entwurf"
                  value={author}
                  onChange={(e) => {
                    if (paidApi(e.target.value)) setMode('direct')
                    setJudge(undefined)
                    setAuthor(e.target.value as Provider)
                  }}
                >
                  {(
                    [
                      'codex',
                      'claude',
                      'ollama',
                      'studio',
                      'openai',
                      'anthropic',
                      'compatible',
                    ] as const
                  ).map((p) => (
                    <option key={p} value={p}>
                      {names[p]}
                    </option>
                  ))}
                </select>
                {review && (
                  <select
                    aria-label="Anbieter für die Prüfung"
                    value={second}
                    onChange={(e) => setJudge(e.target.value as Provider)}
                  >
                    {reviewOptions(first).map((p) => (
                      <option key={p} value={p} disabled={!providers[p].ready}>
                        {names[p]}
                        {providers[p].ready ? '' : ' · nicht bereit'}
                      </option>
                    ))}
                  </select>
                )}
                {!review && !paidApi(author) && (
                  <button onClick={() => setAuthor(second)}>
                    <ArrowLeftRight /> Anbieter wechseln
                  </button>
                )}
              </>
            )}
          </div>
          <div className="benchBody">
            <div className="surface">
              <div className="flow">
                {card(first, review ? 'Entwurf' : 'Antwort')}
                {review && (
                  <>
                    {run ? (
                      <ArrowRight />
                    ) : (
                      <div className="wire">
                        <button
                          title="Rollen tauschen"
                          aria-label="Rollen tauschen"
                          onClick={() => {
                            setJudge(first)
                            setAuthor(second)
                          }}
                        >
                          <ArrowLeftRight />
                        </button>
                      </div>
                    )}
                    {card(second, 'Prüfung')}
                  </>
                )}
              </div>
              {run && (
                <div className={'scroll' + (split && review ? ' paired' : '')}>
                  {messages.map((m) => (
                    <div
                      className={'msg' + (chosen.includes(m.sender) ? ' included' : '')}
                      key={m.sender}
                    >
                      {following && (
                        <input
                          type="checkbox"
                          aria-label={'Nachricht von ' + names[m.sender] + ' übernehmen'}
                          checked={chosen.includes(m.sender)}
                          onChange={(e) => {
                            const checked = e.target.checked
                            setChosen((old) =>
                              checked ? [...old, m.sender] : old.filter((s) => s !== m.sender),
                            )
                          }}
                        />
                      )}
                      <Avatar id={m.sender} />
                      <div>
                        <b>
                          {m.sender !== 'user' && run.cast?.[m.sender]
                            ? run.cast[m.sender]!.name + ' · ' + names[m.sender]
                            : names[m.sender]}
                        </b>{' '}
                        <small>{time(m.created)}</small>
                        <CopyButton text={m.body} label="Nachricht kopieren" />
                        <MessageText text={m.body} />
                      </div>
                    </div>
                  ))}
                  {run.state === 'running' &&
                    working &&
                    preview &&
                    !messages.some((m) => m.sender === working) && (
                      <div className="msg partial">
                        <Avatar id={working} />
                        <div>
                          <b>{names[working]}</b> <small>Live-Vorschau · unvollständig</small>
                          <MessageText text={preview} />
                        </div>
                      </div>
                    )}
                  {run.state === 'running' && working && (
                    <p className="line">
                      <LoaderCircle className="spin" />
                      {names[working]} arbeitet …
                    </p>
                  )}
                  {job?.state === 'wartet' && (
                    <p className="line" role="status">
                      In der Warteschlange · {job.reason}
                    </p>
                  )}
                  {run.error && <p className="hint">{run.error}</p>}
                  <div ref={bottom} />
                </div>
              )}
              {error && <p className="hint">{error}</p>}
              {run && !following ? (
                <div className="actions">
                  <button className="new" onClick={() => open('')}>
                    <Plus />
                    Neuer Auftrag
                  </button>
                  {run.state === 'done' && (
                    <button
                      className="primary"
                      onClick={() => {
                        setFollowing(true)
                        document.querySelector('.scroll')?.scrollTo(0, 0)
                      }}
                    >
                      <MessageSquare />
                      Gespräch fortsetzen
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {following && (
                    <div className="contextBar">
                      <span className={total > contextLimit ? 'failed' : ''}>
                        {!chosen.length
                          ? 'Oben Nachrichten auswählen'
                          : chosen.length +
                            ' ausgewählt · ' +
                            total.toLocaleString('de-DE') +
                            ' / 48.000 Zeichen'}
                      </span>
                      <button onClick={resetContext}>Abbrechen</button>
                    </div>
                  )}
                  <div className="composer">
                    <div className="bar">
                      <label htmlFor="brief">{following ? 'Folgefrage' : 'Arbeitsauftrag'}</label>
                      <div className="spacer" />
                      <small>{value.length.toLocaleString('de-DE')} / 12.000</small>
                    </div>
                    <textarea
                      id="brief"
                      maxLength={12000}
                      value={value}
                      ref={area}
                      onChange={(e) =>
                        following ? setQuestion(e.target.value) : edit(e.target.value)
                      }
                      placeholder={
                        following ? 'Stelle deine Folgefrage …' : 'Beschreibe deinen Auftrag …'
                      }
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') void submit()
                      }}
                    />
                    {!following && (
                      <div className="templates">
                        {templates.map(({ label, Icon, text }) => (
                          <button
                            key={label}
                            disabled={text.length + prompt.length > 12000}
                            onClick={() => {
                              edit(text + prompt)
                              area.current?.focus()
                            }}
                          >
                            <Icon />
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {!following && (
                    <div className="tray">
                      <VaultPicker
                        value={vault}
                        change={setVault}
                        enabled={local(author) && mode === 'direct' && !knowledge?.length}
                      />
                      <MemoryPicker
                        team={data.team}
                        ids={participants.map((p) => agents[p])}
                        value={knowledge}
                        change={attach}
                      />
                      <button onClick={() => openSkills(true)}>
                        <Blocks /> Skill einfügen
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="checksPanel">
              {run && !following ? (
                <>
                  <h2>Ablauf</h2>
                  {(['user', ...participants] as const).map((sender, i) => {
                    const item = messages.find((m) => m.sender === sender)
                    const live = run.state === 'running' && sender === working
                    return (
                      <div key={sender} className="step">
                        <span className={item ? 'done' : live ? 'stopped' : ''}>
                          {item ? (
                            <CircleCheck />
                          ) : live ? (
                            <LoaderCircle className="spin" />
                          ) : (
                            <CircleStop />
                          )}
                          {['Auftrag', review ? 'Entwurf' : 'Antwort', 'Prüfung'][i]}
                        </span>
                        <small>
                          {item
                            ? time(item.created)
                            : live
                              ? 'Aktiv'
                              : run.state === 'running'
                                ? 'Wartet'
                                : 'Offen'}
                        </small>
                      </div>
                    )
                  })}
                  <div className="railEnd">
                    <small>
                      {local(first) ? 'Lokale Verarbeitung' : 'Online-Auftrag'} · Textausgabe
                    </small>
                    <button onClick={() => visit('board')}>
                      <Kanban /> Aufgaben öffnen
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2>Startprüfung</h2>
                  <div className="domain">Verbindungen</div>
                  {participants.map((p) => (
                    <div key={p} className="step">
                      {names[p]}
                      <small className={providers[p].ready ? 'ok' : 'stopped'}>
                        {providers[p].ready ? 'Bereit' : providers[p].label}
                      </small>
                    </div>
                  ))}
                  <div className="domain">Übertragung</div>
                  <p>
                    {mixed
                      ? 'Lokal und online · Freigabe erforderlich'
                      : local(first)
                        ? 'Lokaler Dienst'
                        : 'Online · Kontingentverbrauch möglich'}
                  </p>
                  <p>
                    {review
                      ? 'Auftrag und Kontext gehen an beide Anbieter. ' +
                        names[second] +
                        ' erhält auch den Entwurf.'
                      : 'Empfänger für Auftrag und Kontext · ' + names[first]}
                  </p>
                  {!!knowledge?.length && <p>{knowledge.length} Wissenseinträge ausgewählt</p>}
                  {!!permissions.size && (
                    <p className="stopped">
                      Rückfrage vor dem Start · {[...permissions].join(', ')}
                    </p>
                  )}
                  <div className="railEnd">
                    <p role="status" className={reason ? 'hint' : 'ok'}>
                      {reason || 'Start möglich'}
                    </p>
                    {unavailable && !checking && (
                      <button onClick={() => configure('models')}>Verbindungen einrichten</button>
                    )}
                    <button className="primary" disabled={!enabled} onClick={submit}>
                      {following ? 'Folgefrage senden' : review ? 'Review starten' : 'Senden'}
                      <ArrowUp />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
        {dock === 'links' && <Connections providers={providers} active={!!active} />}
        {dock === 'backup' && <Backup active={!!active} />}
        {dock === 'events' && (
          <div className="dockInfo">
            {!runs.length && <small>Noch keine Einzelaufträge.</small>}
            {runs.slice(0, 4).map((r) => (
              <button key={r.id} onClick={() => open(r.id)}>
                <small>
                  {time(r.created)} · {states[r.state]}
                </small>
                <b>{r.title}</b>
              </button>
            ))}
          </div>
        )}
        {terminal && (
          <div className="terminalDrawer">
            <Slot node={consoleHost} />
          </div>
        )}
        {loaded &&
          createPortal(
            <Suspense fallback={<p>Terminal wird geladen …</p>}>
              <ConsolePanel visible={terminal || deskTerminal} />
            </Suspense>,
            consoleHost,
          )}
        <footer hidden={desk}>
          <button
            aria-pressed={terminal}
            onClick={() => {
              loadTerminal(true)
              setDock(terminal ? null : 'terminal')
            }}
          >
            <Terminal />
            {terminal ? 'Einklappen' : 'Terminal'}
          </button>
          <button
            aria-pressed={dock === 'links'}
            onClick={() => setDock(dock === 'links' ? null : 'links')}
          >
            Verbindungen
          </button>
          <button
            aria-pressed={dock === 'events'}
            onClick={() => setDock(dock === 'events' ? null : 'events')}
          >
            Verlauf
          </button>
          <button
            aria-pressed={dock === 'backup'}
            onClick={() => setDock(dock === 'backup' ? null : 'backup')}
          >
            Daten
          </button>
          <i className={active ? 'live' : ''} />
          {active ? names[active] + ' aktiv' : 'Leerlauf'}
          <Elapsed jobs={data.queue.jobs} />
          <div className="spacer" />
          {active && (
            <button className="stop" onClick={() => api.stop().catch(fail)}>
              <Square />
              Auftrag stoppen
            </button>
          )}
          <button className="betaOpen" onClick={() => showBeta(true)}>
            <ClipboardCheck />
            Beta-Test
          </button>
          NEXUS {data.build.version}
        </footer>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
