import { local, labels } from '../shared/models'
import { other } from '../shared/api'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  FolderOpen,
  LayoutDashboard,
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
import { contextLimit, rules, type Policy } from '../shared/api'
import './style.css'
import { TeamEditor } from './team'
import { Chats } from './chats'
import { Workspace } from './workspace'
import { Skills } from './skills'
import { Board } from './board'
import { Dashboard } from './dashboard'
import { MemoryPicker } from './memory-picker'
import { Library } from './library'
import { Beta } from './beta'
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

function App() {
  const [preview, stream] = useState('')
  const [data, setData] = useState<Snapshot>()
  const [id, select] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [author, setAuthor] = useState<Provider>('codex')
  const [mode, setMode] = useState<Request['mode']>('review')
  const [prompt, edit] = useState('')
  const [following, setFollowing] = useState(false)
  const [question, setQuestion] = useState('')
  const [chosen, setChosen] = useState<Message['sender'][]>([])
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const [light, theme] = useState(localStorage.theme === 'light')
  const [sidebar, toggle] = useState(true)
  const [managing, manage] = useState(false)
  const [workspace, setWorkspace] = useState(false)
  const [skillOpen, openSkills] = useState(false)
  const [beta, showBeta] = useState(false)
  const [agents, pick] = useState<NonNullable<Request['agents']>>({})
  const [terminal, showTerminal] = useState(false)
  const [knowledge, attach] = useState<Request['knowledge']>()
  const [page, navigate] = useState<'home' | 'dash' | 'chats' | 'board' | 'graph' | 'library'>(
    'home',
  )
  const [direct, goTo] = useState('')
  function visit(next: typeof page, target = '') {
    showTerminal(false)
    goTo(target)
    navigate(next)
  }
  const graph = page === 'graph',
    chats = page === 'chats',
    board = page === 'board',
    library = page === 'library',
    dash = page === 'dash'
  const [loaded, loadTerminal] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const fail = (e: unknown) => warn(String(e))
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
        setData(next)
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
  if (!data) return <main>{error || 'NEXUS wird geladen …'}</main>
  const { providers, active, runs } = data
  const run = runs.find((r) => r.id === id)
  const first = run?.author ?? author
  const second = other(first)
  const review = (run?.mode ?? mode) === 'review'
  const checking = Object.values(providers).some((s) => s.label.startsWith('Wird'))
  const ready = providers[first].ready && (!review || providers[second].ready)
  const total = messages.reduce((n, m) => n + (chosen.includes(m.sender) ? m.body.length : 0), 0)
  const value = following ? question : prompt
  const participants: Provider[] = review ? [first, second] : [first]
  let blocked = ''
  for (const p of participants) {
    const saved = run?.cast?.[p]
    const wanted = run ? saved?.id : agents[p]
    if (!wanted) {
      if (local(p)) blocked = 'Lokales Profil mit Modellkennung auswählen.'
      continue
    }
    const current = data.team.agents.find((a) => a.id === wanted)
    if (
      !current ||
      current.state !== 'active' ||
      !current.position ||
      current.provider !== p ||
      (saved && saved.position !== current.position)
    ) {
      blocked = run
        ? 'Die frühere Besetzung ist nicht verfügbar. Starte einen neuen Auftrag.'
        : 'Profil für ' + names[p] + ' nicht mehr verfügbar. Bitte neu auswählen.'
      break
    }
    const role = data.team.positions.find((r) => r.id === current.position)
    if (local(p) && !providers[p].models?.some((m) => m.name === (saved ?? current).model))
      blocked = 'Lokales Modell nicht verfügbar. Modellkennung im Profil prüfen.'
    const checks: (keyof Policy)[] = local(p) ? [] : ['online']
    if (review) checks.push('review')
    if (following) checks.push('context')
    const denied = checks.find((key) => role?.policy[key] === 'deny')
    if (denied) {
      blocked = role?.name + ' verbietet die Aktion „' + rules[denied] + '“.'
      break
    }
  }
  const enabled =
    !blocked &&
    ready &&
    !!value.trim() &&
    !busy &&
    !active &&
    !checking &&
    (!following || (run?.state === 'done' && chosen.length > 0 && total <= contextLimit))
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
    attach(undefined)
    visit('home')
    if (key !== id) resetContext()
    showTerminal(false)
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
    const status = providers[p]
    const options = data!.team.agents.filter(
      (a) => a.provider === p && a.position && a.state === 'active',
    )
    const selected = options.find((a) => a.id === agents[p])
    const old = run?.cast?.[p]
    return (
      <article className={active === p && run?.state === 'running' ? 'working' : ''}>
        <Avatar id={p} />
        <div>
          <small>{role}</small>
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
                <option key={a.id} value={a.id}>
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
          className={'badge ' + (status.ready ? 'ok' : '')}
          title={status.version ? 'CLI ' + status.version : status.label}
        >
          <i />
          {status.label}
        </span>
      </article>
    )
  }
  return (
    <div className={'shell ' + (light ? 'light' : '')}>
      {workspace && <Workspace data={data} close={() => setWorkspace(false)} />}
      {skillOpen && (
        <Skills
          data={data}
          close={() => openSkills(false)}
          insert={
            page === 'home' && !terminal && (!run || following)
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
      {beta && <Beta build={data.build} close={() => showBeta(false)} />}
      {managing && (
        <TeamEditor
          team={data.team}
          providers={providers}
          close={() => {
            manage(false)
          }}
        />
      )}
      {sidebar && (
        <aside>
          <div className="brand">
            <Workflow size={25} />
            NEXUS
          </div>
          <button className="new" onClick={() => open('')}>
            <Plus />
            Neuer Auftrag
          </button>
          {(
            [
              ['dash', LayoutDashboard, 'Dashboard'],
              ['chats', MessageSquare, 'Chats'],
              ['board', Kanban, 'Aufgaben'],
              ['graph', Network, 'Graph'],
              ['library', BookOpen, 'Wissen'],
            ] as const
          ).map(([key, Icon, label]) => (
            <button key={key} className={page === key ? 'selected' : ''} onClick={() => visit(key)}>
              <Icon />
              {label}
            </button>
          ))}
          <button onClick={() => setWorkspace(true)}>
            <FolderOpen />
            Projekte
          </button>
          <button onClick={() => openSkills(true)}>
            <BookOpen />
            Skills
          </button>
          <button onClick={() => manage(true)}>
            <Users />
            Agenten verwalten
          </button>
          <h4>
            <History />
            Verlauf <span>{runs.length}</span>
          </h4>
          <nav>
            {!runs.length && <p>Hier erscheinen deine Aufträge.</p>}
            {runs.map((r) => {
              const Icon = indicators[r.state]
              return (
                <button
                  key={r.id}
                  className={id === r.id ? 'selected' : ''}
                  onClick={() => open(r.id)}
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
          </nav>
          <div className="local">
            <Database />
            Lokale Historie
          </div>
        </aside>
      )}
      <main>
        <header>
          <button title="Seitenleiste" onClick={() => toggle(!sidebar)}>
            <PanelLeft />
          </button>
          Arbeitsbereich <ChevronRight />
          <b>
            {terminal
              ? 'Terminal'
              : dash
                ? 'Dashboard'
                : library
                  ? 'Wissen'
                  : graph
                    ? 'Graph'
                    : board
                      ? 'Aufgaben'
                      : chats
                        ? 'Nachrichten'
                        : run
                          ? 'Auftrag'
                          : 'Neuer Auftrag'}
          </b>
          <div className="spacer" />
          <button
            className={terminal ? 'selected' : ''}
            onClick={() => {
              loadTerminal(true)
              showTerminal(!terminal)
            }}
          >
            <Terminal />
            {terminal
              ? dash
                ? 'Zum Dashboard'
                : library
                  ? 'Zum Wissen'
                  : graph
                    ? 'Zum Graph'
                    : board
                      ? 'Zum Board'
                      : chats
                        ? 'Zum Chat'
                        : 'Zum Auftrag'
              : 'Terminal'}
          </button>
          <button disabled={checking || !!active} onClick={() => api.refresh().catch(fail)}>
            <RefreshCw className={checking ? 'spin' : ''} />
            Verbindungen prüfen
          </button>
          <button
            title="Darstellung wechseln"
            onClick={() => {
              localStorage.theme = light ? 'dark' : 'light'
              theme(!light)
            }}
          >
            {light ? <Moon /> : <Sun />}
          </button>
        </header>
        {dash && !terminal && <Dashboard data={data} visit={visit} manage={() => manage(true)} />}
        {graph && (
          <Suspense fallback={<p>Graph wird geladen …</p>}>
            <GraphView hidden={terminal} open={directChat} />
          </Suspense>
        )}
        {chats && (
          <Chats initial={direct} data={data} hidden={terminal} manage={() => manage(true)} />
        )}
        {board && <Board initial={direct} data={data} hidden={terminal} />}
        {library && <Library hidden={terminal} data={data} />}
        <section hidden={terminal || page !== 'home'}>
          <div className="bar">
            {run ? (
              <h3>
                {review ? 'Review' : 'Direkt'} · {states[run.state]}
              </h3>
            ) : (
              <div className="tabs">
                <button className={!review ? 'selected' : ''} onClick={() => setMode('direct')}>
                  <MessageSquare />
                  Direkt
                </button>
                <button className={review ? 'selected' : ''} onClick={() => setMode('review')}>
                  <Workflow />
                  Review
                </button>
              </div>
            )}
            <div className="spacer" />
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
                  onChange={(e) => setAuthor(e.target.value as Provider)}
                >
                  {(['codex', 'claude', 'ollama', 'studio'] as const).map((p) => (
                    <option key={p} value={p}>
                      {names[p]}
                    </option>
                  ))}
                </select>
                <button onClick={() => setAuthor(second)}>
                  <ArrowLeftRight />
                  {review ? 'Rollen tauschen' : 'Anbieter wechseln'}
                </button>
              </>
            )}
          </div>
          <div className="flow">
            {card(first, review ? 'Entwurf' : 'Antwort')}
            {review && (
              <>
                <ArrowRight />
                {card(second, 'Prüfung')}
              </>
            )}
          </div>
          <div className="scroll">
            {!run ? (
              <div className="intro">
                <div className="mark">{review ? <Workflow /> : <MessageSquare />}</div>
                <h1>Woran möchtest du arbeiten?</h1>
                <p>
                  {review
                    ? names[first] +
                      ' erstellt einen Entwurf. ' +
                      names[second] +
                      ' prüft ihn anschließend.'
                    : 'Dein Auftrag geht direkt an ' + names[first] + '.'}
                </p>
                <div className="templates">
                  {templates.map(({ label, Icon, text }) => (
                    <button
                      key={label}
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
              </div>
            ) : (
              <>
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
                      <p>{m.body}</p>
                    </div>
                  </div>
                ))}
                {run.state === 'running' &&
                  active &&
                  preview &&
                  !messages.some((m) => m.sender === active) && (
                    <div className="msg partial">
                      <Avatar id={active} />
                      <div>
                        <b>{names[active]}</b> <small>Live-Vorschau · unvollständig</small>
                        <p>{preview}</p>
                      </div>
                    </div>
                  )}
                {run.state === 'running' && active && (
                  <p className="line">
                    <LoaderCircle className="spin" />
                    {names[active]} arbeitet …
                  </p>
                )}
                {run.error && <p className="hint">{run.error}</p>}
                <div ref={bottom} />
              </>
            )}
          </div>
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
                  disabled={!!active}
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
              {blocked && (
                <p className="hint">
                  <CircleAlert />
                  {blocked}
                </p>
              )}
              {!blocked && !ready && !checking && (
                <p className="hint">
                  <CircleAlert />
                  {!providers[first].ready
                    ? local(first)
                      ? names[first] + ' starten und lokales Modell bereitstellen.'
                      : names[first] + ' in der CLI anmelden und Verbindung prüfen.'
                    : names[second] +
                      ' für Reviews anmelden oder im Direktmodus mit ' +
                      names[first] +
                      ' starten.'}
                </p>
              )}
              {!following && (
                <MemoryPicker
                  team={data.team}
                  ids={participants.map((p) => agents[p])}
                  value={knowledge}
                  change={attach}
                />
              )}
              <div className="composer">
                <textarea
                  maxLength={12000}
                  value={value}
                  ref={area}
                  onChange={(e) => (following ? setQuestion(e.target.value) : edit(e.target.value))}
                  placeholder={
                    following ? 'Stelle deine Folgefrage …' : 'Beschreibe deinen Auftrag …'
                  }
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') void submit()
                  }}
                />
                <div className="bar">
                  <small>{value.length.toLocaleString('de-DE')} / 12.000</small>
                  <div className="spacer" />
                  <button className="primary" disabled={!enabled} onClick={submit}>
                    {following ? 'Folgefrage senden' : review ? 'Review starten' : 'Senden'}
                    <ArrowUp />
                  </button>
                </div>
              </div>
              <small className="notice">
                {following
                  ? 'Auswahl und Frage an '
                  : local(first)
                    ? 'Lokal über '
                    : 'Online über '}
                {review ? 'beide Anbieter inkl. Entwurfsweitergabe' : names[first]} ·
                {local(first) ? 'Lokaler Dienst' : 'Kontingentverbrauch möglich'}
              </small>
            </>
          )}
        </section>
        {loaded && (
          <Suspense fallback={<p>Terminal wird geladen …</p>}>
            <ConsolePanel visible={terminal} />
          </Suspense>
        )}
        <footer>
          <i className={active ? 'live' : ''} />
          {active ? names[active] + ' aktiv' : 'Kein aktiver Auftrag'}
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
