import { useEffect, useRef, useState, type ReactNode } from 'react'
import { rules, unusedRights, type Snapshot } from '../shared/api'
import { labels } from '../shared/models'
import type { Project } from '../shared/project'
import { Backup } from './backup'
import { Connections } from './connections'
import { folder } from './desk-data'
import { HaltButton } from './emergency'
import { plain } from './errors'
import type { Choice } from './finder'
import { savePrefs, scales, standard, texts, themes, usePrefs, type Theme } from './prefs'
import { show, shortcuts } from './shortcuts'
import { UsagePanel } from './usage'
import './settings.css'

export const categories = {
  general: ['Allgemein', 'start wiederherstellen arbeitsbereich version einrichtung beta'],
  look: ['Erscheinungsbild', 'dunkel hell dark light theme schriftgröße skalierung zoom animation'],
  models: [
    'KI-Anbieter und Modelle',
    'verbindung schlüssel api openai anthropic kompatibel claude codex ollama',
  ],
  people: ['Mitarbeiter und Berechtigungen', 'agenten profile rechte positionen skills'],
  projects: ['Projekte und Dateien', 'ordner lesen schreiben git'],
  privacy: ['Datenschutz und Sicherheit', 'sicherung backup löschen verlauf notstopp'],
  cost: ['Kosten und Verbrauch', 'token budget grenzen limit warteschlange usd'],
  alerts: ['Benachrichtigungen', 'hinweis meldung'],
  keys: ['Tastenkombinationen', 'tastatur kürzel shortcut'],
  notes: ['Obsidian und Wissen', 'vault notizen markdown'],
} as const
export type Category = keyof typeof categories
export const ids = Object.keys(categories) as Category[]
export const settingChoices = (open: (c: Category) => void): Choice[] =>
  ids.map((id) => ({
    key: 'setting:' + id,
    label: categories[id][0],
    hint: 'Einstellungen',
    words: categories[id][1],
    run: () => open(id),
  }))

type Go = {
  manage: () => void
  skills: () => void
  projects: () => void
  setup?: () => void
  library: () => void
  compose: () => void
  beta: () => void
  team: () => void
}
function Row({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="setRow">
      <div>
        <b>{title}</b>
        {text && <p>{text}</p>}
      </div>
      <div>{children}</div>
    </div>
  )
}
function Check({
  title,
  text,
  value,
  set,
}: {
  title: string
  text: string
  value: boolean
  set: (v: boolean) => void
}) {
  return (
    <label className="setRow">
      <div>
        <b>{title}</b>
        <p>{text}</p>
      </div>
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />
    </label>
  )
}

function Look() {
  const p = usePrefs()
  const [scale, zoom] = useState(() => Math.round(window.nexus.scale() * 100))
  useEffect(() => {
    // The menu keys of Electron change the same value.
    const read = () => zoom(Math.round(window.nexus.scale() * 100))
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])
  const resize = (value: number) => zoom(Math.round(window.nexus.scale(value / 100) * 100))
  const steps = scales.includes(scale) ? scales : [...scales, scale].sort((a, b) => a - b)
  return (
    <>
      <fieldset className="setThemes">
        <legend>Farben</legend>
        {(Object.keys(themes) as Theme[]).map((t) => (
          <label key={t}>
            <input
              type="radio"
              name="theme"
              checked={p.theme === t}
              onChange={() => savePrefs({ theme: t })}
            />
            <span className={'swatch ' + t} aria-hidden="true" />
            {themes[t]}
          </label>
        ))}
      </fieldset>
      <Row title="Schriftgröße" text="Ändert nur Texte. Das Terminal behält seine Größe.">
        <select
          aria-label="Schriftgröße"
          value={p.text}
          onChange={(e) => savePrefs({ text: Number(e.target.value) })}
        >
          {texts.map((t) => (
            <option key={t} value={t}>
              {t} %
            </option>
          ))}
        </select>
      </Row>
      <Row title="Skalierung" text="Vergrößert die ganze Oberfläche samt Terminal und Symbolen.">
        <select
          aria-label="Skalierung"
          value={scale}
          onChange={(e) => resize(Number(e.target.value))}
        >
          {steps.map((s) => (
            <option key={s} value={s}>
              {s} %
            </option>
          ))}
        </select>
      </Row>
      <Check
        title="Animationen ausschalten"
        text="Ohne Haken gilt die Einstellung deines Betriebssystems."
        value={p.motion === 'less'}
        set={(v) => savePrefs({ motion: v ? 'less' : 'system' })}
      />
      <Row title="Standardwerte" text="Setzt nur das Erscheinungsbild zurück.">
        <button
          onClick={() => {
            const { theme, text, motion } = standard
            savePrefs({ theme, text, motion })
            resize(100)
          }}
        >
          Zurücksetzen
        </button>
      </Row>
    </>
  )
}

function Alerts() {
  const { notify } = usePrefs()
  const [note, tell] = useState('')
  return (
    <>
      <Check
        title="Meldung des Betriebssystems anzeigen"
        text="Erscheint, wenn ein Auftrag fertig ist, fehlschlägt oder auf deine Entscheidung wartet und NEXUS im Hintergrund ist. Titel und Inhalte stehen nicht darin."
        value={notify}
        set={(v) => savePrefs({ notify: v })}
      />
      <Row
        title="Meldung testen"
        text="Bleibt sie aus, prüfe die Benachrichtigungen im Betriebssystem."
      >
        <button
          onClick={() =>
            window.nexus.notify('test').then(
              (shown) =>
                tell(shown ? 'Testmeldung gesendet.' : 'Das System unterstützt keine Meldungen.'),
              (e) => tell(plain(e)),
            )
          }
        >
          Testmeldung senden
        </button>
        <small role="status">{note}</small>
      </Row>
    </>
  )
}

function People({ data, go }: { data: Snapshot; go: Go }) {
  const { agents, positions } = data.team
  const used = (Object.keys(rules) as (keyof typeof rules)[]).filter(
    (r) => !unusedRights.includes(r),
  )
  const active = agents.filter((a) => a.state === 'active')
  return (
    <>
      <Row
        title="Profile und Rechte"
        text="Rechte gehören zur Position. Ohne Position arbeitet ein Profil nicht mit."
      >
        <button onClick={go.manage}>Agenten verwalten</button>
        <button onClick={go.skills}>Skills öffnen</button>
      </Row>
      {active.length ? (
        <ul className="setList">
          {active.map((a) => {
            const role = positions.find((p) => p.id === a.position)
            const names = (value: 'allow' | 'ask') =>
              used.filter((r) => role?.policy[r] === value).map((r) => rules[r])
            const lines = [
              ['Erlaubt', names('allow')],
              ['Mit Rückfrage', names('ask')],
            ] as const
            return (
              <li key={a.id}>
                <b>{a.name}</b>{' '}
                <small>
                  {role?.name ?? 'Ohne Position'} · {labels[a.provider]} ·{' '}
                  {a.model || 'Standardmodell'}
                </small>
                {lines.map(
                  ([title, list]) =>
                    !!list.length && (
                      <p key={title}>
                        {title}: {list.join(', ')}
                      </p>
                    ),
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="setEmpty">
          Noch keine aktiven Mitarbeiter. Die Einrichtung legt ein Team aus einer Vorlage an.{' '}
          {go.setup && <button onClick={go.setup}>Einrichtung öffnen</button>}
        </p>
      )}
    </>
  )
}

function Folders({ open, editing }: { open: () => void; editing: boolean }) {
  const [list, set] = useState<Project[]>()
  const [error, warn] = useState('')
  useEffect(() => {
    if (!editing) window.nexus.projects().then(set, (e) => warn(plain(e)))
  }, [editing])
  return (
    <>
      <Row
        title="Freigegebene Ordner"
        text="NEXUS liest nur Ordner aus dieser Liste. Schreiben erlaubst du je Projekt und nur bis zum Beenden."
      >
        <button onClick={open}>Projekte verwalten</button>
      </Row>
      {error && <p role="alert">{error}</p>}
      {list?.length ? (
        <ul className="setList">
          {list.map((p) => (
            <li key={p.id}>
              <b>{folder(p.root)}</b>{' '}
              <small>{p.writable ? 'Bearbeiten erlaubt' : 'Schreibgeschützt'}</small>
              <p>{p.root}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="setEmpty">
          {list ? 'Noch kein Projekt geöffnet.' : error ? '' : 'Projekte werden geladen …'}
        </p>
      )}
    </>
  )
}

/** The panels of usage and queue start folded, because they come from the overview page. */
function Costs({ data }: { data: Snapshot }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current!.querySelectorAll('details.dashPanel').forEach((d) => d.setAttribute('open', ''))
  }, [])
  return (
    <div ref={ref}>
      <UsagePanel data={data} tick={0} />
    </div>
  )
}

const scopes = { all: 'Überall', desk: 'Arbeitsoberfläche', main: 'Immer, auch in Dialogen' }
export function KeyList() {
  return (
    <>
      {(['all', 'desk', 'main'] as const).map((scope) => (
        <table key={scope} className="setKeys">
          <caption>{scopes[scope]}</caption>
          <tbody>
            {shortcuts
              .filter((s) => s.scope === scope)
              .map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.label}</th>
                  <td>
                    <kbd>{show(s.id)}</kbd>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      ))}
      <p>Im Terminal gehören alle Tasten der Shell. Nur F6 und der Notstopp wirken auch dort.</p>
    </>
  )
}

export function Settings({
  at,
  open,
  data,
  workspace,
  editing,
  checking,
  refresh,
  fail,
  go,
}: {
  at: Category
  open: (c: Category) => void
  data: Snapshot
  workspace: string
  editing: boolean
  checking: boolean
  refresh: () => void
  fail: (e: unknown) => void
  go: Go
}) {
  const { resume } = usePrefs()
  const busy = !!data.active
  const tabs = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Opened or changed by shortcut, sidebar, search or arrow keys the focus can stay outside.
    const nav = tabs.current
    if (!nav || nav.contains(document.activeElement)) return
    nav.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus()
  }, [at])
  const body: Record<Category, () => ReactNode> = {
    general: () => (
      <>
        <Check
          title="Dort weitermachen, wo du aufgehört hast"
          text="NEXUS öffnet nach dem Start die letzte Ansicht und stellt einen begonnenen Auftrag wieder her. Der Text bleibt auf diesem Gerät."
          value={resume}
          set={(v) => {
            savePrefs({ resume: v })
            if (!v) localStorage.removeItem('place')
          }}
        />
        <Row
          title={'Arbeitsbereich · ' + (workspace || 'ohne Namen')}
          text="Name, Vorlage und Grundeinstellungen legt die Einrichtung fest."
        >
          <button disabled={!go.setup} onClick={go.setup}>
            Einrichtung öffnen
          </button>
        </Row>
        <Row title="Teambereich" text="Gemeinsamer Austausch über einen eigenen Server.">
          <button onClick={go.team}>Teambereich öffnen</button>
        </Row>
        <Row title={'NEXUS ' + data.build.version} text="Testprotokoll und Rückmeldung zur Beta.">
          <button onClick={go.beta}>Beta-Test öffnen</button>
        </Row>
      </>
    ),
    look: () => <Look />,
    models: () => (
      <>
        <Row
          title="Verbindungen"
          text={
            busy
              ? 'Die Prüfung ist nach dem laufenden Auftrag möglich.'
              : 'Prüft Installation und Anmeldung. Kein Modellaufruf.'
          }
        >
          <button disabled={checking || busy} onClick={refresh}>
            {checking ? 'Wird geprüft …' : 'Verbindungen prüfen'}
          </button>
        </Row>
        <Connections providers={data.providers} active={busy} />
      </>
    ),
    people: () => <People data={data} go={go} />,
    projects: () => <Folders open={go.projects} editing={editing} />,
    privacy: () => (
      <>
        <Row title="Notstopp" text={'Beendet sofort alle Aufträge, auch mit ' + show('halt') + '.'}>
          <HaltButton fail={fail} />
        </Row>
        <Row
          title="Wohin Inhalte gehen"
          text="Verläufe, Wissen und Einstellungen liegen in deinem Profil auf diesem Gerät. Online-Modelle erhalten den Auftrag und den von dir gewählten Kontext. Ollama und LM Studio rechnen lokal."
        />
        <Backup active={busy} />
      </>
    ),
    cost: () => <Costs data={data} />,
    alerts: () => <Alerts />,
    keys: () => <KeyList />,
    notes: () => (
      <>
        <Row title="Wissen" text="Einträge anlegen, importieren und für Mitarbeiter freigeben.">
          <button onClick={go.library}>Wissen öffnen</button>
        </Row>
        <Row
          title="Obsidian"
          text="Du wählst je Auftrag eine einzelne Notiz. Sie geht nur an ein lokales Modell. NEXUS durchsucht deinen Vault nicht und speichert die Notiz nicht."
        >
          <button onClick={go.compose}>Neuer Auftrag</button>
        </Row>
      </>
    ),
  }
  return (
    <div className="settings">
      <div
        ref={tabs}
        className="setNav"
        role="tablist"
        aria-label="Einstellungen"
        aria-orientation="vertical"
        onKeyDown={(e) => {
          const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
          const next =
            e.key === 'Home'
              ? ids[0]
              : e.key === 'End'
                ? ids[ids.length - 1]
                : by
                  ? ids[(ids.indexOf(at) + by + ids.length) % ids.length]
                  : undefined
          if (!next) return
          e.preventDefault()
          open(next)
          tabs.current!.querySelector<HTMLElement>('#set-' + next)!.focus()
        }}
      >
        {ids.map((id) => (
          <button
            key={id}
            id={'set-' + id}
            role="tab"
            aria-selected={id === at}
            aria-controls="setBody"
            tabIndex={id === at ? 0 : -1}
            onClick={() => open(id)}
          >
            {categories[id][0]}
          </button>
        ))}
      </div>
      <div
        key={at}
        id="setBody"
        className="setBody"
        role="tabpanel"
        aria-labelledby={'set-' + at}
        tabIndex={0}
      >
        <h2>{categories[at][0]}</h2>
        {body[at]()}
      </div>
    </div>
  )
}
