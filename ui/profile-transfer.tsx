import { labels } from '../shared/models'
import { useRef, useState } from 'react'
import { ArrowDownToLine, FileUp, ShieldCheck } from 'lucide-react'
import { maxProfiles, type Agent, type ProfileData } from '../shared/api'
import {
  profileExport,
  parseProfiles,
  suggestNames,
  validateNames,
  maxProfileBytes,
} from '../shared/profiles'
import './profile-transfer.css'

function describe(p: ProfileData) {
  return labels[p.provider] + ' · ' + (p.model || 'CLI-Standard')
}
function ExportProfiles({ agents }: { agents: Agent[] }) {
  const [ids, pick] = useState<string[]>([])
  const [hints, include] = useState(false)
  const selected = agents.filter((a) => ids.includes(a.id))
  let text = '',
    error = ''
  if (selected.length) {
    try {
      text = profileExport(selected, hints)
    } catch {
      error = 'Auswahl ungültig oder zu groß. Bitte Profile und Modellkennungen prüfen.'
    }
  }
  function save() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    link.download = 'NEXUS-Profile.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  }
  return (
    <div className="transferGrid">
      <div>
        <h3>Profile auswählen</h3>
        <div className="transferList">
          {!agents.length && (
            <p>Noch keine Profile vorhanden. Lege ein Profil an oder lade eine Profildatei.</p>
          )}
          {agents.map((a) => (
            <label key={a.id} className="transferChoice">
              <input
                type="checkbox"
                checked={ids.includes(a.id)}
                disabled={!ids.includes(a.id) && selected.length >= maxProfiles}
                onChange={(e) => {
                  pick(e.target.checked ? [...ids, a.id] : ids.filter((id) => id !== a.id))
                  include(false)
                }}
              />
              <span>
                {a.name}
                <small>
                  {describe(a)}
                  {a.state === 'inactive' ? ' · Inaktiv' : ''}
                </small>
              </span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <h3>Inhalt der JSON-Datei</h3>
        <p>
          Nur Name, Anbieter und Modell. Positionen, Rechte, Wissen und Gespräche bleiben auf diesem
          Rechner.
        </p>
        <label className="transferChoice">
          <input
            type="checkbox"
            disabled={!selected.length}
            checked={hints}
            onChange={(e) => include(e.target.checked)}
          />
          Rollenhinweise mitgeben
        </label>
        {error && <p role="alert">{error}</p>}
        {text && <pre aria-label="Exportvorschau">{text}</pre>}
        <p className="transferPrivacy">
          Klartextdatei. Prüfe vor dem Weitergeben alle Felder auf private Angaben und Zugangsdaten.
        </p>
        <button className="primary" disabled={!text} onClick={save}>
          <ArrowDownToLine />
          Auswahl speichern ({selected.length})
        </button>
      </div>
    </div>
  )
}
type Item = { profile: ProfileData; name: string; selected: boolean; hints: boolean }
function ImportProfiles({
  agents,
  busy,
  lock,
}: {
  agents: Agent[]
  busy: boolean
  lock: (value: boolean) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [items, set] = useState<Item[]>([])
  const [error, warn] = useState('')
  const [notice, info] = useState('')
  const [loading, wait] = useState(false)
  const existing = agents.map((a) => a.name)
  const selected = items.filter((i) => i.selected)
  const errors = validateNames(
    selected.map((i) => i.name),
    existing,
  )
  async function read(file: File) {
    warn('')
    info('')
    set([])
    wait(true)
    try {
      if (file.size > maxProfileBytes) throw Error('Die Datei ist größer als 768 KiB.')
      const profiles = parseProfiles(
        await file.text().catch(() => {
          throw Error('Datei nicht lesbar.')
        }),
      )
      const names = suggestNames(profiles, existing)
      set(profiles.map((profile, i) => ({ profile, name: names[i], selected: true, hints: false })))
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Datei nicht lesbar.')
    } finally {
      wait(false)
    }
  }
  function update(item: Item, patch: Partial<Item>) {
    warn('')
    set(items.map((row) => (row === item ? { ...row, ...patch } : row)))
  }
  async function save() {
    if (busy || !selected.length || errors.some(Boolean)) return
    lock(true)
    warn('')
    try {
      await window.nexus.saveTeam({
        type: 'import-profiles',
        profiles: selected.map(({ profile, name, hints }) => ({
          ...profile,
          name,
          instructions: hints ? profile.instructions : '',
        })),
      })
      set([])
      info(
        (selected.length === 1
          ? 'Ein Profil importiert.'
          : selected.length + ' Profile importiert.') +
          ' Unter „Profile“ die Position zuweisen, Hinweise prüfen und dann einzeln aktivieren.',
      )
    } catch {
      warn('Import abgebrochen. Prüfe die Namen und beende laufende Aufträge vor dem Import.')
    } finally {
      lock(false)
    }
  }
  return (
    <div className="transferImport">
      <div className="bar">
        <input
          type="file"
          ref={input}
          hidden
          accept=".json,application/json"
          aria-label="Profildatei"
          disabled={busy || loading}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void read(file)
          }}
        />
        <button disabled={busy || loading} onClick={() => input.current?.click()}>
          <FileUp />
          {loading ? 'Wird geladen …' : 'Profildatei wählen'}
        </button>
        <small>JSON · bis zu 50 Profile · 768 KiB</small>
      </div>
      <p className="transferPrivacy">
        <ShieldCheck />
        Neue Profile starten inaktiv und ohne Position. Bestehende Profile bleiben erhalten.
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      {items.length > 0 && (
        <>
          <p>
            Bearbeite die vorgeschlagenen Namen. Übernimm Rollenhinweise nur nach Prüfung. Sie
            können spätere Modellantworten beeinflussen.
          </p>
          <div className="transferList">
            {items.map((item, i) => {
              const { profile, selected: active } = item
              const problem = errors[selected.indexOf(item)]
              return (
                <div className="transferItem" key={i}>
                  <label className="transferChoice">
                    <input
                      type="checkbox"
                      checked={active}
                      disabled={busy}
                      onChange={(e) => update(item, { selected: e.target.checked, hints: false })}
                    />
                    <span>
                      {profile.name}
                      <small>{describe(profile)}</small>
                    </span>
                  </label>
                  <label>
                    Lokaler Name
                    <input
                      aria-label={'Lokaler Name ' + (i + 1)}
                      value={item.name}
                      maxLength={48}
                      disabled={!active || busy}
                      onChange={(e) => update(item, { name: e.target.value })}
                    />
                    {problem && <small className="failed">{problem}</small>}
                  </label>
                  {profile.instructions && active && (
                    <div className="transferHints">
                      <pre>{profile.instructions}</pre>
                      <label className="transferChoice">
                        <input
                          type="checkbox"
                          checked={item.hints}
                          disabled={busy}
                          onChange={(e) => update(item, { hints: e.target.checked })}
                        />
                        Rollenhinweise für {profile.name} übernehmen
                      </label>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <button
            className="primary"
            onClick={save}
            disabled={busy || !selected.length || errors.some(Boolean)}
          >
            Inaktiv importieren ({selected.length})
          </button>
        </>
      )}
    </div>
  )
}

export function ProfileTransfer({
  agents,
  busy,
  lock,
}: {
  agents: Agent[]
  busy: boolean
  lock: (value: boolean) => void
}) {
  const [receive, change] = useState(false)
  return (
    <div className="profileTransfer">
      <div className="tabs">
        <button
          className={!receive ? 'selected' : ''}
          aria-pressed={!receive}
          disabled={busy}
          onClick={() => change(false)}
        >
          Exportieren
        </button>
        <button
          className={receive ? 'selected' : ''}
          aria-pressed={receive}
          disabled={busy}
          onClick={() => change(true)}
        >
          Importieren
        </button>
      </div>
      {receive ? (
        <ImportProfiles agents={agents} busy={busy} lock={lock} />
      ) : (
        <ExportProfiles agents={agents.filter((a) => a.state !== 'archived')} />
      )}
    </div>
  )
}
