import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  Plus,
  Minus,
  Scan,
  Download,
  Pin,
  X,
  MessageSquare,
  Search,
} from 'lucide-react'
import type { Atlas, Fact, Point } from '../shared/graph'
import { initial, view, display, modes, type Filters, type Mode } from '../shared/views'
import { palette } from '../shared/graph'
import { SlidersHorizontal, Focus } from 'lucide-react'
import { NetworkMap, tint } from './map'
import './network.css'
import { Timeline } from './timeline'
import { useTexts } from './fact-texts'
import { snapshot, replay } from '../shared/replay'
import { History } from 'lucide-react'
const empty: Atlas = { points: [], links: [], facts: [] }
const api = window.nexus
export function Network({
  open,
  hidden,
}: {
  open: (id: string) => Promise<void>
  hidden: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<NetworkMap | null>(null)
  const [data, replace] = useState<Atlas>(empty)
  const [error, warn] = useState('')
  const [tape, freeze] = useState<Fact[]>()
  const [count, seek] = useState(1)
  const [query, search] = useState('')
  const [selection, select] = useState<string[]>([])
  const [edge, inspect] = useState('')
  const [large, expand] = useState(false)
  const [paused, pause] = useState(false)
  const [pins, setPins] = useState(new Set<string>())
  const [menu, context] = useState<{ x: number; y: number }>()
  const [filters, setFilters] = useState(false)
  const [q, setQ] = useState(initial)
  const [now, tick] = useState(Date.now)
  const [details, more] = useState(60)
  useEffect(() => {
    if (hidden || tape || q.mode !== 'Live') return
    tick(Date.now())
    const timer = setInterval(() => tick(Date.now()), 10000)
    return () => clearInterval(timer)
  }, [q.mode, tape, hidden])
  const filtered = useMemo(() => view(data, q, now), [data, q, now])
  const globalSearch = !tape && (q.mode === 'Lokal' || q.focus.length > 0)
  const needsIndex = q !== initial && (filters || (globalSearch && !!query))
  const index = useMemo(
    () => (needsIndex ? view(data, initial).scene.points : undefined),
    [data, needsIndex],
  )
  const full = useMemo(
    () => (tape ? replay(tape, count, q.messages) : filtered.scene),
    [tape, count, filtered, q.messages],
  )
  function timeline() {
    choose('')
    setFilters(false)
    map.current?.zoom(0)
    if (tape) {
      freeze(undefined)
      return
    }
    if (!filtered.facts.length) {
      warn('Keine datierten Ereignisse in dieser Ansicht. Bitte Global wählen.')
      return
    }
    warn('')
    seek(1)
    freeze(snapshot(filtered.facts))
  }
  const scene = useMemo(
    () => (full.points.length > 500 || full.edges.length > 3000 ? display(full, selection) : full),
    [full, selection],
  )
  const change = (patch: Partial<Filters>) => {
    setQ((old) => ({ ...old, ...patch }))
    context(undefined)
    inspect('')
    map.current?.zoom(0)
  }
  function mode(name: Mode) {
    setQ(
      name === 'Global'
        ? initial
        : { ...initial, mode: name, focus: name === 'Lokal' ? selection : [] },
    )
    choose('')
    map.current?.zoom(0)
  }
  function local() {
    change({ mode: 'Lokal', focus: selection })
  }
  const limited = scene.points.length < full.points.length || scene.edges.length < full.edges.length
  const kinds = [...new Set(scene.points.map((p) => p.kind))]
  const choices = (k: string) =>
    (index ?? filtered.scene.points)
      .filter((p) => p.kind === k)
      .map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))
  const projects = () => {
    const found = new Map<string, string>()
    for (const p of index ?? filtered.scene.points)
      if (p.kind === 'Projekt') found.set(p.id.slice(8), p.name)
    for (const f of data.facts) {
      const id = f.project ?? 'local'
      if (!found.has(id)) found.set(id, id)
    }
    return [...found].map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ))
  }
  const point = scene.points.find((p) => p.id === selection[0])
  const bundle = scene.edges.find((e) => e.id === edge)
  const detail =
    bundle?.items ??
    (point
      ? full.edges
          .filter((b) => selection.includes(b.source) || selection.includes(b.target))
          .flatMap((e) => e.items)
          .sort((a, b) => a.at - b.at)
      : [])
  const rows = detail.slice(-details).reverse()
  const text = useTexts(rows)
  const results: Point[] = []
  if (query) {
    const term = query.toLowerCase()
    for (const p of globalSearch && index ? index : full.points) {
      if (p.name.toLowerCase().includes(term)) results.push(p)
      if (results.length === 40) break
    }
  }
  function choose(id: string, multi = false) {
    more(60)
    context(undefined)
    inspect('')
    search('')
    select((old) =>
      !id ? [] : multi ? (old.includes(id) ? old.filter((x) => x !== id) : [id, ...old]) : [id],
    )
  }
  function pin(id: string, yes: boolean) {
    setPins((old) => {
      if (old.has(id) === yes) return old
      const next = new Set(old)
      if (yes) next.add(id)
      else next.delete(id)
      return next
    })
  }
  function chat(id: string) {
    if (tape) return
    if (/^Agent:[0-9a-f-]{36}$/i.test(id)) void open(id.slice(6)).catch((e) => warn(String(e)))
  }
  const onChat = useRef(chat)
  onChat.current = chat
  useEffect(() => {
    if (hidden || tape) return
    let seq = 0,
      previous: Set<string> | undefined
    let timer: number | undefined
    // Large graphs take longer to read. The pause grows with it, so the app stays responsive.
    let pause = 220
    const load = async () => {
      const key = ++seq
      const start = performance.now()
      try {
        const next = await api.graph()
        pause = Math.max(220, 4 * (performance.now() - start))
        if (key !== seq) return
        const ids = new Set<string>()
        const pulses: Fact[] = []
        for (const fact of next.facts) {
          if (!fact.message) continue
          ids.add(fact.id)
          if (previous && !previous.has(fact.id)) pulses.push(fact)
        }
        if (pulses.length) map.current?.pulse(pulses)
        previous = ids
        replace(next)
      } catch (e) {
        warn(String(e))
      }
    }
    const off = api.subscribe(() => {
      if (!timer)
        timer = window.setTimeout(() => {
          timer = undefined
          void load()
        }, pause)
    })
    void load()
    return () => {
      seq++
      off()
      clearTimeout(timer)
    }
  }, [tape, hidden])
  useEffect(() => {
    try {
      const view = (map.current = new NetworkMap(host.current!, {
        choose,
        edge: (id) => {
          choose('')
          inspect(id)
        },
        open: (id) => onChat.current(id),
        pin,
        menu: (id, x, y) => {
          choose(id)
          context({ x, y })
        },
      }))
      return () => {
        view.dispose()
        map.current = null
      }
    } catch (e) {
      warn('WebGL nicht verfügbar · Knoten über die Suche öffnen. ' + String(e))
    }
  }, [])
  useEffect(() => {
    map.current?.update(scene, pins)
  }, [scene])
  useEffect(() => {
    const visible = new Set(scene.points.map((p) => p.id))
    select((old) =>
      old.every((id) => visible.has(id)) ? old : old.filter((id) => visible.has(id)),
    )
    if (edge && !scene.edges.some((e) => e.id === edge)) inspect('')
  }, [scene, edge])
  useEffect(() => {
    if (tape) map.current?.pulse([tape[count - 1]])
  }, [tape, count])
  useEffect(() => map.current?.select(selection), [selection, scene])
  useEffect(() => map.current?.pause(paused || hidden), [paused, hidden])
  useEffect(() => {
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        expand(false)
        choose('')
      }
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [])
  function locate(p: Point) {
    if (!tape && q.mode === 'Lokal') change({ focus: [p.id] })
    choose(p.id)
    requestAnimationFrame(() => map.current?.focus(p.id))
  }
  function exportImage() {
    const url = map.current?.image()
    if (url) {
      const a = document.createElement('a')
      a.href = url
      a.download = 'NEXUS-Graph.png'
      a.click()
    }
  }
  function row(f: Fact) {
    return (
      <div key={f.id} className="fact">
        <small>
          {f.at ? new Date(f.at).toLocaleString('de-DE') : 'Aktuell'} · {f.relation}
        </small>
        <div>
          <button onClick={() => locate(f.from)}>{f.from.name}</button> →{' '}
          <button onClick={() => locate(f.to)}>{f.to.name}</button>
        </div>
        {f.channel && <small>{f.channel}</small>}
        {f.text && <p>{text(f)}</p>}
      </div>
    )
  }
  return (
    <div hidden={hidden} className={'network' + (large ? ' expanded' : '')}>
      <div className="tools">
        <select
          disabled={!!tape}
          aria-label="Graphansicht"
          value={q.mode}
          onChange={(e) => mode(e.target.value as Mode)}
        >
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <label>
          <Search size={15} />
          <input
            aria-label="Knoten suchen"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Knoten suchen …"
          />
        </label>
        <button className={tape ? 'selected' : ''} onClick={timeline}>
          <History />
          {tape ? 'Replay beenden' : 'Zeitleiste'}
        </button>
        {!tape && (
          <>
            <button className={filters ? 'selected' : ''} onClick={() => setFilters(!filters)}>
              <SlidersHorizontal />
              Filter
            </button>
            {(q.focus.length > 0 ||
              q.kind ||
              q.agent ||
              q.tag ||
              q.strength > 1 ||
              q.start ||
              q.end ||
              q.project ||
              q.messages) && <button onClick={() => mode('Global')}>Zurücksetzen</button>}
          </>
        )}
        <div className="spacer" />
        <button
          title={paused ? 'Animation starten' : 'Animation pausieren'}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button title="Bild speichern" onClick={exportImage}>
          <Download />
        </button>
        <button title="Vollbild" onClick={() => expand(!large)}>
          {large ? <Minimize /> : <Maximize />}
        </button>
      </div>
      {filters && (
        <div className="tools filters">
          <select
            aria-label="Agentenfilter"
            value={q.agent}
            onChange={(e) => change({ agent: e.target.value })}
          >
            <option value="">Alle Agenten</option>
            {choices('Agent')}
          </select>
          <select
            aria-label="Projektfilter"
            value={q.project}
            onChange={(e) => change({ project: e.target.value })}
          >
            <option value="">Alle Projekte</option>
            {projects()}
          </select>
          <select
            aria-label="Tagfilter"
            value={q.tag}
            onChange={(e) => change({ tag: e.target.value })}
          >
            <option value="">Alle Tags</option>
            {choices('Tag')}
          </select>
          <select
            aria-label="Knotentyp"
            value={q.kind}
            onChange={(e) => change({ kind: e.target.value })}
          >
            <option value="">Alle Typen</option>
            {Object.keys(palette).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <label>
            Stärke ab
            <input
              type="number"
              min={1}
              value={q.strength}
              onChange={(e) => change({ strength: Math.max(1, Number(e.target.value)) })}
            />
          </label>
          <label>
            Von
            <input
              type="date"
              value={q.start}
              onChange={(e) => change({ start: e.target.value })}
            />
          </label>
          <label>
            Bis
            <input type="date" value={q.end} onChange={(e) => change({ end: e.target.value })} />
          </label>
          <label>
            <input
              type="checkbox"
              checked={q.messages}
              onChange={(e) => change({ messages: e.target.checked })}
            />
            Nachrichten als Knoten
          </label>
        </div>
      )}
      {error && (
        <button className="hint" onClick={() => warn('')}>
          {error} <X />
        </button>
      )}
      <div className="graphSplit">
        <div className="mapArea">
          <div className="mapHost" ref={host} onContextMenu={(e) => e.preventDefault()} />
          <div className="legend">
            {kinds.map((k) => (
              <span key={k}>
                <i style={{ color: palette[k] }} />
                {k}
              </span>
            ))}
          </div>
          {!scene.points.length && (
            <div className="blank">
              {q.mode === 'Lokal'
                ? 'Knoten über die Suche auswählen.'
                : q.mode === 'Wissen'
                  ? 'Aufgabenkarten mit Artefakten oder #Tags ergänzen.'
                  : q.mode === 'Live'
                    ? 'Keine Aktivität in den letzten fünf Minuten.'
                    : 'Keine passenden Ereignisse.'}
            </div>
          )}
          <div className="scale">
            {[1, 0, -1].map((v, i) => (
              <button
                key={v}
                title={['Vergrößern', 'Einpassen', 'Verkleinern'][i]}
                onClick={() => map.current?.zoom(v)}
              >
                {[<Plus />, <Scan />, <Minus />][i]}
              </button>
            ))}
          </div>
          <div className="counts">
            {scene.points.length}
            {limited ? ' von ' + full.points.length : ''} Knoten · {scene.edges.length}
            {limited ? ' von ' + full.edges.length : ''} Verbindungen
            {q.mode === 'Live' ? ' · letzte 5 Minuten' : ''}
            {q.start || q.end ? ' · nur datierte Ereignisse' : ''}
          </div>
          {!!query && (
            <div className="lookup">
              {results.length
                ? results.map((p) => (
                    <button key={p.id} onClick={() => locate(p)}>
                      <i style={{ color: tint(p, scene) }} />
                      {p.name}
                      <small>{p.kind}</small>
                    </button>
                  ))
                : 'Keine Treffer'}
            </div>
          )}
          {menu && point && (
            <div
              className="pop"
              style={{
                left: Math.max(0, Math.min(menu.x, host.current!.clientWidth - 210)),
                top: Math.max(0, Math.min(menu.y, host.current!.clientHeight - 160)),
              }}
            >
              <button onClick={() => locate(point)}>Zentrieren</button>
              {!tape && <button onClick={local}>Nachbarschaft</button>}
              <button
                onClick={() => {
                  pin(point.id, !pins.has(point.id))
                  context(undefined)
                }}
              >
                {pins.has(point.id) ? 'Lösen' : 'Fixieren'}
              </button>
            </div>
          )}
          {(point || bundle) && (
            <div className="inspector">
              <div className="bar">
                <small>
                  {point ? point.kind : 'Verbindung'}
                  {selection.length > 1 ? ' · ' + selection.length + ' ausgewählt' : ''}
                </small>
                <div className="spacer" />
                <button title="Details schließen" onClick={() => choose('')}>
                  <X />
                </button>
              </div>
              <h3>{point?.name ?? 'Kommunikation & Beziehungen'}</h3>
              {point && (
                <>
                  <p>{[point.info, point.state].filter(Boolean).join(' · ')}</p>
                  <div className="bar">
                    {!tape && (
                      <>
                        <button onClick={() => change({ focus: selection })}>
                          <Focus />
                          Fokus
                        </button>
                        <button onClick={local}>Nachbarschaft</button>
                      </>
                    )}
                    <button onClick={() => pin(point.id, !pins.has(point.id))}>
                      <Pin />
                      {pins.has(point.id) ? 'Lösen' : 'Fixieren'}
                    </button>
                    {!tape &&
                      point.id.startsWith('Agent:') &&
                      !point.id.startsWith('Agent:default-') && (
                        <button onClick={() => chat(point.id)}>
                          <MessageSquare />
                          Direktchat
                        </button>
                      )}
                  </div>
                </>
              )}
              {rows.map(row)}
              {detail.length > details && (
                <button onClick={() => more(details + 60)}>Ältere Einträge</button>
              )}
            </div>
          )}
        </div>
        {tape && <Timeline tape={tape} count={count} hidden={hidden} seek={seek} />}
      </div>
    </div>
  )
}
