import { useEffect, useRef, useState } from 'react'
import { Play, Pause, StepBack, StepForward, Download } from 'lucide-react'
import type { Fact } from '../shared/graph'
import { formats, serialize, type Format } from '../shared/replay'
export function Timeline({
  tape,
  count,
  seek,
  hidden,
}: {
  tape: Fact[]
  count: number
  seek: (n: number) => void
  hidden: boolean
}) {
  const [playing, play] = useState(false)
  const [speed, rate] = useState(1)
  const [format, pick] = useState<Format>('json')
  const [chat, toggle] = useState(false)
  const [limit, more] = useState(40)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!playing || hidden) return
    if (count >= tape.length) {
      play(false)
      return
    }
    const timer = setTimeout(() => seek(count + 1), 1200 / speed)
    return () => clearTimeout(timer)
  }, [count, playing, speed, hidden, tape, seek])
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [count, chat])
  function go(n: number) {
    play(false)
    seek(n)
  }
  function save() {
    const url = URL.createObjectURL(
      new Blob([serialize(tape, format)], { type: 'application/octet-stream' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'NEXUS-Zeitleiste.' + format
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  const events = tape.slice(0, count).filter((f) => !chat || !!f.message)
  const current = tape[count - 1]
  return (
    <div className="timeline">
      <div className="bar">
        <strong>Replay</strong>
        <small>
          Nur lesend · {count} / {tape.length}
        </small>
        <div className="spacer" />
        <select aria-label="Tempo" value={speed} onChange={(e) => rate(Number(e.target.value))}>
          {[0.5, 1, 2, 4].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <div className="bar controls">
        <button title="Vorheriges Ereignis" disabled={count < 2} onClick={() => go(count - 1)}>
          <StepBack />
        </button>
        <button
          title={playing ? 'Replay pausieren' : 'Replay starten'}
          onClick={() => {
            if (!playing && count >= tape.length) seek(1)
            play(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          title="Nächstes Ereignis"
          disabled={count === tape.length}
          onClick={() => go(count + 1)}
        >
          <StepForward />
        </button>
        <input
          aria-label="Zeitposition"
          type="range"
          min={1}
          max={tape.length}
          value={count}
          onChange={(e) => go(Number(e.target.value))}
        />
      </div>
      <small>
        {new Date(current.at).toLocaleString('de-DE')} · {current.relation}
      </small>
      <div className="bar">
        <button className={!chat ? 'selected' : ''} onClick={() => toggle(false)}>
          Ereignisse
        </button>
        <button className={chat ? 'selected' : ''} onClick={() => toggle(true)}>
          Chatverlauf
        </button>
      </div>
      <div ref={list} className="chronicle">
        {events.length > limit && (
          <button onClick={() => more(limit + 40)}>Ältere Ereignisse</button>
        )}
        {!events.length && <p>Noch keine Chatnachricht.</p>}
        {events.slice(-limit).map((f) => (
          <div key={f.id} className={'fact' + (current.id === f.id ? ' present' : '')}>
            <small>
              {new Date(f.at).toLocaleTimeString('de-DE')} · {f.channel ?? f.relation}
            </small>
            <div>
              <b>
                {f.from.name} → {f.to.name}
              </b>
            </div>
            <small>{f.relation}</small>
            <p>{f.text}</p>
          </div>
        ))}
      </div>
      <div>
        <small>Alle {tape.length} Ereignisse mit Text exportieren</small>
        <div className="bar">
          <select
            aria-label="Exportformat"
            value={format}
            onChange={(e) => pick(e.target.value as Format)}
          >
            {formats.map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
          <button onClick={save}>
            <Download />
            Exportieren
          </button>
        </div>
      </div>
    </div>
  )
}
