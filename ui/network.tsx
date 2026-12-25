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
import { network } from '../shared/network'
import { NetworkMap, tint } from './map'
import './network.css'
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
  const [query, search] = useState('')
  const [selection, select] = useState<string[]>([])
  const [edge, inspect] = useState('')
  const [large, expand] = useState(false)
  const [paused, pause] = useState(false)
  const [pins, setPins] = useState(new Set<string>())
  const [menu, context] = useState<{ x: number; y: number }>()
  const scene = useMemo(() => network(data), [data])
  const point = scene.points.find((p) => p.id === selection[0])
  const bundle = scene.edges.find((e) => e.id === edge)
  const detail =
    bundle?.items ??
    (point
      ? scene.edges
          .filter((b) => selection.includes(b.source) || selection.includes(b.target))
          .flatMap((e) => e.items)
          .sort((a, b) => a.at - b.at)
      : [])
  const results = scene.points.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
  function choose(id: string, multi = false) {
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
    if (/^Agent:[0-9a-f-]{36}$/i.test(id)) void open(id.slice(6)).catch((e) => warn(String(e)))
  }
  const onChat = useRef(chat)
  onChat.current = chat
  useEffect(() => {
    let seq = 0,
      previous: Set<string> | undefined
    let timer: number | undefined
    const load = async () => {
      const key = ++seq
      try {
        const next = await api.graph()
        if (key !== seq) return
        if (previous)
          map.current?.pulse(next.facts.filter((f) => !previous!.has(f.id) && !!f.message))
        previous = new Set(next.facts.map((f) => f.id))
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
        }, 220)
    })
    void load()
    return () => {
      seq++
      off()
      clearTimeout(timer)
    }
  }, [])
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
    choose(p.id)
    map.current?.focus(p.id)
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
        {f.text && <p>{f.text}</p>}
      </div>
    )
  }
  return (
    <div hidden={hidden} className={'network' + (large ? ' expanded' : '')}>
      <div className="tools">
        <strong>Netzwerk</strong>
        <label>
          <Search size={15} />
          <input
            aria-label="Knoten suchen"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Knoten suchen …"
          />
        </label>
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
      {error && (
        <button className="hint" onClick={() => warn('')}>
          {error} <X />
        </button>
      )}
      <div className="mapArea">
        <div className="mapHost" ref={host} onContextMenu={(e) => e.preventDefault()} />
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
          {scene.points.length} Knoten · {scene.edges.length} Verbindungen
        </div>
        {!!query && (
          <div className="lookup">
            {results.length
              ? results.slice(0, 40).map((p) => (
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
                  <button onClick={() => pin(point.id, !pins.has(point.id))}>
                    <Pin />
                    {pins.has(point.id) ? 'Lösen' : 'Fixieren'}
                  </button>
                  {point.id.startsWith('Agent:') && !point.id.startsWith('Agent:default-') && (
                    <button onClick={() => chat(point.id)}>
                      <MessageSquare />
                      Direktchat
                    </button>
                  )}
                </div>
              </>
            )}
            {detail.slice().reverse().map(row)}
          </div>
        )}
      </div>
    </div>
  )
}
