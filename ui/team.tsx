import { useEffect, useRef, useState } from 'react'
import { X, Plus, Users } from 'lucide-react'
import type { Team, Agent, Provider, TeamAction } from '../shared/api'
import './team.css'

const empty = { id: '', name: '', position: null, provider: 'codex', instructions: '' } as Agent
export function TeamEditor({ team, close }: { team: Team; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [role, setRole] = useState({ id: '', name: '' })
  const [profile, setProfile] = useState<Agent>(empty)
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  async function save(action: TeamAction) {
    if (busy) return
    lock(true)
    warn('')
    try {
      await window.nexus.saveTeam(action)
      if (action.type === 'position') setRole({ id: '', name: '' })
      else setProfile(empty)
    } catch (e) {
      warn(String(e).split('Error: ').pop() ?? 'Speichern fehlgeschlagen.')
    } finally {
      lock(false)
    }
  }
  return (
    <dialog className="team" ref={ref} onClose={close} aria-label="Agenten verwalten">
      <div className="bar">
        <Users />
        <h2>Agenten und Positionen</h2>
        <div className="spacer" />
        <button title="Schließen" onClick={() => ref.current?.close()}>
          <X />
        </button>
      </div>
      <div className="teamGrid">
        <div>
          <h3>Positionen</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save({ type: 'position', name: role.name, id: role.id || undefined })
            }}
          >
            <label>
              Name der Position
              <input
                required
                maxLength={48}
                placeholder="z. B. Entwicklung"
                value={role.name}
                onChange={(e) => setRole({ ...role, name: e.target.value })}
              />
            </label>
            <div className="bar">
              <button className="primary" disabled={busy || !role.name.trim()}>
                {role.id ? 'Position speichern' : 'Position anlegen'}
              </button>
              {role.id && (
                <button type="button" onClick={() => setRole({ id: '', name: '' })}>
                  Abbrechen
                </button>
              )}
            </div>
          </form>
          {team.positions.map((p) => (
            <button key={p.id} className="teamRow" onClick={() => setRole(p)}>
              {p.name}
              <small>{team.agents.filter((a) => a.position === p.id).length} besetzt</small>
            </button>
          ))}
        </div>
        <div>
          <div className="bar">
            <h3>Profile</h3>
            <div className="spacer" />
            <button onClick={() => setProfile(empty)}>
              <Plus />
              Neues Profil
            </button>
          </div>
          <div className="agentList">
            {team.agents.map((a) => (
              <button
                className={'teamRow ' + (profile.id === a.id ? 'selected' : '')}
                key={a.id}
                onClick={() => setProfile(a)}
              >
                {a.name}
                <small>
                  {team.positions.find((p) => p.id === a.position)?.name ?? 'Ohne Position'} ·{' '}
                  {a.provider}
                </small>
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save({ type: 'agent', ...profile, id: profile.id || undefined })
            }}
          >
            <label>
              Agentenname
              <input
                required
                maxLength={48}
                placeholder="z. B. Atlas"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              />
            </label>
            <div className="teamGrid">
              <label>
                Position
                <select
                  value={profile.position ?? ''}
                  onChange={(e) => setProfile({ ...profile, position: e.target.value || null })}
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
                  value={profile.provider}
                  onChange={(e) => setProfile({ ...profile, provider: e.target.value as Provider })}
                >
                  <option value="codex">Codex</option>
                  <option value="claude">Claude Code</option>
                </select>
              </label>
            </div>
            <label>
              Rollenhinweise
              <textarea
                maxLength={2000}
                value={profile.instructions}
                placeholder="Welche Aufgaben soll der Agent übernehmen?"
                onChange={(e) => setProfile({ ...profile, instructions: e.target.value })}
              />
            </label>
            <small>
              Hinweise werden bei Nutzung an den gewählten Anbieter gesendet. Keine Zugangsdaten
              eintragen.
            </small>
            <button className="primary" disabled={busy || !profile.name.trim()}>
              {profile.id ? 'Profil speichern' : 'Profil anlegen'}
            </button>
          </form>
        </div>
      </div>
      {error && (
        <p role="alert" className="hint">
          {error}
        </p>
      )}
      <p className="teamNote">
        Wähle ein zugeordnetes Profil bei einem neuen Auftrag direkt im Anbieterfeld. Frühere
        Aufträge behalten ihre ursprüngliche Besetzung.
      </p>
    </dialog>
  )
}
