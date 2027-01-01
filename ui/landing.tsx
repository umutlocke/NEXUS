import type { Project } from '../shared/project'
import { useEffect, useState, memo } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  PanelsTopLeft,
  ListChecks,
  RotateCw,
  Download,
  Pause,
  Play,
  Plus,
  Folder,
  History,
} from 'lucide-react'
import type { Snapshot } from '../shared/api'
import './landing.css'
export function Landing({
  data,
  open,
  desk,
  visit,
  setup,
  draft,
  project,
  projectsOpen,
}: {
  data: Snapshot
  open: (id: string) => void
  desk: () => void
  visit: (page: 'board' | 'setup') => void
  setup: boolean
  draft: boolean
  project: (id?: string) => void
  projectsOpen: boolean
}) {
  const [recent, show] = useState<Project[]>([])
  const [missing, failed] = useState(false)
  useEffect(() => {
    if (projectsOpen) return
    let live = true
    void window.nexus.projects().then(
      (rows) => {
        if (live) {
          show(rows.slice(0, 3))
          failed(false)
        }
      },
      () => {
        if (live) failed(true)
      },
    )
    return () => {
      live = false
    }
  }, [projectsOpen])
  const { build, runs } = data
  const [channel, choose] = useState<'stable' | 'beta' | 'dev'>(
    build.version.includes('beta') ? 'beta' : 'stable',
  )
  const [paused, pause] = useState(() => localStorage.getItem('nexus.orbit.paused') === '1')
  const direct =
    build.packaged && build.platform === 'win32' && build.arch === 'x64' && channel !== 'dev'
  const [busy, wait] = useState(false)
  const [offer, showOffer] = useState('')
  async function update(action: 'install' | 'check' | 'cancel') {
    if (channel === 'dev') return
    if (action === 'cancel') {
      await window.nexus.updateApp({ action, channel }).catch(() => set('Abbruch nicht möglich.'))
      return
    }
    wait(true)
    showOffer('')
    set(action === 'check' ? 'Prüfe GitHub …' : 'Lade Paket und prüfe Signatur …')
    try {
      const result = await window.nexus.updateApp({ action, channel })
      set(result.message)
      showOffer(result.available ?? '')
    } catch {
      set('Update nicht möglich. Prüfe den Notstopp und laufende Vorgänge.')
    } finally {
      wait(false)
    }
  }
  const [notice, set] = useState('')
  return (
    <div className="landing">
      <div>
        <div className="welcome" data-paused={paused}>
          <button
            className="orbitToggle"
            aria-label={paused ? 'Animation fortsetzen' : 'Animation pausieren'}
            onClick={() => {
              localStorage.setItem('nexus.orbit.paused', paused ? '0' : '1')
              pause(!paused)
            }}
          >
            {paused ? <Play /> : <Pause />}
          </button>
          <Planet />
          <small>NEXUS / START</small>
          <h1>Was steht heute an?</h1>
          <button onClick={() => open('')}>
            <Plus />
            {draft ? 'Entwurf fortsetzen' : 'Auftrag erstellen'}
          </button>
        </div>
        <div className="launchpad">
          <button onClick={desk}>
            <PanelsTopLeft />
            Arbeitsbereich öffnen
            <ArrowRight />
          </button>
          <button onClick={() => visit('board')}>
            <ListChecks />
            Aufgaben ansehen
            <ArrowRight />
          </button>
        </div>
        {setup && (
          <button className="guideLink" onClick={() => visit('setup')}>
            NEXUS einrichten <ArrowRight />
          </button>
        )}
        <div className="startGrid">
          <div>
            <h3>
              <Folder />
              Letzte Projekte
            </h3>
            {missing ? (
              <p>Projektliste nicht verfügbar.</p>
            ) : (
              recent.map((p) => (
                <button key={p.id} title={p.root} onClick={() => project(p.id)}>
                  <span dir="auto">{p.root.split(/[\\/]/).filter(Boolean).pop() || p.root}</span>
                  <ArrowUpRight />
                </button>
              ))
            )}
            <button onClick={() => project()}>
              {recent.length ? 'Projekte verwalten' : 'Projekt hinzufügen'}
              <Plus />
            </button>
            <h3 style={{ marginTop: 24 }}>
              <History />
              Letzte Aufträge
            </h3>
            {runs.slice(0, 5).map((run) => (
              <button key={run.id} onClick={() => open(run.id)}>
                <span dir="auto">{run.title}</span>
                <time>
                  {new Date(run.created).toLocaleDateString('de-DE', {
                    day: '2-digit',
                    month: 'short',
                  })}
                </time>
              </button>
            ))}
            {!runs.length && <p>Hier kannst du deinen ersten Auftrag später wieder öffnen.</p>}
          </div>
          <div>
            <h3>
              <Download />
              Updates
            </h3>
            <p>
              {build.packaged ? 'NEXUS ' + build.version : 'Entwicklung'} ·{' '}
              {build.platform === 'win32'
                ? 'Windows'
                : build.platform === 'darwin'
                  ? 'macOS'
                  : build.platform}{' '}
              / {build.arch}
            </p>
            <select
              aria-label="Downloadquelle"
              disabled={busy}
              value={channel}
              onChange={(e) => {
                showOffer('')
                choose(e.target.value as typeof channel)
                set('')
              }}
            >
              <option value="stable">Stabile Version</option>
              <option value="beta">Beta-Versionen</option>
              <option value="dev">Testpakete · main</option>
            </select>
            <p>
              {channel === 'dev'
                ? 'Nur für Tests. Grünen Lauf öffnen und Paket unter „Artifacts“ wählen.'
                : direct
                  ? 'Vor der Installation wird die lokale Datenbank gesichert.'
                  : 'Falls verfügbar, passendes Paket auf GitHub herunterladen und manuell installieren.'}
            </p>
            {direct && (
              <button onClick={() => void update(busy ? 'cancel' : offer ? 'install' : 'check')}>
                {busy
                  ? 'Abbrechen'
                  : offer
                    ? 'Update laden und neu starten'
                    : 'Nach Updates suchen'}
                <Download />
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => {
                set('')
                void window.nexus
                  .releasePage(channel)
                  .catch(() => set('GitHub konnte nicht geöffnet werden.'))
              }}
            >
              Auf GitHub öffnen
              <ArrowUpRight />
            </button>
            {build.packaged ? (
              <button
                disabled={busy}
                onClick={() => {
                  set('')
                  void window.nexus
                    .restartApp()
                    .then((ok) => {
                      if (!ok) set('Zuerst laufende Vorgänge beenden und Terminals schließen.')
                    })
                    .catch(() => set('Neustart nicht möglich.'))
                }}
              >
                App neu starten
                <RotateCw />
              </button>
            ) : (
              <p>Neustart nur in der installierten App.</p>
            )}
            <span role="status">{notice}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function OrbitMark() {
  return (
    <svg
      aria-hidden="true"
      width="32"
      height="32"
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="20" cy="20" r="11" />
      <ellipse cx="20" cy="20" rx="20" ry="6" transform="rotate(-30 20 20)" />
      {[
        [6, 24],
        [32, 9],
        [26, 32],
      ].map(([x, y]) => (
        <path
          key={x}
          transform={'translate(' + x + ' ' + y + ')'}
          stroke="none"
          fill="currentColor"
          d="M0 -5 1.5 -1.5 5 0 1.5 1.5 0 5 -1.5 1.5 -5 0 -1.5 -1.5Z"
        />
      ))}
    </svg>
  )
}
// Pixels per unit of the drawing. Sharp enough for large windows on a scaled display.
const sharp = 4
/** Paints the digits once. As text in the page they delayed the first picture by 0.7 s. */
function drawGlobe(canvas: HTMLCanvasElement | null) {
  const pen = canvas?.getContext('2d')
  if (!pen) return
  pen.fillStyle = '#adffff'
  pen.font = '2.25px monospace'
  pen.textAlign = 'center'
  const stretch = 1.49 / pen.measureText('0').width
  for (let j = 0; j < 79; j++) {
    const y = (j - 39) * 2.36
    const w = Math.sqrt(94 * 94 - y * y)
    const bend = (24 * w * w) / (94 * 94)
    const count = Math.floor((2 * w) / 1.49)
    pen.globalAlpha = 0.71 + 0.24 * Math.cos(j * 2.7)
    for (let i = 0; i < count; i++) {
      // One curve per latitude, the digits follow its slope.
      const t = (i + 0.5) / count
      const slope = Math.atan((bend * (1 - 2 * t)) / w)
      pen.setTransform(sharp, 0, 0, sharp, 0, 0)
      pen.translate(180 - w + 2 * w * t, 111 + y + 2 * t * (1 - t) * bend)
      pen.rotate(slope)
      pen.scale(stretch, 1)
      const one = Math.abs(Math.sin((j + 1) * 674.23 + i * 194.71) * 943.4) % 1 > 0.5
      pen.fillText(one ? '1' : '0', 0, 0)
    }
  }
}
const Planet = memo(function Planet() {
  // Two layers let the far arc disappear behind the globe.
  const stars = (front: boolean) => (
    <g transform="rotate(-21 180 110)">
      {[0, -12, -24].map((delay) => (
        <path
          key={delay}
          className={'orbitStar ' + (front ? 'near' : 'far')}
          style={{ animationDelay: delay + 's' }}
          fill="white"
          d="M0 -13 Q1 -1 11 0 Q1 1 0 13 Q-1 1 -11 0 Q-1 -1 0 -13"
        />
      ))}
    </g>
  )
  // Separate layers: the graphics card turns the finished globe. In one drawing the browser
  // painted every digit again for each frame and slowed down the whole window.
  return (
    <div className="planet" aria-hidden="true">
      <svg viewBox="0 0 360 220">
        <g transform="rotate(-21 180 110)" stroke="#82ddff">
          <ellipse cx="180" cy="110" rx="171" ry="40" opacity=".45" />
          <ellipse cx="180" cy="110" rx="152" ry="33" opacity=".28" />
        </g>
      </svg>
      <svg viewBox="0 0 360 220">{stars(false)}</svg>
      <svg viewBox="0 0 360 220" className="sphere">
        <defs>
          <radialGradient id="sphere" cx="62%" cy="64%" r="67%">
            <stop stopColor="#04182e" />
            <stop offset=".76" stopColor="#0d3d56" />
            <stop offset="1" stopColor="#46ebff" />
          </radialGradient>
        </defs>
        <circle cx="180" cy="110" r="94" fill="url(#sphere)" />
      </svg>
      <canvas ref={drawGlobe} className="binaryGlobe" width={360 * sharp} height={220 * sharp} />
      <svg viewBox="0 0 360 220">
        <path
          d="M9 110a171 40 0 0 0 342 0"
          transform="rotate(-21 180 110)"
          stroke="#a7fbff"
          strokeWidth="0.9"
        />
      </svg>
      <svg viewBox="0 0 360 220">{stars(true)}</svg>
    </div>
  )
})
