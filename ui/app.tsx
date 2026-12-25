import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  RefreshCw,
  ArrowRight,
  ArrowUp,
  Square,
  Database,
  History,
  PanelLeft,
  ChevronRight,
  Terminal,
  Asterisk,
  Workflow,
  UserRound,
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
import './style.css'
const ConsolePanel = lazy(async () => ({ default: (await import('./console.js')).ConsolePanel }))

declare global {
  interface Window {
    nexus: Bridge
  }
}
const api = window.nexus
const names = { codex: 'Codex', claude: 'Claude Code', user: 'Du' }
const icons = { codex: Terminal, claude: Asterisk, user: UserRound }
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
  const [data, setData] = useState<Snapshot>()
  const [id, select] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [author, setAuthor] = useState<Provider>('codex')
  const [mode, setMode] = useState<Request['mode']>('review')
  const [prompt, edit] = useState('')
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const [light, theme] = useState(localStorage.theme === 'light')
  const [sidebar, toggle] = useState(true)
  const [terminal, showTerminal] = useState(false)
  const [loaded, loadTerminal] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const fail = (e: unknown) => warn(String(e))
  useEffect(() => {
    let seq = 0
    const load = async () => {
      const token = ++seq
      const next = await api.snapshot()
      const items = id ? await api.messages(id) : []
      if (token === seq) {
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
  const second = first === 'codex' ? 'claude' : 'codex'
  const review = (run?.mode ?? mode) === 'review'
  const checking = Object.values(providers).some((s) => s.label.startsWith('Wird'))
  const ready = providers[first].ready && (!review || providers[second].ready)
  const enabled = ready && !!prompt.trim() && !busy && !active && !checking
  function open(key: string) {
    showTerminal(false)
    if (key !== id) setMessages([])
    select(key)
    warn('')
  }
  async function submit() {
    if (!enabled) return
    setBusy(true)
    try {
      const key = await api.start({ prompt, mode, author })
      edit('')
      open(key)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }
  function card(p: Provider, role: string) {
    const status = providers[p]
    return (
      <article className={active === p && run?.state === 'running' ? 'working' : ''}>
        <Avatar id={p} />
        <div>
          <small>{role}</small>
          <strong>{names[p]}</strong>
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
          <b>{terminal ? 'Terminal' : run ? 'Auftrag' : 'Neuer Auftrag'}</b>
          <div className="spacer" />
          <button
            className={terminal ? 'selected' : ''}
            onClick={() => {
              loadTerminal(true)
              showTerminal(!terminal)
            }}
          >
            <Terminal />
            {terminal ? 'Zum Auftrag' : 'Terminal'}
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
        <section hidden={terminal}>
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
            {!run && (
              <button onClick={() => setAuthor(second)}>
                <ArrowLeftRight />
                {review ? 'Rollen tauschen' : 'Anbieter wechseln'}
              </button>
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
                  <div className="msg" key={m.sender}>
                    <Avatar id={m.sender} />
                    <div>
                      <b>{names[m.sender]}</b> <small>{time(m.created)}</small>
                      <p>{m.body}</p>
                    </div>
                  </div>
                ))}
                {run.state === 'running' &&
                  active &&
                  data.preview &&
                  !messages.some((m) => m.sender === active) && (
                    <div className="msg partial">
                      <Avatar id={active} />
                      <div>
                        <b>{names[active]}</b> <small>Live-Vorschau · unvollständig</small>
                        <p>{data.preview}</p>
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
          {run ? (
            <button className="new" onClick={() => open('')}>
              <Plus />
              Neuer Auftrag
            </button>
          ) : (
            <>
              {!ready && !checking && (
                <p className="hint">
                  <CircleAlert />
                  {!providers[first].ready
                    ? names[first] + ' in der CLI anmelden und Verbindung prüfen.'
                    : names[second] +
                      ' für Reviews anmelden oder im Direktmodus mit ' +
                      names[first] +
                      ' starten.'}
                </p>
              )}
              <div className="composer">
                <textarea
                  maxLength={12000}
                  value={prompt}
                  ref={area}
                  onChange={(e) => edit(e.target.value)}
                  placeholder="Beschreibe deinen Auftrag …"
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') void submit()
                  }}
                />
                <div className="bar">
                  <small>{prompt.length.toLocaleString('de-DE')} / 12.000</small>
                  <div className="spacer" />
                  <button className="primary" disabled={!enabled} onClick={submit}>
                    {review ? 'Review starten' : 'Senden'}
                    <ArrowUp />
                  </button>
                </div>
              </div>
              <small className="notice">
                Online über {review ? 'beide CLI-Konten inkl. Entwurfsweitergabe' : names[first]} ·
                Kontingentverbrauch möglich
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
          NEXUS 0.2.1
        </footer>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
