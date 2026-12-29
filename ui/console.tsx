import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { Plus, TerminalSquare, X } from 'lucide-react'
import '@xterm/xterm/css/xterm.css'
import './console.css'
import type { TerminalAction } from '../shared/api'

type Tab = { id: string; name: string; serial: number; exit?: number }
type Channel = { term: Terminal; fit: FitAddon }
function Pane({ channel, selected }: { channel: Channel; selected: boolean }) {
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
    if (selected) {
      channel.fit.fit()
      channel.term.focus()
    }
  }, [selected, channel])
  return <div ref={ref} hidden={!selected} className="pty" />
}

export function ConsolePanel({ visible }: { visible: boolean }) {
  const [tabs, update] = useState<Tab[]>([])
  const [active, select] = useState('')
  const [options, setOptions] = useState({ names: [] as string[], cwd: '' })
  const [shell, choose] = useState('')
  const [error, warn] = useState('')
  const [pending, setPending] = useState(false)
  const sessions = useRef(new Map<string, Channel>())
  const serial = useRef(0)
  const fail = (e: unknown) => warn(String(e))
  useEffect(() => {
    const api = window.nexus
    void api
      .shells()
      .then((info) => {
        setOptions(info)
        choose(info.names[0] ?? '')
      })
      .catch(fail)
    return api.listen((event) => {
      const channel = sessions.current.get(event.id)
      if (!channel) return
      if ('data' in event) channel.term.write(event.data)
      else {
        channel.term.options.disableStdin = true
        update((prev) => prev.map((t) => (t.id === event.id ? { ...t, exit: event.exitCode } : t)))
      }
    })
  }, [])
  function send(action: TerminalAction) {
    void window.nexus.terminal(action).catch(fail)
  }
  async function create() {
    if (pending || !shell || tabs.length >= 6) return
    warn('')
    setPending(true)
    const id = crypto.randomUUID()
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'Consolas, Menlo, monospace',
      fontSize: 14,
      scrollback: 5000,
      theme: { background: '#111110', foreground: '#f2f1e9', cursor: '#91bfe8' },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    sessions.current.set(id, { term, fit })
    term.onData((data) => send({ type: 'write', id, data }))
    term.onResize(({ cols, rows }) => send({ type: 'resize', id, cols, rows }))
    const tab = { id, name: shell, serial: ++serial.current }
    update((prev) => [...prev, tab])
    select(id)
    try {
      await window.nexus.terminal({ type: 'open', id, shell })
    } catch (e) {
      fail(e)
      remove(id)
    } finally {
      setPending(false)
    }
  }
  function remove(id: string) {
    sessions.current.delete(id)
    update((prev) => prev.filter((t) => t.id !== id))
    select((prev) => (prev === id ? (tabs.find((t) => t.id !== id)?.id ?? '') : prev))
  }
  async function close(id: string) {
    try {
      await window.nexus.terminal({ type: 'close', id })
      remove(id)
      warn('')
    } catch (e) {
      fail(e)
    }
  }
  return (
    <div className="console" hidden={!visible}>
      <div className="tools">
        <select aria-label="Shell" value={shell} onChange={(e) => choose(e.target.value)}>
          {options.names.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="new" disabled={!shell || pending || tabs.length >= 6} onClick={create}>
          <Plus />
          Neues Terminal
        </button>
        <small title={options.cwd}>{options.cwd}</small>
      </div>
      {error && <p className="hint">{error}</p>}
      <div className="sessions">
        {tabs.map((t) => (
          <div key={t.id} className={active === t.id ? 'selected' : ''}>
            <button onClick={() => select(t.id)}>
              {t.serial} · {t.name}
              {t.exit !== undefined ? ' · Exit ' + t.exit : ''}
            </button>
            <button title="Sitzung beenden" disabled={pending} onClick={() => void close(t.id)}>
              <X />
            </button>
          </div>
        ))}
      </div>
      {!tabs.length && (
        <div className="emptyTerm">
          <TerminalSquare size={36} />
          <h2>Lokales Terminal</h2>
          <p>Wähle eine Shell und öffne ein neues Terminal.</p>
          <p>Deine Befehle laufen mit deinen Benutzerrechten im Projektordner.</p>
        </div>
      )}
      {tabs.map((t) => (
        <Pane
          key={t.id}
          selected={visible && active === t.id}
          channel={sessions.current.get(t.id)!}
        />
      ))}
      <small className="shellNote">
        Von dir gestartet · Tabs laufen im Hintergrund weiter, auch nach einem Notstopp. × beendet
        die Sitzung.
      </small>
    </div>
  )
}
