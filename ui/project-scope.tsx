import { useEffect, useState, type CSSProperties } from 'react'
import type { Snapshot } from '../shared/api'
import type { ProjectScopeInfo, ScopeName } from '../shared/project-scope'

const api = window.nexus
const box: CSSProperties = {
  maxWidth: 920,
  margin: '0 auto',
  padding: 24,
  display: 'grid',
  gap: 18,
}
const row: CSSProperties = { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }

export function ProjectScopeView({ fail }: { fail: (e: unknown) => void }) {
  const [info, setInfo] = useState<ProjectScopeInfo>()
  const [snap, setSnap] = useState<Snapshot>()
  const [targets, setTargets] = useState<Record<string, string>>({})
  const [agent, setAgent] = useState('')
  const [role, setRole] = useState('')
  const [error, setError] = useState('')

  const onFail = (e: unknown) => {
    const text = e instanceof Error ? e.message : String(e)
    setError(text)
    fail(e)
  }
  const load = async () => {
    const [scope, snapshot] = await Promise.all([api.projectScope(), api.snapshot()])
    setInfo(scope)
    setSnap(snapshot)
  }
  useEffect(() => {
    void load().catch(onFail)
  }, [])
  const run = async (action: () => Promise<void>) => {
    try {
      setError('')
      await action()
    } catch (e) {
      onFail(e)
    }
  }
  if (!info)
    return (
      <div style={box}>
        <h2>Projektbereiche</h2>
        <p>Projektbereich wird geladen …</p>
        {error && <p role="alert">{error}</p>}
      </div>
    )

  const project = info.scope !== 'all' && info.scope !== 'none' ? info.scope : null
  const activeHome = info.scope === 'none' ? null : project
  const projectName = (id: string) => {
    const found = info.projects.find((p) => p.id === id)
    return found ? found.root.split(/[\\/]/).filter(Boolean).pop() || id : id
  }
  const agents = snap?.team.agents || []
  const available = agents.filter((a) => !info.members.some((m) => m.agent === a.id))
  const others = info.projects.filter((p) => p.id !== project)
  const ownNotes = info.shareable.filter((n) =>
    info.scope === 'all'
      ? true
      : activeHome === null
        ? n.project === null
        : n.project === activeHome,
  )
  const setTarget = (note: string, projectId: string) =>
    setTargets((old) => ({ ...old, [note]: projectId }))

  return (
    <div style={box}>
      <h2>Projektbereiche</h2>
      {error && <p role="alert">{error}</p>}
      <section style={{ display: 'grid', gap: 8 }}>
        <label>
          Aktiver Bereich{' '}
          <select
            aria-label="Aktiver Projektbereich"
            value={info.scope}
            onChange={(e) =>
              void run(async () => {
                await api.setProjectScope(e.target.value as ScopeName)
                window.location.reload()
              })
            }
          >
            <option value="all">Gesamtbestand (Altmodus, nicht getrennt)</option>
            <option value="none">Unzugeordnet</option>
            {info.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {projectName(p.id)}
              </option>
            ))}
          </select>
        </label>
        <p>
          Aufgaben, Chats, Aufträge, Ergebnisse, Verbrauch und Wissen werden auf den aktiven Bereich
          gefiltert. Ein Wechsel lädt alle Ansichten neu. Im Gesamtbestand bleibt die bisherige
          Ansicht ohne Trennung erhalten.
        </p>
      </section>

      {project && (
        <>
          <section style={{ display: 'grid', gap: 10 }}>
            <h3>Einstellungen · {projectName(project)}</h3>
            <label>
              Standardanbieter{' '}
              <select
                value={info.settings.defaultProvider}
                onChange={(e) =>
                  void run(async () => {
                    const next = await api.saveProjectSetting({
                      project,
                      key: 'defaultProvider',
                      value: e.target.value as '' | 'codex' | 'claude' | 'ollama' | 'studio',
                    })
                    setInfo({ ...info, settings: next })
                  })
                }
              >
                <option value="">Kein Standard</option>
                <option value="codex">Codex</option>
                <option value="claude">Claude</option>
                <option value="ollama">Ollama</option>
                <option value="studio">Studio</option>
              </select>
            </label>
            <label>
              Standardmodus{' '}
              <select
                value={info.settings.defaultMode}
                onChange={(e) =>
                  void run(async () => {
                    const next = await api.saveProjectSetting({
                      project,
                      key: 'defaultMode',
                      value: e.target.value as 'direct' | 'review',
                    })
                    setInfo({ ...info, settings: next })
                  })
                }
              >
                <option value="review">Review</option>
                <option value="direct">Direkt</option>
              </select>
            </label>
            <label>
              Wissen{' '}
              <select
                value={info.settings.knowledgeMode}
                onChange={(e) =>
                  void run(async () => {
                    const next = await api.saveProjectSetting({
                      project,
                      key: 'knowledgeMode',
                      value: e.target.value as 'explicit' | 'own-only',
                    })
                    setInfo({ ...info, settings: next })
                  })
                }
              >
                <option value="explicit">Nur ausdrücklich freigegebenes Wissen</option>
                <option value="own-only">Nur eigenes Projektwissen</option>
              </select>
            </label>
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <h3>Mitarbeiter · {projectName(project)}</h3>
            <ul>
              {info.members.map((m) => (
                <li key={m.agent} style={row}>
                  {m.name}
                  {m.role ? ' · ' + m.role : ''}{' '}
                  <button
                    onClick={() =>
                      void run(async () => {
                        const members = await api.assignProjectAgent({
                          project,
                          agent: m.agent,
                          role: '',
                          assigned: false,
                        })
                        setInfo({ ...info, members })
                      })
                    }
                  >
                    Entfernen
                  </button>
                </li>
              ))}
              {info.members.length === 0 && <li>Noch keine Profile zugeordnet.</li>}
            </ul>
            <div style={row}>
              <select value={agent} onChange={(e) => setAgent(e.target.value)} aria-label="Profil">
                <option value="">Profil wählen</option>
                {available.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.state === 'active' ? '' : ' (inaktiv)'}
                  </option>
                ))}
              </select>
              <input
                placeholder="Rolle im Projekt"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              />
              <button
                disabled={!agent}
                onClick={() =>
                  void run(async () => {
                    const members = await api.assignProjectAgent({
                      project,
                      agent,
                      role,
                      assigned: true,
                    })
                    setInfo({ ...info, members })
                    setAgent('')
                    setRole('')
                  })
                }
              >
                Zuordnen
              </button>
            </div>
          </section>
        </>
      )}

      <section style={{ display: 'grid', gap: 10 }}>
        <h3>Wissensfreigaben</h3>
        <p>
          Wissen bleibt in seinem Heimatprojekt oder im unzugeordneten Bereich. In einem anderen
          Projekt ist es nur nach ausdrücklicher Freigabe sichtbar und dort schreibgeschützt. Der
          Widerruf entfernt die Freigabe.
        </p>
        {info.scope === 'all' && (
          <p>
            Zum Freigeben oder Widerrufen einen konkreten Projektbereich oder „Unzugeordnet“
            auswählen.
          </p>
        )}
        {info.scope !== 'all' && ownNotes.length > 0 && (
          <div style={{ display: 'grid', gap: 8 }}>
            <h4>{info.scope === 'none' ? 'Unzugeordnetes Wissen' : 'Eigenes Wissen'}</h4>
            {ownNotes.map((n) => (
              <div key={n.id} style={row}>
                <span>{n.title || n.id}</span>
                <select
                  aria-label={'Zielprojekt für ' + (n.title || n.id)}
                  value={targets[n.id] || info.projects.find((p) => p.id !== n.project)?.id || ''}
                  onChange={(e) => setTarget(n.id, e.target.value)}
                >
                  {info.projects
                    .filter((p) => p.id !== n.project)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {projectName(p.id)}
                      </option>
                    ))}
                </select>
                <button
                  disabled={!others.length}
                  onClick={() => {
                    const targetProject =
                      targets[n.id] || info.projects.find((p) => p.id !== n.project)?.id
                    if (!targetProject) return
                    void run(async () => {
                      setInfo(
                        await api.shareKnowledge({
                          note: n.id,
                          project: targetProject,
                          approved: true,
                        }),
                      )
                    })
                  }}
                >
                  Freigeben
                </button>
              </div>
            ))}
          </div>
        )}
        {info.scope !== 'all' && (
          <div style={{ display: 'grid', gap: 8 }}>
            <h4>Bestehende Freigaben</h4>
            {info.shares.length === 0 && <p>Keine Freigaben.</p>}
            {info.shares.map((s) => (
              <div key={s.note + ':' + s.project} style={row}>
                <span>
                  {s.title || s.note} → {projectName(s.project)}
                  {s.home ? ' · Heimat ' + projectName(s.home) : ' · unzugeordnet'}
                </span>
                <button
                  onClick={() =>
                    void run(async () => {
                      setInfo(
                        await api.shareKnowledge({
                          note: s.note,
                          project: s.project,
                          approved: false,
                        }),
                      )
                    })
                  }
                >
                  Widerrufen
                </button>
              </div>
            ))}
          </div>
        )}
        {info.scope === 'all' && (
          <ul>
            {info.shares.map((s) => (
              <li key={s.note + ':' + s.project}>
                {s.title || s.note} → {projectName(s.project)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
