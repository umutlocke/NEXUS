import { capabilities } from '../shared/capabilities'
import { useEffect, useRef, useState } from 'react'
import {
  FolderOpen,
  Folder,
  FileCode2,
  X,
  ArrowUp,
  RefreshCw,
  Lock,
  LockOpen,
  Undo2,
} from 'lucide-react'
import {
  proposalRights,
  rightKeys,
  rules,
  type Permission,
  type Right,
  type Snapshot,
} from '../shared/api'
import { labels, local } from '../shared/models'
import type { Project, Entry, Source, ProjectRight } from '../shared/project'
import { GitTab, changeTitle, lineClass, sideName, type GitDiffView } from './git-tab'
import { ConflictView } from './conflict'
import { WorktreesTab } from './worktrees'
import { ManifestTab } from './manifest'
import './workspace.css'
const api = window.nexus
const levels: Record<Permission, string> = {
  ask: 'Vorher fragen',
  allow: 'Erlauben',
  deny: 'Verbieten',
}
function Compare({ before, after }: { before: string; after: string }) {
  const a = before.split('\n'),
    b = after.split('\n')
  let start = 0,
    end = 0
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end++
  return (
    <div className="changes">
      {[a, b].map((lines, i) => (
        <div key={i}>
          <strong>
            {i ? 'Vorschlag' : 'Original'} · ab Zeile {start + 1}
          </strong>
          <pre>
            {lines.slice(Math.max(0, start - 3), start).join('\n') + '\n'}
            <mark>{lines.slice(start, lines.length - end).join('\n') || ' '}</mark>
            {'\n' + lines.slice(lines.length - end, lines.length - end + 3).join('\n')}
          </pre>
        </div>
      ))}
    </div>
  )
}
export function Workspace({ close, data }: { close: () => void; data: Snapshot }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [projects, list] = useState<Project[]>([])
  const [id, select] = useState('')
  const project = projects.find((p) => p.id === id)
  const [folder, locate] = useState('')
  const [rows, show] = useState<Entry[]>([])
  const [path, choose] = useState('')
  const [source, read] = useState<Source>()
  const [draft, edit] = useState('')
  const [preview, compare] = useState(false)
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [name, rename] = useState('')
  const [instruction, instruct] = useState('')
  const [agent, pick] = useState('')
  const [proposing, send] = useState(false)
  const [tab, setTab] = useState<'files' | 'git' | 'worktrees' | 'manifest' | 'rights'>('files')
  const [overrides, setOverrides] = useState<ProjectRight[]>([])
  const [cloneOpen, setCloneOpen] = useState(false)
  const [cloneSource, setCloneSource] = useState('')
  const [cloneTarget, setCloneTarget] = useState('')
  const [cloning, setCloning] = useState(false)
  const [diff, setDiff] = useState<GitDiffView>()
  const [conflictPath, setConflictPath] = useState('')
  const [gitNotice, setGitNotice] = useState('')
  const [gitReload, setGitReload] = useState(0)
  const profiles = data.team.agents.filter((a) => a.state === 'active' && a.position)
  const selected = profiles.find((a) => a.id === agent)
  const dirty = !!source && source.text !== draft
  useEffect(() => {
    if (!dirty) return
    const prevent = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', prevent)
    return () => window.removeEventListener('beforeunload', prevent)
  }, [dirty])
  const discard = () => !dirty || window.confirm('Ungespeicherten Entwurf verwerfen?')
  const exit = () => {
    if (!busy && !cloning && discard()) close()
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    warn('')
    try {
      await fn()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function open(file: string, s?: Source) {
    if (file !== path) {
      instruct('')
      pick('')
    }
    choose(file)
    read(s)
    edit(s?.text ?? '')
    compare(false)
    setDiff(undefined)
    setConflictPath('')
  }
  async function browse(where: string, key = id) {
    const files = key ? await api.entries({ id: key, path: where }) : []
    show(files)
    locate(where)
    rename('')
  }
  function switchTab(next: 'files' | 'git' | 'worktrees' | 'manifest' | 'rights') {
    if (next === tab) return
    setTab(next)
    if (next !== 'git') {
      setConflictPath('')
      setGitNotice('')
    }
    if (next === 'rights' && id) void run(async () => setOverrides(await api.projectRights()))
  }
  async function setRight(role: string, action: Right, value: string) {
    const rows = await api.saveProjectRight({
      project: id,
      role,
      action,
      policy: value === 'default' ? null : (value as Permission),
    })
    setOverrides(rows)
  }
  async function change(all: Project[], key = all[0]?.id ?? '') {
    list(all)
    select(key)
    open('')
    show([])
    locate('')
    rename('')
    setDiff(undefined)
    setConflictPath('')
    setGitNotice('')
    await browse('', key)
    if (tab === 'rights' && key) setOverrides(await api.projectRights())
  }
  useEffect(() => {
    dialog.current?.showModal()
    void run(async () => change(await api.projects()))
  }, [])
  const child = (part: string) => [folder, part].filter(Boolean).join('/')
  const save = async (undo = false) => {
    if (!source) return
    const s = await api.writeSource({
      id,
      path,
      version: source.version,
      text: undo ? undefined : draft,
    })
    open(path, s)
  }
  async function startClone() {
    if (cloning || busy || !cloneSource.trim() || !cloneTarget) return
    warn('')
    setCloning(true)
    try {
      const all = await api.cloneRepo({ source: cloneSource, target: cloneTarget })
      setCloneOpen(false)
      setCloneSource('')
      setCloneTarget('')
      await change(all)
    } catch (e) {
      warn((e as Error).message)
    } finally {
      setCloning(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      className="workspace"
      aria-label="Projekte"
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
    >
      <div className="bar">
        <FolderOpen />
        <h2>Projekte</h2>
        <div className="spacer" />
        <button
          className="primary"
          disabled={busy || cloning}
          onClick={() => discard() && void run(async () => change(await api.pickProject()))}
        >
          Ordner öffnen
        </button>
        <button
          disabled={busy || cloning || dirty}
          onClick={() => {
            if (busy || cloning) return
            setCloneOpen(!cloneOpen)
            warn('')
          }}
        >
          Klonen
        </button>
        <button aria-label="Projekte schließen" disabled={busy || cloning} onClick={exit}>
          <X />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {cloneOpen ? (
        <div className="clone">
          <h2>Repository klonen</h2>
          <small>
            Nur HTTPS-, SSH- oder lokale Quellen. Zugangsdaten bleiben beim System; Submodule werden
            nicht automatisch geladen.
          </small>
          <label>
            Repository-Adresse
            <input
              aria-label="Repository-Adresse"
              value={cloneSource}
              disabled={cloning || busy}
              placeholder="https://…, git@… oder lokaler Pfad"
              maxLength={2048}
              spellCheck={false}
              onChange={(e) => setCloneSource(e.target.value)}
            />
          </label>
          <label>
            Zielordner
            <input
              aria-label="Zielordner"
              value={cloneTarget}
              readOnly
              placeholder="Leeren Ordner wählen"
              title={cloneTarget}
            />
          </label>
          <div className="bar">
            <button
              disabled={cloning || busy}
              onClick={() =>
                void run(async () => {
                  const picked = await api.pickCloneTarget()
                  if (picked) setCloneTarget(picked)
                })
              }
            >
              Ziel wählen
            </button>
            {cloning ? (
              <button onClick={() => void api.cancelClone()}>Klonen abbrechen</button>
            ) : (
              <button
                className="primary"
                disabled={busy || !cloneSource.trim() || !cloneTarget}
                onClick={() => void startClone()}
              >
                Klonen starten
              </button>
            )}
            <button
              disabled={cloning}
              onClick={() => {
                setCloneOpen(false)
                setCloneTarget('')
                warn('')
              }}
            >
              Zurück
            </button>
          </div>
          {cloning && (
            <small>
              Klonen läuft … Bei Abbruch bleibt der Zielordner möglicherweise unvollständig.
            </small>
          )}
        </div>
      ) : !project ? (
        <div className="blank">
          <FolderOpen size={42} />
          <h2>Lokales Projekt öffnen</h2>
          <p>Wähle einen vertrauenswürdigen Ordner. Jedes Projekt startet schreibgeschützt.</p>
        </div>
      ) : (
        <>
          <div className="bar">
            <select
              aria-label="Projektordner"
              value={id}
              disabled={busy}
              onChange={(e) => {
                const key = e.target.value
                if (discard()) void run(() => change(projects, key))
              }}
            >
              {projects.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.root}
                </option>
              ))}
            </select>
            <button
              disabled={busy || dirty}
              title={
                project.writable
                  ? 'Editor und Git-Schreiben für diese Sitzung sperren'
                  : 'Editor und Git-Schreiben für diese Sitzung erlauben'
              }
              onClick={() => void run(async () => list(await api.permitProject(id)))}
            >
              {project.writable ? (
                <>
                  <LockOpen />
                  Sperren
                </>
              ) : (
                <>
                  <Lock />
                  Bearbeiten erlauben
                </>
              )}
            </button>
            <button
              disabled={busy}
              title="Nur aus der Liste entfernen"
              onClick={() => discard() && void run(async () => change(await api.forgetProject(id)))}
            >
              Vergessen
            </button>
          </div>
          <div className="workGrid">
            <div className="tree">
              <div className="tabs">
                <button
                  className={tab === 'files' ? 'selected' : ''}
                  onClick={() => switchTab('files')}
                >
                  Dateien
                </button>
                <button
                  className={tab === 'git' ? 'selected' : ''}
                  onClick={() => switchTab('git')}
                >
                  Git
                </button>
                <button
                  className={tab === 'worktrees' ? 'selected' : ''}
                  onClick={() => switchTab('worktrees')}
                >
                  Worktrees
                </button>
                <button
                  className={tab === 'manifest' ? 'selected' : ''}
                  onClick={() => switchTab('manifest')}
                >
                  Manifest
                </button>
                <button
                  className={tab === 'rights' ? 'selected' : ''}
                  onClick={() => switchTab('rights')}
                >
                  Rechte
                </button>
              </div>
              {tab === 'files' ? (
                <>
                  <div className="bar">
                    <button
                      title="Nach oben"
                      disabled={!folder || busy}
                      onClick={() =>
                        void run(() => browse(folder.split('/').slice(0, -1).join('/')))
                      }
                    >
                      <ArrowUp />
                    </button>
                    <b title={folder}>{folder || 'Dateien'}</b>
                    <button
                      title="Liste aktualisieren"
                      disabled={busy}
                      onClick={() => void run(() => browse(folder))}
                    >
                      <RefreshCw />
                    </button>
                  </div>
                  {project.writable && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (!name || busy || !discard()) return
                        void run(async () => {
                          if (/[\\/]/.test(name)) throw Error('Nur Dateinamen eingeben.')
                          const file = child(name)
                          open(file, await api.createSource({ id, path: file }))
                          await browse(folder)
                        })
                      }}
                    >
                      <input
                        aria-label="Neuer Dateiname"
                        placeholder="Neue Datei"
                        value={name}
                        onChange={(e) => rename(e.target.value)}
                      />
                      <button disabled={busy || !name}>Anlegen</button>
                    </form>
                  )}
                  <div className="scroll">
                    {rows.map((item) => {
                      const file = child(item.name)
                      return (
                        <button
                          title={item.name}
                          key={file}
                          className={file === path ? 'selected' : ''}
                          disabled={busy}
                          onClick={() => {
                            if (item.folder) void run(() => browse(file))
                            else if (discard())
                              void run(async () => open(file, await api.source({ id, path: file })))
                          }}
                        >
                          {item.folder ? <Folder /> : <FileCode2 />}
                          <span>{item.name}</span>
                        </button>
                      )
                    })}
                    {!rows.length && <small>Keine sichtbaren Einträge</small>}
                  </div>
                </>
              ) : tab === 'manifest' ? (
                <ManifestTab key={id} id={id} writable={project.writable} />
              ) : tab === 'git' ? (
                <GitTab
                  key={id}
                  id={id}
                  writable={project.writable}
                  dirty={dirty}
                  diff={diff}
                  onDiff={setDiff}
                  conflictPath={conflictPath}
                  onConflict={(next) => {
                    setConflictPath(next)
                    if (next) {
                      setDiff(undefined)
                      setGitNotice('')
                    }
                  }}
                  notice={gitNotice}
                  reload={gitReload}
                  onReset={async () => {
                    setConflictPath('')
                    setGitNotice('')
                    open('')
                    await browse('', id)
                  }}
                />
              ) : tab === 'worktrees' ? (
                <WorktreesTab
                  key={id}
                  id={id}
                  writable={project.writable}
                  agents={data.team.agents
                    .filter((a) => a.state === 'active')
                    .map((a) => ({ id: a.id, name: a.name }))}
                />
              ) : (
                <div className="rights">
                  <div className="bar">
                    <b>Rechte je Rolle</b>
                  </div>
                  <div className="scroll">
                    <small>
                      Abweichende Regeln für dieses Projekt. Ohne Abweichung gilt die Position. Ohne
                      Freigabe bleibt ein Recht verboten. Projektregeln wirken nur bei
                      Dateivorschlägen. Für Chats, Aufgaben und Direktaufträge gilt die Position.
                    </small>
                    {data.team.positions.map((role) => (
                      <section key={role.id}>
                        <small>{role.name}</small>
                        {rightKeys.map((action) => {
                          const override = overrides.find(
                            (r) => r.project === id && r.role === role.id && r.action === action,
                          )
                          return (
                            <label key={action} className="rule">
                              <span>
                                {rules[action]}
                                {!proposalRights.includes(action) && <em> · hier ohne Wirkung</em>}
                              </span>
                              <select
                                aria-label={role.name + ': ' + rules[action]}
                                disabled={busy}
                                value={override ? override.policy : 'default'}
                                onChange={(e) =>
                                  void run(() => setRight(role.id, action, e.target.value))
                                }
                              >
                                <option value="default">
                                  Standard · {levels[role.policy[action]]}
                                </option>
                                <option value="ask">Vorher fragen</option>
                                <option value="allow">Erlauben</option>
                                <option value="deny">Verbieten</option>
                              </select>
                            </label>
                          )
                        })}
                      </section>
                    ))}
                    {!data.team.positions.length && (
                      <small>
                        Keine Positionen. Zuerst unter „Agenten verwalten“ Positionen anlegen.
                      </small>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="editor">
              {conflictPath ? (
                <ConflictView
                  key={conflictPath}
                  id={id}
                  path={conflictPath}
                  writable={project.writable}
                  onClose={() => setConflictPath('')}
                  onResolved={(notice) => {
                    setConflictPath('')
                    setGitNotice(notice)
                    setGitReload((n) => n + 1)
                    open('')
                    void browse('', id)
                  }}
                />
              ) : diff ? (
                <>
                  <div className="bar">
                    <b title={changeTitle(diff.change)}>{changeTitle(diff.change)}</b>
                    <small>{sideName(diff.side)}</small>
                    <button onClick={() => setDiff(undefined)}>Diff schließen</button>
                  </div>
                  {diff.data.binary ? (
                    <div className="blank">
                      <FileCode2 size={40} />
                      <h2>Binärdatei</h2>
                      <p>Für Binärdateien wird kein Textdiff angezeigt.</p>
                    </div>
                  ) : diff.data.text ? (
                    <pre className="patch" aria-label="Diff">
                      {diff.data.text
                        .replace(/\n$/, '')
                        .split('\n')
                        .map((line, index) => (
                          <span key={index} className={lineClass(line)}>
                            {line + '\n'}
                          </span>
                        ))}
                    </pre>
                  ) : (
                    <div className="blank">
                      <FileCode2 size={40} />
                      <h2>Keine Textänderung</h2>
                      <p>Für diese Datei gibt es keinen sichtbaren Textunterschied.</p>
                    </div>
                  )}
                  <small>
                    {sideName(diff.side)} ·{' '}
                    {diff.data.binary
                      ? 'Binärdatei'
                      : diff.data.truncated
                        ? 'gekürzt · Grenze 512 KiB'
                        : 'vollständig'}
                  </small>
                </>
              ) : !source ? (
                <div className="blank">
                  <FileCode2 size={40} />
                  <h2>Datei auswählen</h2>
                  <p>UTF-8 · bis 256 KiB · versteckte Dateien ausgeblendet</p>
                </div>
              ) : (
                <>
                  <div className="bar">
                    <b title={path}>
                      {dirty ? '● ' : ''}
                      {path}
                    </b>
                    <button
                      title="Datei neu laden"
                      disabled={busy}
                      onClick={() =>
                        discard() &&
                        void run(async () => open(path, await api.source({ id, path })))
                      }
                    >
                      <RefreshCw />
                    </button>
                    {source.undo && (
                      <button
                        disabled={busy || dirty || !project.writable}
                        onClick={() => void run(() => save(true))}
                      >
                        <Undo2 />
                        Rückgängig
                      </button>
                    )}
                    {dirty && (
                      <button disabled={busy} onClick={() => open(path, source)}>
                        Verwerfen
                      </button>
                    )}
                    {dirty && (
                      <button disabled={busy} onClick={() => compare(!preview)}>
                        {preview ? 'Weiter bearbeiten' : 'Vergleichen'}
                      </button>
                    )}
                    {preview && (
                      <button
                        className="primary"
                        disabled={busy || !project.writable}
                        onClick={() => void run(() => save())}
                      >
                        Änderungen speichern
                      </button>
                    )}
                  </div>
                  {project.writable && !dirty && (
                    <details className="suggestion" open={proposing || undefined}>
                      <summary>Agentenvorschlag</summary>
                      <small>
                        Der gesamte gespeicherte Text (max. 24.000 Zeichen), Dateiname und Auftrag
                        gehen einmal an das Profil. Vorher sensible Inhalte entfernen.{' '}
                        {selected &&
                          !local(selected.provider) &&
                          'Online · kann Kontingent verbrauchen.'}
                      </small>
                      <div className="bar">
                        <select
                          disabled={busy}
                          aria-label="Dateiprofil"
                          value={agent}
                          onChange={(e) => pick(e.target.value)}
                        >
                          <option value="">Profil wählen</option>
                          {profiles.map((a) => (
                            <option
                              key={a.id}
                              value={a.id}
                              disabled={
                                !capabilities(a.provider, data.providers[a.provider], a.model)
                                  .available
                              }
                            >
                              {a.name} · {labels[a.provider]} · {a.model || 'Standard'} ·{' '}
                              {data.providers[a.provider].label}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Änderungsauftrag"
                          disabled={busy}
                          value={instruction}
                          placeholder="Was soll sich ändern?"
                          maxLength={2000}
                          onChange={(e) => instruct(e.target.value)}
                        />
                        {proposing ? (
                          <button onClick={() => void api.stop()}>Vorschlag stoppen</button>
                        ) : (
                          <button
                            disabled={
                              busy ||
                              !selected ||
                              !capabilities(
                                selected.provider,
                                data.providers[selected.provider],
                                selected.model,
                              ).available ||
                              !instruction.trim() ||
                              !!data.active ||
                              source.text.length > 24000
                            }
                            onClick={() =>
                              void run(async () => {
                                send(true)
                                try {
                                  const result = await api.proposeFile({
                                    id,
                                    path,
                                    agent,
                                    instruction,
                                    version: source.version,
                                  })
                                  edit(result)
                                  compare(true)
                                } finally {
                                  send(false)
                                }
                              })
                            }
                          >
                            Vorschlag anfordern
                          </button>
                        )}
                      </div>
                    </details>
                  )}
                  {preview ? (
                    <Compare before={source.text} after={draft} />
                  ) : (
                    <textarea
                      aria-label="Dateiinhalt"
                      wrap="off"
                      spellCheck={false}
                      readOnly={!project.writable || busy}
                      value={draft}
                      onChange={(e) =>
                        edit(
                          source.text.includes('\r\n')
                            ? e.target.value.replace(/\n/g, '\r\n')
                            : e.target.value,
                        )
                      }
                    />
                  )}
                  <small>
                    {project.writable ? 'Bearbeitbar' : 'Schreibgeschützt'} ·{' '}
                    {draft.split('\n').length} Zeilen · UTF-8 ·{' '}
                    {source.text.includes('\r\n') ? 'CRLF' : 'LF'} {dirty ? '· Ungespeichert' : ''}
                  </small>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </dialog>
  )
}
