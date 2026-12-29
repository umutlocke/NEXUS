import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, CircleAlert, FolderOpen, Minus, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { rules, type Permission, type Snapshot } from '../shared/api'
import { labels, local } from '../shared/models'
import { profileKey } from '../shared/profiles'
import {
  allowed,
  effective,
  maxFolders,
  newRole,
  offered,
  plain,
  policyOf,
  problems,
  setupRights,
  steps,
  suggestPerson,
  type Applied,
  type Draft,
  type Offered,
  type Onboarding,
  type OnboardingAction,
  type Problem,
  type RoleDraft,
  type Step,
} from '../shared/onboarding'
import { maxEntries, starters, type Structure } from '../shared/templates'
import './onboarding.css'

const api = window.nexus
const titles: Record<Step, string> = {
  welcome: 'Willkommen',
  template: 'Vorlage',
  organization: 'Arbeitsbereich',
  projects: 'Projektordner',
  providers: 'KI-Anbieter',
  team: 'Mitarbeiter und Rollen',
  rights: 'Rechte und Sicherheit',
  summary: 'Zusammenfassung',
}
const optional: readonly Step[] = ['organization', 'projects', 'providers', 'team', 'rights']
const providerInfo: Record<Offered, { use: string; help: string }> = {
  codex: {
    use: 'Online über dein bestehendes ChatGPT-Konto. Aufträge verbrauchen dessen Kontingent.',
    help: 'Installiere Codex und melde dich dort einmal an. Danach hier erneut prüfen.',
  },
  claude: {
    use: 'Online über dein bestehendes Claude-Konto. Aufträge verbrauchen dessen Kontingent.',
    help: 'Installiere Claude Code und melde dich dort einmal an. Danach hier erneut prüfen.',
  },
  ollama: {
    use: 'Modelle auf diesem Rechner, ohne Konto.',
    help: 'Starte Ollama und lade dort ein Modell. Danach hier erneut prüfen.',
  },
  studio: {
    use: 'Modelle auf diesem Rechner, ohne Konto.',
    help: 'Starte in LM Studio den lokalen Server und lade ein Modell. Danach hier erneut prüfen.',
  },
}
const rightInfo: Record<(typeof setupRights)[number], string> = {
  online: 'Aufträge an Codex oder Claude Code senden.',
  review: 'Ergebnisse prüfen und prüfen lassen.',
  context: 'Frühere Nachrichten oder ausgewähltes Wissen mitsenden.',
  contact: 'In Chats andere Mitarbeiter ansprechen.',
  filesRead: 'Eine von dir gewählte Projektdatei lesen.',
  filesEdit: 'Änderungen an einer Datei vorschlagen. Du entscheidest über die Übernahme.',
  delegation: 'Aufgaben selbstständig an andere Mitarbeiter weitergeben.',
}
const answers: Record<Permission, string> = {
  ask: 'Vorher fragen',
  allow: 'Erlauben',
  deny: 'Verbieten',
}
const readable = (e: unknown) => String(e).split('Error: ').pop() || 'Unbekannter Fehler.'
const count = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many)

/** Offers the setup above the normal start page. Nothing is covered or blocked. */
export function SetupBanner({
  state,
  open,
  hide,
}: {
  state: Onboarding
  open: () => void
  hide: () => void
}) {
  const begun = state.status === 'open'
  return (
    <div className="setupBanner" role="region" aria-label="Einrichtung">
      <div>
        <b>{begun ? 'Deine Einrichtung ist noch offen' : 'Willkommen bei NEXUS'}</b>
        <small>
          {begun
            ? 'Schritt ' +
              (steps.indexOf(state.step) + 1) +
              ' von ' +
              steps.length +
              ' · ' +
              titles[state.step]
            : 'Der Assistent hilft dir bei Team, Projekten und KI-Anbietern. Du kannst auch sofort loslegen.'}
        </small>
      </div>
      <button className="primary" onClick={open}>
        {begun ? 'Einrichtung fortsetzen' : 'Einrichtung starten'}
      </button>
      <button onClick={hide}>{begun ? 'Ausblenden' : 'Überspringen'}</button>
    </div>
  )
}

function Field({
  label,
  hint,
  problem,
  children,
}: {
  label: string
  hint?: string
  problem?: Problem
  children: (props: {
    id: string
    'aria-describedby'?: string
    'aria-invalid'?: boolean
  }) => ReactNode
}) {
  const id = useId()
  return (
    <div className="setupField">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        'aria-describedby': problem || hint ? id + 'h' : undefined,
        'aria-invalid': problem ? true : undefined,
      })}
      {(problem || hint) && (
        <small id={id + 'h'} className={problem ? 'failed' : ''}>
          {problem?.text ?? hint}
        </small>
      )}
    </div>
  )
}

export function Setup({
  state,
  data,
  change,
  close,
  start,
  manage,
}: {
  state: Onboarding
  data: Snapshot
  change: (next: Onboarding) => void
  close: () => void
  start: () => void
  manage: () => void
}) {
  const [draft, setDraft] = useState(state.draft)
  const [step, setStep] = useState(state.step)
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState<Structure & { id: string }>()
  const [removing, setRemoving] = useState('')
  const [bulk, setBulk] = useState<Offered>()
  const [result, setResult] = useState<Applied>()
  const heading = useRef<HTMLHeadingElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const latest = useRef({ step, draft, dirty: false })
  const timer = useRef<number>(undefined)
  const { team, providers } = data
  const { folders, templates } = state

  const store = useRef(async () => {})
  store.current = async () => {
    window.clearTimeout(timer.current)
    if (!latest.current.dirty) return
    latest.current.dirty = false
    try {
      const { step, draft } = latest.current
      change(await api.onboarding({ type: 'save', step, draft }))
      setSaved(true)
    } catch (e) {
      latest.current.dirty = true
      warn('Der Zwischenstand ließ sich nicht speichern. ' + readable(e))
    }
  }
  useEffect(() => {
    const flush = () => void store.current()
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])
  const started = useRef(false)
  useEffect(() => {
    body.current?.scrollTo(0, 0)
    // On opening, too, so that keyboard and screen reader begin at the content.
    heading.current?.focus({ preventScroll: started.current === false })
    started.current = true
  }, [step, result])

  function put(next: Draft) {
    latest.current = { ...latest.current, draft: next, dirty: true }
    setDraft(next)
    setSaved(false)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void store.current(), 400)
  }
  /** Changing something in a skipped step brings the step back. */
  const edit = (part: Partial<Draft>) =>
    put({ ...draft, skipped: draft.skipped.filter((s) => s !== step), ...part })
  const editUnit = (key: string, part: Partial<Draft['units'][number]>) =>
    edit({ units: draft.units.map((u) => (u.key === key ? { ...u, ...part } : u)) })
  const editRole = (key: string, part: Partial<RoleDraft>) =>
    edit({ roles: draft.roles.map((r) => (r.key === key ? { ...r, ...part } : r)) })

  function go(next: Step, skipped = draft.skipped) {
    latest.current = { step: next, draft: { ...draft, skipped }, dirty: true }
    setDraft(latest.current.draft)
    setStep(next)
    setChecked(false)
    setPending(undefined)
    setRemoving('')
    warn('')
    void store.current()
  }
  const index = steps.indexOf(step)
  const found = problems(draft, team, templates)
  const here = found.filter((p) => p.step === step)
  const issue = (field: string, key = '') =>
    checked || step === 'summary' ? here.find((p) => p.field === field && p.key === key) : undefined
  function forward() {
    if (here.length) {
      setChecked(true)
      // The message appears first, then the field gets the focus.
      window.setTimeout(() =>
        body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    go(
      steps[index + 1],
      draft.skipped.filter((s) => s !== step),
    )
  }
  async function call(action: OnboardingAction) {
    setBusy(true)
    warn('')
    try {
      const next = await api.onboarding(action)
      change(next)
      return next
    } catch (e) {
      warn(readable(e))
    } finally {
      setBusy(false)
    }
  }
  async function apply() {
    await store.current()
    const next = await call({ type: 'apply', draft })
    if (!next) return
    window.clearTimeout(timer.current)
    latest.current = { step: next.step, draft: next.draft, dirty: false }
    setResult(next.applied)
  }
  async function restart() {
    window.clearTimeout(timer.current)
    latest.current.dirty = false
    const next = await call({ type: 'restart' })
    if (!next) return
    latest.current = { step: next.step, draft: next.draft, dirty: false }
    setDraft(next.draft)
    setStep(next.step)
    setRemoving('')
  }

  function choose(source: Structure & { id: string }, force = false) {
    const before = [...starters, ...templates].find((t) => t.id === draft.template)
    const untouched =
      (!draft.units.length && !draft.roles.length) ||
      (!!before &&
        JSON.stringify(plain(before)) === JSON.stringify(plain(draft)) &&
        draft.roles.every((r) => !r.provider && !Object.keys(r.rights).length))
    if (!force && !untouched) return setPending(source)
    setPending(undefined)
    const { units, roles } = plain(source)
    edit({ template: source.id, units, roles: roles.map(newRole) })
  }
  const known = (name: string) =>
    team.positions.some((p) => profileKey(p.name) === profileKey(name))
  function staff(role: RoleDraft, provider: Offered | null, taken: string[]): RoleDraft {
    if (provider === role.provider) return role
    return {
      ...role,
      provider,
      person: role.person || (provider ? suggestPerson(taken) : ''),
      model: provider && local(provider) ? (providers[provider].models?.[0]?.name ?? '') : '',
    }
  }
  const names = () => [...team.agents.map((a) => a.name), ...draft.roles.map((r) => r.person)]
  const plan = effective(draft)
  const skipped = (s: Step) => draft.skipped.includes(s)
  const unitName = (key: string | null) => draft.units.find((u) => u.key === key)?.name || ''
  const checking = Object.values(providers).some((s) => s.label.startsWith('Wird'))

  if (result)
    return (
      <div className="setup">
        <div className="setupBody" ref={body}>
          <h1 ref={heading} tabIndex={-1}>
            Einrichtung abgeschlossen
          </h1>
          <p role="status">
            {[
              result.units && count(result.units, 'Abteilung', 'Abteilungen'),
              result.positions && count(result.positions, 'Rolle', 'Rollen'),
              result.agents && count(result.agents, 'Mitarbeiter', 'Mitarbeiter'),
              result.projects && count(result.projects, 'Projekt', 'Projekte'),
              result.template && 'Vorlage „' + result.template + '“',
            ]
              .filter(Boolean)
              .join(', ') || 'Keine neuen Einträge'}
            {' · '}Es wurde kein Auftrag gestartet.
          </p>
          <p>
            Alles lässt sich unter „Agenten verwalten“ und „Projekte“ ändern. Diese Einrichtung
            findest du jederzeit links unter „Einrichtung“.
          </p>
          <div className="setupRow">
            <button className="primary" onClick={start}>
              Ersten Auftrag schreiben
            </button>
            <button className="setupPlain" onClick={manage}>
              Agenten verwalten
            </button>
          </div>
        </div>
      </div>
    )

  return (
    <div className="setup">
      <div className="setupHead">
        <div>
          <small>
            Schritt {index + 1} von {steps.length}
          </small>
          <progress aria-label="Fortschritt der Einrichtung" max={steps.length} value={index + 1} />
        </div>
        <small role="status">{saved ? 'Zwischenstand gespeichert' : ''}</small>
        <button className="setupPlain" onClick={close}>
          <X /> Später fortsetzen
        </button>
      </div>
      <div className="setupMain">
        <ol className="setupSteps" aria-label="Schritte">
          {steps.map((s, i) => {
            const wrong = found.some((p) => p.step === s)
            const mark = skipped(s)
              ? 'übersprungen'
              : wrong && i < index
                ? 'unvollständig'
                : i < index
                  ? 'besucht'
                  : ''
            return (
              <li key={s}>
                <button
                  className={s === step ? 'selected' : ''}
                  aria-current={s === step ? 'step' : undefined}
                  onClick={() => s !== step && go(s)}
                >
                  <span aria-hidden="true">
                    {mark === 'übersprungen' ? (
                      <Minus />
                    ) : mark === 'unvollständig' ? (
                      <CircleAlert className="stopped" />
                    ) : mark ? (
                      <Check />
                    ) : (
                      i + 1
                    )}
                  </span>
                  {titles[s]}
                  {mark && <em className="setupHidden"> · {mark}</em>}
                </button>
              </li>
            )
          })}
        </ol>
        <div className="setupBody" ref={body}>
          <h1 ref={heading} tabIndex={-1}>
            {step === 'welcome' ? 'Willkommen bei NEXUS' : titles[step]}
          </h1>
          {skipped(step) && (
            <p className="setupNote">
              Übersprungen. Deine Eingaben bleiben erhalten, werden aber nicht übernommen. „Weiter“
              nimmt den Schritt wieder auf.
            </p>
          )}

          {step === 'welcome' && (
            <>
              {state.damaged && (
                <p className="hint">
                  Der letzte Zwischenstand war nicht lesbar. Die Einrichtung beginnt deshalb von
                  vorn. Dein übriges Profil ist nicht betroffen.
                </p>
              )}
              <p>
                In NEXUS arbeiten KI-Modelle als Mitarbeiter mit festen Rollen. Du gibst Aufträge,
                lässt Ergebnisse gegenprüfen und entscheidest, was übernommen wird.
              </p>
              <ul className="setupList">
                <li>
                  <b>Nichts geschieht nebenbei.</b> Angelegt wird erst, was du am Ende in der
                  Zusammenfassung bestätigst. Es startet kein Auftrag.
                </li>
                <li>
                  <b>Alles ist freiwillig.</b> Du kannst Schritte überspringen, jederzeit aufhören
                  und später an derselben Stelle weitermachen.
                </li>
                <li>
                  <b>Es geht auch offline.</b> Internet und KI-Anbieter brauchst du erst für deinen
                  ersten Auftrag.
                </li>
                <li>
                  <b>Vorhandenes bleibt.</b> Bestehende Mitarbeiter, Rechte und Projekte werden
                  nicht verändert.
                </li>
              </ul>
              {(state.status === 'open' || state.status === 'skipped') && (
                <Confirm
                  open={removing === 'draft'}
                  ask="Eingaben verwerfen und neu beginnen"
                  text="Alle Eingaben dieser Einrichtung verwerfen?"
                  yes="Verwerfen"
                  busy={busy}
                  toggle={(on) => setRemoving(on ? 'draft' : '')}
                  act={() => void restart()}
                />
              )}
            </>
          )}

          {step === 'template' && (
            <>
              <p>
                Eine Vorlage füllt Abteilungen und Rollen vor. Du kannst danach alles ändern. Rechte
                und KI-Anbieter legt sie nicht fest.
              </p>
              {pending && (
                <div className="setupNote" role="alert">
                  <p>Deine Abteilungen und Rollen werden durch die neue Vorlage ersetzt.</p>
                  <div className="setupRow">
                    <button className="primary" onClick={() => choose(pending, true)}>
                      Ersetzen
                    </button>
                    <button className="setupPlain" autoFocus onClick={() => setPending(undefined)}>
                      Meine Eingaben behalten
                    </button>
                  </div>
                </div>
              )}
              <fieldset className="setupCards">
                <legend className="setupHidden">Vorlage wählen</legend>
                {[
                  ...starters,
                  {
                    id: 'custom',
                    name: 'Eigene Vorlage',
                    description:
                      'Selbst aufbauen und in der Zusammenfassung zur Wiederverwendung speichern.',
                    units: [],
                    roles: [],
                  },
                ].map((t) => (
                  <label key={t.id} className={draft.template === t.id ? 'chosen' : ''}>
                    <input
                      type="radio"
                      name="template"
                      checked={draft.template === t.id}
                      onChange={() => choose(t)}
                    />
                    <span>
                      <b>{t.name}</b>
                      <small>{t.description}</small>
                      {t.roles.length > 0 && (
                        <small>Rollen: {t.roles.map((r) => r.name).join(', ')}</small>
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
              {templates.length > 0 && (
                <>
                  <h2>Deine gespeicherten Vorlagen</h2>
                  <div className="setupCards">
                    {templates.map((t) => (
                      <div key={t.id} className={draft.template === t.id ? 'chosen' : ''}>
                        <label>
                          <input
                            type="radio"
                            name="template"
                            checked={draft.template === t.id}
                            onChange={() => choose(t)}
                          />
                          <span>
                            <b>{t.name}</b>
                            <small>
                              {count(t.units.length, 'Abteilung', 'Abteilungen')},{' '}
                              {count(t.roles.length, 'Rolle', 'Rollen')}
                            </small>
                          </span>
                        </label>
                        <Confirm
                          open={removing === t.id}
                          ask="Löschen"
                          label={'Vorlage „' + t.name + '“ löschen'}
                          text="Vorlage löschen?"
                          yes="Löschen"
                          busy={busy}
                          toggle={(on) => setRemoving(on ? t.id : '')}
                          act={async () => {
                            await call({ type: 'drop-template', id: t.id })
                            setRemoving('')
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {step === 'organization' && (
            <>
              <p>
                Der Arbeitsbereich ist dein NEXUS auf diesem Rechner. Alle Angaben sind freiwillig.
              </p>
              <div className="setupPair">
                <Field
                  label="Name des Arbeitsbereichs"
                  hint="Erscheint oben im Fenster."
                  problem={issue('workspace')}
                >
                  {(p) => (
                    <input
                      {...p}
                      maxLength={48}
                      placeholder="z. B. Meine Werkstatt"
                      value={draft.workspace}
                      onChange={(e) => edit({ workspace: e.target.value })}
                    />
                  )}
                </Field>
                <Field
                  label="Name der Organisation"
                  hint="Firma, Verein oder Gruppe. Steht über den Abteilungen."
                  problem={issue('organization')}
                >
                  {(p) => (
                    <input
                      {...p}
                      maxLength={48}
                      placeholder="z. B. Muster GmbH"
                      value={draft.organization}
                      onChange={(e) => edit({ organization: e.target.value })}
                    />
                  )}
                </Field>
              </div>
              <h2>Abteilungen</h2>
              {!draft.units.length && <p>Keine Abteilungen. Für kleine Teams reicht das aus.</p>}
              {draft.units.map((u, i) => {
                const below = new Set([u.key])
                for (let size = 0; size !== below.size;) {
                  size = below.size
                  for (const x of draft.units)
                    if (x.parent !== null && below.has(x.parent)) below.add(x.key)
                }
                return (
                  <div
                    key={u.key}
                    className="setupUnit"
                    role="group"
                    aria-label={'Abteilung ' + (i + 1)}
                  >
                    <Field label="Name der Abteilung" problem={issue('name', u.key)}>
                      {(p) => (
                        <input
                          {...p}
                          maxLength={48}
                          value={u.name}
                          onChange={(e) => editUnit(u.key, { name: e.target.value })}
                        />
                      )}
                    </Field>
                    <Field label="Gehört zu" problem={issue('parent', u.key)}>
                      {(p) => (
                        <select
                          {...p}
                          value={u.parent ?? ''}
                          onChange={(e) => editUnit(u.key, { parent: e.target.value || null })}
                        >
                          <option value="">{draft.organization.trim() || 'Oberste Ebene'}</option>
                          {draft.units
                            .filter((x) => !below.has(x.key))
                            .map((x) => (
                              <option key={x.key} value={x.key}>
                                {x.name || 'Ohne Namen'}
                              </option>
                            ))}
                        </select>
                      )}
                    </Field>
                    <button
                      className="setupPlain"
                      aria-label={'Abteilung „' + u.name + '“ entfernen'}
                      title="Entfernen"
                      onClick={() => {
                        edit({
                          units: draft.units
                            .filter((x) => x.key !== u.key)
                            .map((x) => (x.parent === u.key ? { ...x, parent: u.parent } : x)),
                          roles: draft.roles.map((r) =>
                            r.unit === u.key ? { ...r, unit: u.parent } : r,
                          ),
                        })
                        heading.current?.focus({ preventScroll: true })
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )
              })}
              <button
                className="setupPlain"
                disabled={draft.units.length >= maxEntries}
                onClick={() =>
                  edit({
                    units: [...draft.units, { key: crypto.randomUUID(), name: '', parent: null }],
                  })
                }
              >
                <Plus /> Abteilung hinzufügen
              </button>
            </>
          )}

          {step === 'projects' && (
            <>
              <p>
                Ein Projekt ist ein Ordner auf diesem Rechner. NEXUS öffnet ihn nur zum Lesen.
                Schreiben musst du später im Projektfenster ausdrücklich freischalten.
              </p>
              {folders.length ? (
                <ul className="setupFolders">
                  {folders.map((path) => (
                    <li key={path}>
                      <FolderOpen aria-hidden="true" />
                      <span>{path}</span>
                      <button
                        className="setupPlain"
                        disabled={busy}
                        aria-label={'Projektordner „' + path + '“ entfernen'}
                        title="Aus der Auswahl entfernen. Der Ordner selbst bleibt erhalten."
                        onClick={() => void call({ type: 'drop-folder', path })}
                      >
                        <Trash2 />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Noch kein Ordner gewählt.</p>
              )}
              <button
                className="setupPlain"
                disabled={busy || folders.length >= maxFolders}
                onClick={async () => {
                  if (await call({ type: 'pick-folder' })) edit({})
                }}
              >
                <FolderOpen /> Ordner auswählen
              </button>
              <small>
                Laufwerke und Netzwerkpfade sind ausgeschlossen. Wähle einen Unterordner auf diesem
                Rechner.
              </small>
            </>
          )}

          {step === 'providers' && (
            <>
              <p>
                Wähle, womit deine Mitarbeiter arbeiten sollen. NEXUS nutzt nur Programme, die du
                selbst installiert hast. Die Auswahl startet nichts und bestellt nichts.
              </p>
              <div className="setupCards">
                {offered.map((p) => {
                  const s = providers[p]
                  const on = draft.providers.includes(p)
                  return (
                    <label key={p} className={on ? 'chosen' : ''}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          edit({
                            providers: offered.filter((x) =>
                              x === p ? !on : draft.providers.includes(x),
                            ),
                            roles: on
                              ? draft.roles.map((r) =>
                                  r.provider === p ? { ...r, provider: null, model: '' } : r,
                                )
                              : draft.roles,
                          })
                        }
                      />
                      <span>
                        <b>{labels[p]}</b>
                        <small className={s.ready ? 'ok' : 'stopped'}>
                          {s.ready ? 'Bereit' : s.label}
                          {s.ready &&
                            local(p) &&
                            ' · ' + count(s.models?.length ?? 0, 'Modell', 'Modelle')}
                        </small>
                        <small>{providerInfo[p].use}</small>
                        {!s.ready && !checking && !data.emergency.since && (
                          <small>{providerInfo[p].help}</small>
                        )}
                      </span>
                    </label>
                  )
                })}
              </div>
              <div className="setupRow">
                <button
                  className="setupPlain"
                  disabled={checking || !!data.active || !!data.emergency.since}
                  onClick={() => api.refresh().catch((e) => warn(readable(e)))}
                >
                  <RefreshCw className={checking ? 'spin' : ''} />
                  {checking ? 'Wird geprüft …' : 'Erneut prüfen'}
                </button>
                <small>
                  Nicht bereite Anbieter kannst du trotzdem wählen und später einrichten.
                </small>
              </div>
            </>
          )}

          {step === 'team' && (
            <>
              <p>
                Eine Rolle beschreibt eine Aufgabe. Ein Mitarbeiter besetzt sie mit einem
                KI-Anbieter. Rollen dürfen zunächst offen bleiben.
              </p>
              {skipped('providers') || !draft.providers.length ? (
                <p className="setupNote">
                  Es ist kein KI-Anbieter gewählt. Die Rollen werden ohne Mitarbeiter angelegt. Du
                  kannst sie später besetzen.
                </p>
              ) : (
                draft.roles.some((r) => !r.provider) && (
                  <div className="setupRow">
                    <label htmlFor="setupBulk">Alle offenen Rollen besetzen mit</label>
                    <select
                      id="setupBulk"
                      value={bulk && draft.providers.includes(bulk) ? bulk : draft.providers[0]}
                      onChange={(e) => setBulk(e.target.value as Offered)}
                    >
                      {draft.providers.map((p) => (
                        <option key={p} value={p}>
                          {labels[p]}
                        </option>
                      ))}
                    </select>
                    <button
                      className="setupPlain"
                      onClick={() => {
                        const provider =
                          bulk && draft.providers.includes(bulk) ? bulk : draft.providers[0]
                        const taken = names()
                        edit({
                          roles: draft.roles.map((r) => {
                            if (r.provider) return r
                            const next = staff(r, provider, taken)
                            taken.push(next.person)
                            return next
                          }),
                        })
                      }}
                    >
                      Besetzen
                    </button>
                  </div>
                )
              )}
              {!draft.roles.length && <p>Noch keine Rollen.</p>}
              {draft.roles.map((r) => (
                <RoleCard
                  key={r.key}
                  role={r}
                  draft={draft}
                  data={data}
                  known={known(r.name)}
                  issue={(field) => issue(field, r.key)}
                  edit={(part) => editRole(r.key, part)}
                  assign={(p) => editRole(r.key, staff(r, p, names()))}
                  remove={() => {
                    edit({ roles: draft.roles.filter((x) => x.key !== r.key) })
                    heading.current?.focus({ preventScroll: true })
                  }}
                />
              ))}
              <button
                className="setupPlain"
                disabled={draft.roles.length >= maxEntries}
                onClick={() =>
                  edit({
                    roles: [
                      ...draft.roles,
                      newRole({ key: crypto.randomUUID(), name: '', unit: null, brief: '' }),
                    ],
                  })
                }
              >
                <Plus /> Rolle hinzufügen
              </button>
            </>
          )}

          {step === 'rights' && (
            <>
              <p>
                Ohne Änderung fragt NEXUS vor jeder Aktion nach. Dateizugriff und selbstständiges
                Weitergeben sind verboten.
              </p>
              {!draft.roles.length || skipped('team') ? (
                <p className="setupNote">Es gibt noch keine Rollen, für die Rechte gelten.</p>
              ) : (
                <>
                  <div className="setupRow">
                    <button
                      className="setupPlain"
                      onClick={() =>
                        edit({ roles: draft.roles.map((r) => ({ ...r, rights: {} })) })
                      }
                    >
                      Für alle: Standard
                    </button>
                    <button
                      className="setupPlain"
                      onClick={() =>
                        edit({
                          roles: draft.roles.map((r) => ({
                            ...r,
                            rights: Object.fromEntries(setupRights.map((k) => [k, 'deny'])),
                          })),
                        })
                      }
                    >
                      Für alle: alles verbieten
                    </button>
                  </div>
                  {draft.roles.map((r) => {
                    const policy = policyOf(r)
                    const free = allowed(r)
                    return (
                      <details key={r.key} className="setupRole">
                        <summary>
                          <b>{r.name || 'Rolle ohne Namen'}</b>
                          <small className={free.length ? 'stopped' : ''}>
                            {known(r.name)
                              ? 'Vorhanden, Rechte bleiben unverändert'
                              : free.length
                                ? count(free.length, 'Recht', 'Rechte') + ' ohne Rückfrage'
                                : Object.keys(r.rights).length
                                  ? 'Angepasst'
                                  : 'Standard'}
                          </small>
                        </summary>
                        {known(r.name) ? (
                          <p>Ändern kannst du sie unter „Agenten verwalten“.</p>
                        ) : (
                          setupRights.map((key) => (
                            <Field key={key} label={rules[key]} hint={rightInfo[key]}>
                              {(p) => (
                                <select
                                  {...p}
                                  value={policy[key]}
                                  onChange={(e) =>
                                    editRole(r.key, {
                                      rights: { ...r.rights, [key]: e.target.value as Permission },
                                    })
                                  }
                                >
                                  {(['ask', 'allow', 'deny'] as const).map((v) => (
                                    <option key={v} value={v}>
                                      {answers[v]}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </Field>
                          ))
                        )}
                      </details>
                    )
                  })}
                </>
              )}
              <h2>Immer aktiv</h2>
              <ul className="setupList">
                <li>
                  <b>Notstopp</b> oben rechts oder mit Strg/Cmd+Umschalt+X beendet laufende
                  Aufträge.
                </li>
                <li>
                  <b>Projekte sind schreibgeschützt</b>, bis du sie für eine Sitzung freischaltest.
                </li>
                <li>
                  <b>Kostenpflichtige Modelle, Terminal, Git und Installationen</b> bleiben für alle
                  neuen Rollen verboten.
                </li>
              </ul>
            </>
          )}

          {step === 'summary' && (
            <>
              <p>Prüfe deine Angaben. Erst mit „Einrichtung übernehmen“ wird etwas angelegt.</p>
              {found.length > 0 && (
                <div className="setupNote" role="alert">
                  <b>{count(found.length, 'Angabe fehlt', 'Angaben fehlen')} noch</b>
                  <ul className="setupList">
                    {found.map((p) => (
                      <li key={p.step + p.key + p.field}>
                        {titles[p.step]}
                        {p.step === 'team' &&
                          ' · ' + (draft.roles.find((r) => r.key === p.key)?.name || 'Ohne Namen')}
                        {': '}
                        {p.text}{' '}
                        {p.step !== 'summary' && (
                          <button
                            className="setupPlain"
                            onClick={() => {
                              go(p.step)
                              setChecked(true)
                            }}
                          >
                            Beheben
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <dl className="setupSummary">
                <Line
                  title={titles.organization}
                  skipped={skipped('organization') && 'Es werden keine Abteilungen angelegt.'}
                  go={() => go('organization')}
                >
                  <span>{plan.workspace || 'Arbeitsbereich ohne Namen'}</span>
                  {plan.organization && <span>Organisation: {plan.organization}</span>}
                  <span>
                    {plan.units.length
                      ? 'Abteilungen: ' + plan.units.map((u) => u.name || 'Ohne Namen').join(', ')
                      : 'Keine Abteilungen'}
                  </span>
                  {[
                    ...(plan.organization ? [plan.organization] : []),
                    ...plan.units.map((u) => u.name),
                  ]
                    .filter((n) => team.units.some((u) => profileKey(u.name) === profileKey(n)))
                    .map((n) => (
                      <small key={n}>„{n}“ gibt es schon und bleibt unverändert.</small>
                    ))}
                </Line>
                <Line
                  title={titles.projects}
                  skipped={skipped('projects') && 'Es wird kein Projekt geöffnet.'}
                  go={() => go('projects')}
                >
                  {folders.length ? (
                    folders.map((f) => <span key={f}>{f}</span>)
                  ) : (
                    <span>Keine Ordner</span>
                  )}
                </Line>
                <Line
                  title={titles.providers}
                  skipped={skipped('providers') && 'Es werden keine Mitarbeiter angelegt.'}
                  go={() => go('providers')}
                >
                  {draft.providers.length ? (
                    draft.providers.map((p) => (
                      <span key={p}>
                        {labels[p]}
                        {!providers[p].ready && ' · noch nicht bereit'}
                      </span>
                    ))
                  ) : (
                    <span>Keine Auswahl</span>
                  )}
                </Line>
                <Line
                  title={titles.team}
                  skipped={skipped('team') && 'Es werden keine Rollen angelegt.'}
                  go={() => go('team')}
                >
                  {plan.roles.length ? (
                    plan.roles.map((r) => (
                      <span key={r.key}>
                        {r.name || 'Ohne Namen'}
                        {unitName(r.unit) && ' (' + unitName(r.unit) + ')'}
                        {' · '}
                        {r.provider
                          ? (r.person || 'Ohne Namen') +
                            ' mit ' +
                            labels[r.provider] +
                            (r.model ? ', ' + r.model : '')
                          : 'noch offen'}
                        {known(r.name) && ' · Rolle bereits vorhanden, bleibt unverändert'}
                      </span>
                    ))
                  ) : (
                    <span>Keine Rollen</span>
                  )}
                </Line>
                <Line
                  title={titles.rights}
                  skipped={skipped('rights') && 'Es gelten die Standardrechte.'}
                  go={() => go('rights')}
                >
                  {plan.roles.some((r) => !known(r.name) && allowed(r).length) ? (
                    plan.roles
                      .filter((r) => !known(r.name) && allowed(r).length)
                      .map((r) => (
                        <span key={r.key} className="stopped">
                          {r.name} darf ohne Rückfrage: {allowed(r).join(', ')}
                        </span>
                      ))
                  ) : (
                    <span>Keine Aktion ohne Rückfrage erlaubt</span>
                  )}
                </Line>
              </dl>
              <Field
                label="Als eigene Vorlage speichern (freiwillig)"
                hint="Name eingeben, um Abteilungen und Rollen wiederzuverwenden. Mitarbeiter, Modelle, Rechte und Ordner gehören nicht dazu."
                problem={issue('saveAs')}
              >
                {(p) => (
                  <input
                    {...p}
                    maxLength={48}
                    placeholder="z. B. Mein Team"
                    value={draft.saveAs}
                    onChange={(e) => edit({ saveAs: e.target.value })}
                  />
                )}
              </Field>
            </>
          )}
        </div>
      </div>
      <div className="setupFoot">
        {error && (
          <p className="hint" role="alert">
            <CircleAlert /> {error}
          </p>
        )}
        {index > 0 && (
          <button className="setupPlain" onClick={() => go(steps[index - 1])}>
            Zurück
          </button>
        )}
        <div className="spacer" />
        {step === 'welcome' && (
          <button
            className="setupPlain"
            onClick={async () => {
              if (await call({ type: 'hide' })) close()
            }}
          >
            Einrichtung überspringen
          </button>
        )}
        {optional.includes(step) && (
          <button
            className="setupPlain"
            onClick={() => go(steps[index + 1], [...new Set([...draft.skipped, step])])}
          >
            Schritt überspringen
          </button>
        )}
        {step === 'summary' ? (
          <button
            className="primary"
            disabled={busy || !!found.length || !!data.active}
            title={data.active ? 'Zuerst den laufenden Auftrag beenden.' : undefined}
            onClick={() => void apply()}
          >
            Einrichtung übernehmen
          </button>
        ) : (
          <button className="primary" onClick={forward}>
            {step === 'welcome'
              ? 'Los geht’s'
              : step === 'template' && !draft.template
                ? 'Ohne Vorlage weiter'
                : 'Weiter'}
          </button>
        )}
      </div>
    </div>
  )
}

function Confirm({
  open,
  ask,
  label,
  text,
  yes,
  busy,
  toggle,
  act,
}: {
  open: boolean
  ask: string
  label?: string
  text: string
  yes: string
  busy: boolean
  toggle: (open: boolean) => void
  act: () => void
}) {
  if (!open)
    return (
      <button className="setupPlain" aria-label={label} onClick={() => toggle(true)}>
        {ask}
      </button>
    )
  return (
    <div className="setupRow" role="group" aria-label={text}>
      <span>{text}</span>
      <button className="setupPlain" autoFocus onClick={() => toggle(false)}>
        Abbrechen
      </button>
      <button className="setupPlain failed" disabled={busy} onClick={act}>
        {yes}
      </button>
    </div>
  )
}

function Line({
  title,
  skipped,
  go,
  children,
}: {
  title: string
  skipped: string | false
  go: () => void
  children: ReactNode
}) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>{skipped ? <span>Übersprungen. {skipped}</span> : children}</dd>
      <button className="setupPlain" aria-label={title + ' ändern'} onClick={go}>
        Ändern
      </button>
    </div>
  )
}

function RoleCard({
  role: r,
  draft,
  data,
  known,
  issue,
  edit,
  assign,
  remove,
}: {
  role: RoleDraft
  draft: Draft
  data: Snapshot
  known: boolean
  issue: (field: string) => Problem | undefined
  edit: (part: Partial<RoleDraft>) => void
  assign: (provider: Offered | null) => void
  remove: () => void
}) {
  const wrong = ['name', 'unit', 'brief', 'person', 'model'].some(issue)
  const [open, setOpen] = useState(!r.name)
  // An entry with a problem opens, so that the message is visible.
  useEffect(() => {
    if (wrong) setOpen(true)
  }, [wrong])
  const usable = draft.skipped.includes('providers') ? [] : draft.providers
  const provider = r.provider && usable.includes(r.provider) ? r.provider : null
  const models = provider ? (data.providers[provider].models ?? []).map((m) => m.name) : []
  const unit = draft.units.find((u) => u.key === r.unit)?.name
  return (
    <details
      className="setupRole"
      open={open || wrong}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <b>{r.name || 'Neue Rolle'}</b>
        <small className={wrong ? 'failed' : ''}>
          {wrong
            ? 'Angaben fehlen'
            : [unit, provider ? r.person + ' · ' + labels[provider] : 'noch offen']
                .filter(Boolean)
                .join(' · ')}
        </small>
      </summary>
      <div className="setupPair">
        <Field
          label="Name der Rolle"
          problem={issue('name')}
          hint={
            known
              ? 'Diese Rolle gibt es schon. Abteilung, Beschreibung und Rechte bleiben unverändert.'
              : undefined
          }
        >
          {(p) => (
            <input
              {...p}
              maxLength={48}
              value={r.name}
              onChange={(e) => edit({ name: e.target.value })}
            />
          )}
        </Field>
        <Field label="Abteilung" problem={issue('unit')}>
          {(p) => (
            <select
              {...p}
              value={r.unit ?? ''}
              onChange={(e) => edit({ unit: e.target.value || null })}
            >
              <option value="">Keine Abteilung</option>
              {draft.units.map((u) => (
                <option key={u.key} value={u.key}>
                  {u.name || 'Ohne Namen'}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <Field
        label="Verantwortung"
        hint="Dieser Text wird bei jedem Auftrag an den Mitarbeiter mitgesendet."
        problem={issue('brief')}
      >
        {(p) => (
          <textarea
            {...p}
            maxLength={600}
            value={r.brief}
            onChange={(e) => edit({ brief: e.target.value })}
          />
        )}
      </Field>
      {usable.length > 0 && (
        <div className="setupPair">
          <Field label="KI-Anbieter">
            {(p) => (
              <select
                {...p}
                value={provider ?? ''}
                onChange={(e) => assign((e.target.value || null) as Offered | null)}
              >
                <option value="">Noch nicht besetzen</option>
                {usable.map((x) => (
                  <option key={x} value={x}>
                    {labels[x]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {provider && (
            <>
              <Field label="Name des Mitarbeiters" problem={issue('person')}>
                {(p) => (
                  <input
                    {...p}
                    maxLength={48}
                    value={r.person}
                    onChange={(e) => edit({ person: e.target.value })}
                  />
                )}
              </Field>
              <Field
                label="Modell"
                problem={issue('model')}
                hint={
                  local(provider)
                    ? models.length
                      ? undefined
                      : 'Kein Modell gefunden. Trage die genaue Bezeichnung ein oder wähle später.'
                    : 'Leer lassen für das Standardmodell deines Kontos.'
                }
              >
                {(p) =>
                  local(provider) && models.length ? (
                    <select
                      {...p}
                      value={r.model}
                      onChange={(e) => edit({ model: e.target.value })}
                    >
                      {!models.includes(r.model) && (
                        <option value={r.model}>
                          {r.model ? r.model + ' · nicht gefunden' : 'Bitte wählen'}
                        </option>
                      )}
                      {models.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      {...p}
                      maxLength={100}
                      value={r.model}
                      onChange={(e) => edit({ model: e.target.value })}
                    />
                  )
                }
              </Field>
            </>
          )}
        </div>
      )}
      <button
        className="setupPlain"
        aria-label={'Rolle „' + r.name + '“ entfernen'}
        onClick={remove}
      >
        <Trash2 /> Rolle entfernen
      </button>
    </details>
  )
}
