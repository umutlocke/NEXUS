import { capabilities } from '../shared/capabilities'
import { anthropicModels } from '../shared/anthropic'
import { apiModels, apiModel, apiLevels, local, labels } from '../shared/models'
import { useEffect, useRef, useState } from 'react'
import { X, Plus, Users, Copy, Archive, Network, ShieldCheck, ArrowLeftRight } from 'lucide-react'
import { ProfileTransfer } from './profile-transfer'
import {
  initialPolicy,
  validProfileModel,
  rules,
  unusedRights,
  type Agent,
  type Team,
  type Position,
  type Unit,
  type TeamAction,
  type Policy,
  type Provider,
} from '../shared/api'
import './team.css'
import { templates, positionDraft } from '../shared/positions'

const profileTemplates = [
  {
    name: 'Redaktion',
    instructions:
      'Strukturiere Entwürfe für die angegebene Zielgruppe. Bewahre Fakten, markiere offene Fragen und liefere eine kurze Änderungsübersicht.',
  },
  {
    name: 'Codeprüfung',
    instructions:
      'Prüfe den bereitgestellten Code auf Fehler, Datenverlust und fehlende Tests. Nenne betroffene Stellen, Auswirkungen und konkrete Testfälle.',
  },
  {
    name: 'Projektplanung',
    instructions:
      'Zerlege das Ziel in überprüfbare Aufgaben mit Abhängigkeiten, Zuständigkeiten und messbaren Abnahmekriterien.',
  },
]
const empty: Agent = {
  id: '',
  name: '',
  position: null,
  provider: 'codex',
  instructions: '',
  model: '',
  state: 'active',
}
const unassigned: Position = { id: '', name: '', unit: null, policy: initialPolicy }
const root: Unit = { id: '', name: '', parent: null }
const pages = ['Profile', 'Positionen & Rechte', 'Organisation', 'Archiv', 'Austausch'] as const
const icons = [Users, ShieldCheck, Network, Archive, ArrowLeftRight]
const status = { active: 'Aktiv', inactive: 'Inaktiv', archived: 'Archiviert' }

function unitTree(
  units: Unit[],
  parent: string | null = null,
  depth = 0,
): Array<Unit & { depth: number }> {
  return units
    .filter((u) => u.parent === parent)
    .flatMap((u) => [{ ...u, depth }, ...unitTree(units, u.id, depth + 1)])
}

export function TeamEditor({
  blueprint,
  team,
  close,
  providers,
}: {
  blueprint?: { name: string; instructions: string }
  team: Team
  close: () => void
  providers: import('../shared/api').Snapshot['providers']
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [page, go] = useState<number>(blueprint || team.positions.length ? 0 : 1)
  const [agent, edit] = useState({ ...empty, ...blueprint })
  const [position, setPosition] = useState(unassigned)
  const [template, preset] = useState('')
  const [unit, setUnit] = useState(root)
  const [error, warn] = useState('')
  const [notice, info] = useState('')
  const [busy, lock] = useState(false)
  const [copy, setCopy] = useState<string | null>(null)
  const archive = page === 3
  const tree = unitTree(team.units)
  const list = team.agents.filter((a) => (a.state === 'archived') === archive)
  const models = new Set([
    ...(providers[agent.provider].models?.map((m) => m.name) ?? []),
    ...team.agents.filter((a) => a.provider === agent.provider && a.model).map((a) => a.model),
    ...(agent.provider === 'claude' ? ['sonnet', 'opus', 'haiku'] : []),
  ])
  const role = team.positions.find((p) => p.id === agent.position)
  const prior = team.agents.find((a) => a.id === agent.id)
  const [undo, setUndo] = useState<{
    id: string
    provider: Provider
    model: string
    target: string
  }>()
  const target = JSON.stringify([agent.provider, agent.model])
  const switching = prior && (prior.provider !== agent.provider || prior.model !== agent.model)
  const pendingActivation =
    agent.state === 'inactive' &&
    !!prior &&
    (agent.name !== prior.name ||
      agent.instructions !== prior.instructions ||
      agent.position !== prior.position ||
      agent.provider !== prior.provider ||
      agent.model !== prior.model)
  const valid =
    (agent.provider !== 'compatible' ||
      !!providers.compatible.models?.some((m) => m.name === agent.model)) &&
    (agent.provider !== 'anthropic' || anthropicModels.includes(agent.model)) &&
    (agent.provider !== 'openai' || !!apiModel(agent.model)) &&
    validProfileModel(agent.provider, agent.model) &&
    (!local(agent.provider) || !!agent.model)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  function reset() {
    edit(empty)
    setPosition(unassigned)
    preset('')
    setUnit(root)
    setCopy(null)
    warn('')
    info('')
  }
  async function save(action: TeamAction, success: string) {
    if (busy) return
    lock(true)
    warn('')
    info('')
    try {
      await window.nexus.saveTeam(action)
      if (action.type === 'agent' && prior && switching && action.id === prior.id)
        setUndo({ id: prior.id, provider: prior.provider, model: prior.model, target })
      reset()
      info(success)
    } catch (e) {
      warn(String(e).split('Error: ').pop() || 'Speichern fehlgeschlagen.')
    } finally {
      lock(false)
    }
  }
  function changeState(state: Agent['state']) {
    void save(
      { type: 'state', id: agent.id, state },
      state === 'archived'
        ? 'Im Archiv abgelegt.'
        : state === 'active'
          ? 'Profil aktiviert.'
          : 'Profil ist jetzt inaktiv.',
    )
  }
  const options = tree.map((u) => (
    <option key={u.id} value={u.id}>
      {'– '.repeat(u.depth)}
      {u.name}
    </option>
  ))
  return (
    <dialog className="team" ref={ref} onClose={close} aria-label="Agenten verwalten">
      <div className="bar">
        <Users />
        <h2>Agenten verwalten</h2>
        <div className="spacer" />
        <button title="Schließen" onClick={() => ref.current?.close()}>
          <X />
        </button>
      </div>
      <div className="teamTabs">
        {pages.map((title, i) => {
          const Icon = icons[i]
          return (
            <button
              key={title}
              aria-pressed={i === page}
              disabled={busy}
              className={i === page ? 'selected' : ''}
              onClick={() => {
                reset()
                go(i)
              }}
            >
              <Icon />
              {title}
            </button>
          )
        })}
      </div>
      {page === 4 ? <ProfileTransfer agents={team.agents} busy={busy} lock={lock} /> : editor()}
    </dialog>
  )
  function editor() {
    return (
      <div className="teamGrid">
        <div className="directory">
          {!archive && (
            <button className="new" onClick={reset}>
              <Plus />
              {['Neues Profil', 'Neue Position', 'Neue Einheit'][page]}
            </button>
          )}
          {page === 1 ? (
            <>
              {!team.positions.length && (
                <p>Lege zuerst eine Position an. Anschließend kannst du ihr Profile zuordnen.</p>
              )}
              {team.positions.map((p) => (
                <button
                  key={p.id}
                  className={'teamRow ' + (position.id === p.id ? 'selected' : '')}
                  onClick={() => {
                    reset()
                    setPosition(p)
                  }}
                >
                  {p.name}
                  <small>
                    {team.units.find((u) => u.id === p.unit)?.name ?? 'Ohne Einheit'} ·{' '}
                    {team.agents.filter((a) => a.position === p.id && a.state === 'active').length}{' '}
                    aktiv
                  </small>
                </button>
              ))}
            </>
          ) : page === 2 ? (
            <>
              {!tree.length && (
                <p>Erstelle Abteilungen oder Teams und ordne ihnen Positionen zu.</p>
              )}
              {tree.map((u) => (
                <button
                  key={u.id}
                  className={'teamRow ' + (unit.id === u.id ? 'selected' : '')}
                  onClick={() => {
                    reset()
                    setUnit({ id: u.id, name: u.name, parent: u.parent })
                  }}
                >
                  {'– '.repeat(u.depth)}
                  {u.name}
                  <small>
                    {team.positions
                      .filter((p) => p.unit === u.id)
                      .map((p) => p.name)
                      .join(' · ') || 'Ohne Position'}
                  </small>
                </button>
              ))}
            </>
          ) : (
            <>
              {!list.length && (
                <p>{archive ? 'Das Archiv ist leer.' : 'Hier erscheinen deine Profile.'}</p>
              )}
              {list.map((a) => (
                <button
                  key={a.id}
                  className={'teamRow ' + (a.id === agent.id ? 'selected' : '')}
                  onClick={() => {
                    reset()
                    edit(a)
                  }}
                >
                  {a.name}
                  <small>
                    {status[a.state]} ·{' '}
                    {team.positions.find((p) => p.id === a.position)?.name ?? 'Ohne Position'} ·{' '}
                    {a.provider}
                  </small>
                </button>
              ))}
            </>
          )}
        </div>
        <div className="editor">
          {page === 2 ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void save(
                  { type: 'unit', ...unit, id: unit.id || undefined },
                  'Einheit gespeichert.',
                )
              }}
            >
              <h3>{unit.id ? 'Einheit bearbeiten' : 'Organisationseinheit anlegen'}</h3>
              <label>
                Name der Einheit
                <input
                  required
                  maxLength={48}
                  value={unit.name}
                  placeholder="z. B. Produktentwicklung"
                  onChange={(e) => setUnit({ ...unit, name: e.target.value })}
                />
              </label>
              <label>
                Übergeordnete Einheit
                <select
                  value={unit.parent ?? ''}
                  onChange={(e) => setUnit({ ...unit, parent: e.target.value || null })}
                >
                  <option value="">Oberste Ebene</option>
                  {options.filter((o) => o.key !== unit.id)}
                </select>
              </label>
              <small>
                Positionen ordnest du unter „Positionen & Rechte“ zu. Berechtigungen gelten für die
                jeweilige Position.
              </small>
              <button className="primary" disabled={busy || !unit.name.trim()}>
                {unit.id ? 'Einheit speichern' : 'Einheit anlegen'}
              </button>
            </form>
          ) : page === 1 ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void save(
                  { type: 'position', ...position, id: position.id || undefined },
                  'Position gespeichert. Unter „Profile“ kannst du sie besetzen.',
                )
              }}
            >
              <h3>{position.id ? 'Position bearbeiten' : 'Position hinzufügen'}</h3>
              {!position.id && (
                <label>
                  Vorlage für die Position
                  <select
                    value={template}
                    onChange={(e) => {
                      const name = e.target.value
                      preset(name)
                      setPosition({ ...positionDraft(name), unit: position.unit })
                      warn('')
                      info('')
                    }}
                  >
                    <option value="">Eigene Position</option>
                    {[...new Set(templates.map((t) => t[0]))].map((group) => (
                      <optgroup key={group} label={group}>
                        {templates
                          .filter((t) => t[0] === group)
                          .map(([, name]) => (
                            <option key={name}>{name}</option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                  <small>
                    Ein Wechsel ersetzt Name und Beschreibung. Die vier Grundrechte beginnen bei
                    „Vorher fragen“, die übrigen bei „Verbieten“.
                  </small>
                </label>
              )}
              <div className="pair">
                <label>
                  Name der Position
                  <input
                    required
                    maxLength={48}
                    placeholder="z. B. Entwicklung"
                    value={position.name}
                    onChange={(e) => setPosition({ ...position, name: e.target.value })}
                  />
                </label>
                <label>
                  Organisationseinheit
                  <select
                    value={position.unit ?? ''}
                    onChange={(e) => setPosition({ ...position, unit: e.target.value || null })}
                  >
                    <option value="">Ohne Einheit</option>
                    {options}
                  </select>
                </label>
              </div>
              <label>
                Aufgabenbeschreibung
                <textarea
                  value={position.brief ?? ''}
                  maxLength={600}
                  placeholder="Lokale Orientierung für die Besetzung"
                  onChange={(e) => setPosition({ ...position, brief: e.target.value })}
                />
                <small>
                  Bleibt lokal. Anweisungen für das Modell trägst du im Profil unter Rollenhinweise
                  ein.
                </small>
              </label>
              <h3>Rechte für alle zugeordneten Profile</h3>
              {(Object.keys(rules) as (keyof Policy)[]).map((key) => (
                <label key={key} className="rule">
                  <span>
                    {rules[key]}
                    {unusedRights.includes(key) && <em> · noch ohne Funktion</em>}
                  </span>
                  <select
                    value={position.policy[key]}
                    onChange={(e) =>
                      setPosition({
                        ...position,
                        policy: { ...position.policy, [key]: e.target.value },
                      })
                    }
                  >
                    <option value="ask">Vorher fragen</option>
                    <option value="allow">Erlauben</option>
                    <option value="deny">Verbieten</option>
                  </select>
                </label>
              ))}
              <small>
                „Noch ohne Funktion“ heißt: Agenten haben diese Fähigkeit bisher nicht, die
                Einstellung bewirkt nichts. „Aufgaben delegieren“ gilt für die automatische Übergabe
                im Chat und den Modellwechsel bei Aufgaben. Freigaben gelten jeweils für einen
                Auftrag; die übrigen Rechte sind ohne Freigabe verboten. Abweichende Regeln je
                Projekt stehen im Projektfenster unter „Rechte“. Profile erhalten keinen Zugriff auf
                das Benutzerterminal.
              </small>
              <button className="primary" disabled={busy || !position.name.trim()}>
                {position.id ? 'Position speichern' : 'Position anlegen'}
              </button>
            </form>
          ) : archive ? (
            <div>
              <h3>{agent.name || 'Archiv'}</h3>
              <p>
                {agent.id
                  ? 'Wiederhergestellte Profile bleiben inaktiv, bis du sie unter „Profile“ aktivierst.'
                  : 'Wähle ein archiviertes Profil aus, um es wiederherzustellen.'}
              </p>
              {agent.id && (
                <button className="primary" onClick={() => changeState('inactive')} disabled={busy}>
                  Wiederherstellen
                </button>
              )}
            </div>
          ) : copy !== null ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void save(
                  { type: 'duplicate', id: agent.id, name: copy },
                  'Kopie als inaktives Profil angelegt.',
                )
              }}
            >
              <h3>{agent.name} duplizieren</h3>
              <label>
                Name der Kopie
                <input
                  autoFocus
                  required
                  maxLength={48}
                  value={copy}
                  onChange={(e) => setCopy(e.target.value)}
                />
              </label>
              <small>
                Die Kopie übernimmt die gespeicherten Einstellungen und startet inaktiv. Bisherige
                Gespräche bleiben beim Original.
              </small>
              <button className="primary" disabled={busy || !copy.trim()}>
                Kopie anlegen
              </button>
              <button type="button" onClick={() => setCopy(null)}>
                Abbrechen
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const { state, id, ...fields } = agent
                void save({ type: 'agent', ...fields, id: id || undefined }, 'Profil gespeichert.')
              }}
            >
              <div className="bar">
                <h3>{agent.id ? 'Profil bearbeiten' : 'Profil hinzufügen'}</h3>
                <div className="spacer" />
                {agent.id && <small>{status[agent.state]}</small>}
              </div>
              {!agent.id && blueprint && (
                <p>Teamvorlage prüfen. Position, Rechte und Modell werden lokal gewählt.</p>
              )}
              {!agent.id && (
                <label>
                  Profilvorlage
                  <select
                    value=""
                    onChange={(e) => {
                      const preset = profileTemplates.find((t) => t.name === e.target.value)
                      if (
                        preset &&
                        (!(agent.name || agent.instructions) ||
                          window.confirm('Namen und Rollenhinweise ersetzen?'))
                      )
                        edit({ ...agent, ...preset })
                    }}
                  >
                    <option value="">Vorlage auswählen …</option>
                    {profileTemplates.map((t) => (
                      <option key={t.name}>{t.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Agentenname
                <input
                  required
                  maxLength={48}
                  value={agent.name}
                  placeholder="z. B. Atlas"
                  onChange={(e) => edit({ ...agent, name: e.target.value })}
                />
              </label>
              <div className="pair">
                <label>
                  Position
                  <select
                    aria-label="Position"
                    value={agent.position ?? ''}
                    onChange={(e) => edit({ ...agent, position: e.target.value || null })}
                  >
                    <option value="">Ohne Position</option>
                    {team.positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Anbieter
                  <select
                    value={agent.provider}
                    onChange={(e) =>
                      edit({ ...agent, provider: e.target.value as Provider, model: '' })
                    }
                  >
                    <option value="codex">Codex</option>
                    <option value="claude">Claude Code</option>
                    <option value="ollama">Ollama · lokal</option>
                    <option value="studio">LM Studio · lokal</option>
                    <option value="compatible">Kompatible API</option>
                    <option value="anthropic">Anthropic API · separat berechnet</option>
                    <option value="openai">OpenAI API · separat berechnet</option>
                  </select>
                </label>
              </div>
              <label>
                {agent.provider === 'compatible' ? (
                  <>
                    Kompatibles Modell
                    <select
                      aria-label="Kompatibles Modell"
                      value={agent.model}
                      onChange={(e) => edit({ ...agent, model: e.target.value })}
                    >
                      <option value="">Ziel unter Verbindungen freigeben</option>
                      {providers.compatible.models?.map((m) => (
                        <option key={m.name} value={m.name}>
                          {providers.compatible.version} · {providers.compatible.label}
                        </option>
                      ))}
                    </select>
                    <small>Nur Direktaufträge mit Online- und Kostenrecht.</small>
                  </>
                ) : agent.provider === 'anthropic' ? (
                  <>
                    Anthropic-Modell
                    <select
                      aria-label="Anthropic-Modell"
                      value={agent.model}
                      onChange={(e) => edit({ ...agent, model: e.target.value })}
                    >
                      <option value="">Modell auswählen</option>
                      {anthropicModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <small>
                      Nur Direktaufträge mit Online- und Kostenfreigabe. Bis zu 4.096 Ausgabetoken.
                    </small>
                  </>
                ) : agent.provider === 'openai' ? (
                  <>
                    API-Modell und Denkstufe
                    <select
                      aria-label="API-Modell und Denkstufe"
                      value={agent.model}
                      onChange={(e) => edit({ ...agent, model: e.target.value })}
                    >
                      <option value="">Modell auswählen</option>
                      {apiModels.flatMap((m) =>
                        ['', ...apiLevels].map((l) => (
                          <option key={m + l} value={l ? m + ':' + l : m}>
                            {m} · {l || 'Standard'}
                          </option>
                        )),
                      )}
                    </select>
                    <small>
                      Nur Direktaufträge. Die Position braucht Online-Zugriff und die Erlaubnis für
                      kostenpflichtige Modelle.
                    </small>
                  </>
                ) : (
                  <>
                    Modellkennung
                    <input
                      list="models"
                      maxLength={100}
                      value={agent.model}
                      placeholder={
                        local(agent.provider)
                          ? 'Lokale Modellkennung wählen'
                          : 'Leer für CLI-Standard'
                      }
                      onChange={(e) => edit({ ...agent, model: e.target.value })}
                    />
                  </>
                )}
              </label>
              {switching && prior && (
                <div className="roleReview">
                  <h3>Modellwechsel prüfen</h3>
                  <p>
                    {labels[prior.provider]} · {prior.model || 'Standard'} →{' '}
                    {labels[agent.provider]} · {agent.model || 'Standard'}
                  </p>
                  <p>
                    Profil und Aufgabenzuordnung bleiben erhalten.{' '}
                    {prior.position !== agent.position
                      ? 'Auch die Position wird geändert.'
                      : 'Die Position bleibt erhalten.'}{' '}
                    Bisherige Aufträge bleiben beim ursprünglichen Modell.
                  </p>
                  <p>
                    {local(agent.provider)
                      ? 'Lokaler Empfänger.'
                      : 'Online-Empfänger. Rollenhinweise und freigegebene Inhalte können beim nächsten Auftrag übertragen werden.'}{' '}
                    {!capabilities(agent.provider, providers[agent.provider], agent.model).available
                      ? 'Derzeit nicht verfügbar.'
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => edit({ ...agent, provider: prior.provider, model: prior.model })}
                  >
                    Modelländerung verwerfen
                  </button>
                  <label key={target}>
                    <input required type="checkbox" /> Modellwechsel bestätigen
                  </label>
                </div>
              )}
              {!switching && prior && undo?.id === prior.id && undo.target === target && (
                <button
                  type="button"
                  onClick={() => edit({ ...agent, provider: undo.provider, model: undo.model })}
                >
                  Vorheriges Modell wieder einsetzen
                </button>
              )}
              <datalist id="models">
                {[...models].map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <small className={!valid ? 'failed' : ''}>
                {valid
                  ? local(agent.provider)
                    ? 'Lokale Modellkennung aus der erkannten Liste oder mit Hersteller/Modell, zum Beispiel qwen/qwen3-8b.'
                    : 'Kennung oder Alias aus deiner CLI. Die Verfügbarkeit prüft der Anbieter erst beim Aufruf.'
                  : local(agent.provider)
                    ? 'Ungültige lokale Kennung. Erlaubt sind Hersteller/Modell sowie . _ - : / @, höchstens 100 Zeichen.'
                    : 'Ungültige Kennung. Keine Leerzeichen oder Befehlsoptionen verwenden.'}
              </small>
              <label>
                Rollenhinweise
                <textarea
                  maxLength={2000}
                  value={agent.instructions}
                  placeholder="Aufgaben und Arbeitsweise, keine Zugangsdaten"
                  onChange={(e) => edit({ ...agent, instructions: e.target.value })}
                />
              </label>
              {role && (
                <div className="roleReview">
                  <h3>Rechte der Position · {role.name}</h3>
                  {role.brief && <p>{role.brief}</p>}
                  <dl>
                    {(Object.keys(rules) as (keyof Policy)[]).map((key) => (
                      <div key={key}>
                        <dt>
                          {rules[key]}
                          {unusedRights.includes(key) && <em> · noch ohne Funktion</em>}
                        </dt>
                        <dd data-right={role.policy[key]}>
                          {
                            { ask: 'Vorher fragen', deny: 'Verboten', allow: 'Erlaubt' }[
                              role.policy[key]
                            ]
                          }
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              {pendingActivation && (
                <small>
                  Vor der Aktivierung Änderungen speichern und das Profil erneut öffnen.
                </small>
              )}
              <button className="primary" disabled={busy || !agent.name.trim() || !valid}>
                {agent.id ? 'Profil speichern' : 'Profil anlegen'}
              </button>
              {agent.id && (
                <div className="bar controls">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setCopy(agent.name.slice(0, 40) + ' Kopie')}
                  >
                    <Copy />
                    Duplizieren
                  </button>
                  <button
                    type="button"
                    disabled={busy || pendingActivation}
                    onClick={() => changeState(agent.state === 'active' ? 'inactive' : 'active')}
                  >
                    {agent.state === 'active' ? 'Deaktivieren' : 'Aktivieren'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => changeState('archived')}>
                    <Archive />
                    Archivieren
                  </button>
                </div>
              )}
            </form>
          )}
          {error && (
            <p role="alert" className="hint">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="ok">
              {notice}
            </p>
          )}
        </div>
      </div>
    )
  }
}
