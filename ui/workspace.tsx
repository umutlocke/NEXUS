import { capabilities } from '../shared/capabilities'
import { useEffect, useRef, useState } from 'react'
import {
  FolderOpen,
  Folder,
  FileCode2,
  GitBranch,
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
import { sensitivePath, validBranchName } from '../shared/project'
import type {
  Project,
  Entry,
  Source,
  GitChange,
  GitDiff,
  GitDiffSide,
  GitBranches,
  GitCommitPreview,
  GitIndexDiff,
  GitStatus,
  GitSyncInfo,
  ProjectRight,
} from '../shared/project'
import './workspace.css'
const api = window.nexus
const sideName = (side: GitDiffSide) =>
  side === 'index' ? 'Index' : side === 'worktree' ? 'Arbeitsbaum' : 'Neue Datei'
const sensitiveNames = (change: GitChange) =>
  (change.kind === 'renamed' && change.original
    ? [change.original, change.path]
    : [change.path]
  ).filter(sensitivePath)
const allows = (change: GitChange, side: GitDiffSide) =>
  side === 'new'
    ? change.kind === 'untracked'
    : side === 'index'
      ? (change.kind === 'changed' || change.kind === 'renamed') && change.index !== '.'
      : change.kind !== 'untracked' && change.worktree !== '.'
const lineClass = (line: string) =>
  line.startsWith('@@')
    ? 'hunk'
    : /^(?:diff |index |--- |\+\+\+ |new file|deleted file|old mode|new mode|similarity |rename |copy )/.test(
          line,
        )
      ? 'meta'
      : line.startsWith('+')
        ? 'add'
        : line.startsWith('-')
          ? 'del'
          : ''
const changeTitle = (change: GitChange) =>
  change.original ? `${change.original} → ${change.path}` : change.path
const syncText = (status: GitStatus | undefined, info: GitSyncInfo) => {
  if (info.detached || !info.branch) return 'losgelöster Stand'
  if (!info.remote) return 'kein Remote eingerichtet'
  if (!info.url) return 'Remote-Adresse ungültig oder enthält Zugangsdaten'
  if (!info.hasUpstream) return 'kein Upstream – Fast-forward nicht verfügbar'
  if (!status) return 'Abweichung wird geladen …'
  if (status.ahead > 0 && status.behind > 0)
    return 'divergiert – keine automatische Zusammenführung'
  if (status.behind > 0)
    return status.changes.length
      ? 'Fast-forward durch ungesicherte Änderungen blockiert'
      : 'Fast-forward möglich'
  if (status.ahead > 0) return 'lokal voraus'
  return 'auf dem neuesten Stand'
}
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
  const [tab, setTab] = useState<'files' | 'git' | 'rights'>('files')
  const [overrides, setOverrides] = useState<ProjectRight[]>([])
  const [cloneOpen, setCloneOpen] = useState(false)
  const [cloneSource, setCloneSource] = useState('')
  const [cloneTarget, setCloneTarget] = useState('')
  const [cloning, setCloning] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [indexInfo, setIndexInfo] = useState<GitIndexDiff>()
  const [ownStaged, setOwnStaged] = useState<string[]>([])
  const [commitMessage, setCommitMessage] = useState('')
  const [commitOpen, setCommitOpen] = useState(false)
  const [commitPreview, setCommitPreview] = useState<GitCommitPreview>()
  const [ackForeign, setAckForeign] = useState(false)
  const [ackSensitive, setAckSensitive] = useState(false)
  const [lastCommit, setLastCommit] = useState<{ commit: string; paths: string[] }>()
  const [branches, setBranches] = useState<GitBranches>()
  const [branchInput, setBranchInput] = useState('')
  const [status, setStatus] = useState<GitStatus>()
  const [sync, setSync] = useState<GitSyncInfo>()
  const [syncNotice, setSyncNotice] = useState('')
  const [diff, setDiff] = useState<{ change: GitChange; side: GitDiffSide; data: GitDiff }>()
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
  }
  async function browse(where: string, key = id) {
    const files = key ? await api.entries({ id: key, path: where }) : []
    show(files)
    locate(where)
    rename('')
  }
  async function refreshGit(key: string, keep?: typeof diff) {
    try {
      const [next, nextBranches, nextSync] = await Promise.all([
        api.gitStatus(key),
        api.gitBranches(key),
        api.gitSync(key),
      ])
      setStatus(next)
      setBranches(nextBranches)
      setSync(nextSync)
      if (!keep) return setDiff(undefined)
      const change = next.changes.find((c) => c.path === keep.change.path)
      if (!change || !allows(change, keep.side)) return setDiff(undefined)
      const data = await api.gitDiff({ id: key, path: change.path, side: keep.side })
      setDiff({ change, side: keep.side, data })
    } catch (e) {
      setStatus(undefined)
      setBranches(undefined)
      setSync(undefined)
      setDiff(undefined)
      throw e
    }
  }
  async function openDiff(change: GitChange, side: GitDiffSide) {
    const data = await api.gitDiff({ id, path: change.path, side })
    setDiff({ change, side, data })
  }
  function switchTab(next: 'files' | 'git' | 'rights') {
    if (next === tab) return
    setTab(next)
    if (next === 'git' && id) {
      setChosen([])
      setIndexInfo(undefined)
      setCommitOpen(false)
      setCommitPreview(undefined)
      setAckForeign(false)
      setAckSensitive(false)
      setSyncNotice('')
      void run(() => refreshGit(id, undefined))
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
    setStatus(undefined)
    setDiff(undefined)
    setChosen([])
    setIndexInfo(undefined)
    setOwnStaged([])
    setCommitMessage('')
    setCommitOpen(false)
    setCommitPreview(undefined)
    setAckForeign(false)
    setAckSensitive(false)
    setLastCommit(undefined)
    setBranches(undefined)
    setBranchInput('')
    setSync(undefined)
    setSyncNotice('')
    await browse('', key)
    if (tab === 'git' && key) await refreshGit(key, undefined)
    if (tab === 'rights' && key) setOverrides(await api.projectRights())
  }
  useEffect(() => {
    dialog.current?.showModal()
    void run(async () => change(await api.projects()))
  }, [])
  const child = (part: string) => [folder, part].filter(Boolean).join('/')
  const groups = status
    ? [
        {
          title: 'Konflikte',
          side: 'worktree' as GitDiffSide,
          items: status.changes.filter((c) => c.kind === 'unmerged'),
        },
        {
          title: 'Index',
          side: 'index' as GitDiffSide,
          items: status.changes.filter(
            (c) => (c.kind === 'changed' || c.kind === 'renamed') && c.index !== '.',
          ),
        },
        {
          title: 'Arbeitsbaum',
          side: 'worktree' as GitDiffSide,
          items: status.changes.filter(
            (c) => (c.kind === 'changed' || c.kind === 'renamed') && c.worktree !== '.',
          ),
        },
        {
          title: 'Neu',
          side: 'new' as GitDiffSide,
          items: status.changes.filter((c) => c.kind === 'untracked'),
        },
      ].filter((group) => group.items.length)
    : []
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
  const staged = status
    ? Array.from(
        new Set(
          status.changes
            .filter(
              (change) =>
                (change.kind === 'changed' || change.kind === 'renamed') && change.index !== '.',
            )
            .map((change) => change.path),
        ),
      ).sort()
    : []
  const unmerged = !!status?.changes.some((change) => change.kind === 'unmerged')
  const foreignStaged = staged.filter((item) => !ownStaged.includes(item))
  const sensitiveStaged = Array.from(
    new Set(
      status
        ? status.changes
            .filter(
              (change) =>
                (change.kind === 'changed' || change.kind === 'renamed') && change.index !== '.',
            )
            .flatMap(sensitiveNames)
        : [],
    ),
  ).sort()
  const sensitiveChosen = Array.from(
    new Set(
      status
        ? status.changes.filter((change) => chosen.includes(change.path)).flatMap(sensitiveNames)
        : [],
    ),
  ).sort()
  const syncAhead = sync?.hasUpstream && status ? status.ahead : 0
  const syncBehind = sync?.hasUpstream && status ? status.behind : 0
  const syncWarn =
    !!sync &&
    ((!!sync.remote && !sync.url) ||
      (sync.hasUpstream && !!status && status.ahead > 0 && status.behind > 0) ||
      (sync.hasUpstream &&
        !!status &&
        status.behind > 0 &&
        status.ahead === 0 &&
        status.changes.length > 0))
  const canPull =
    !!sync &&
    !!project?.writable &&
    !busy &&
    !cloning &&
    !dirty &&
    !sync.detached &&
    sync.hasUpstream &&
    !!sync.url &&
    syncAhead === 0 &&
    syncBehind > 0 &&
    !!status &&
    status.changes.length === 0
  const toggleChoice = (item: string) =>
    setChosen((list) =>
      list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item],
    )
  async function stageSelected() {
    if (!chosen.length || busy) return
    const picked = chosen
    const result = await api.gitStage({ id, paths: picked })
    setStatus(result.status)
    setIndexInfo(result.index)
    setOwnStaged(result.own)
    setChosen([])
    setDiff(undefined)
    setCommitOpen(false)
    setCommitPreview(undefined)
    setAckForeign(false)
    setAckSensitive(false)
    setLastCommit(undefined)
  }
  async function prepareCommit() {
    if (busy || !staged.length || !commitMessage.trim() || unmerged) return
    wait(true)
    warn('')
    try {
      const preview = await api.gitCommitPreview(id)
      setCommitPreview(preview)
      setOwnStaged(preview.own)
      setCommitOpen(true)
      setAckForeign(false)
      setAckSensitive(false)
    } catch (e) {
      setCommitPreview(undefined)
      setCommitOpen(false)
      warn((e as Error).message)
      try {
        setStatus(await api.gitStatus(id))
        setDiff(undefined)
      } catch {}
    } finally {
      wait(false)
    }
  }
  async function commitStaged() {
    if (busy || !commitOpen || !commitPreview || unmerged) return
    if (commitPreview.foreign.length && !ackForeign) return
    if (commitPreview.sensitive.length && !ackSensitive) return
    wait(true)
    warn('')
    try {
      const result = await api.gitCommit({
        id,
        message: commitMessage,
        reference: commitPreview.reference,
        foreign: ackForeign,
        sensitive: ackSensitive,
      })
      setStatus(result.status)
      setCommitOpen(false)
      setCommitPreview(undefined)
      setCommitMessage('')
      setChosen([])
      setOwnStaged([])
      setIndexInfo(undefined)
      setAckForeign(false)
      setAckSensitive(false)
      setLastCommit({ commit: result.commit, paths: result.paths })
      setDiff(undefined)
    } catch (e) {
      const message = (e as Error).message
      warn(message)
      if (/Neue Vorschau anfordern/.test(message)) {
        setCommitOpen(false)
        setCommitPreview(undefined)
        setAckForeign(false)
        setAckSensitive(false)
        setOwnStaged([])
        try {
          const [next, nextBranches] = await Promise.all([api.gitStatus(id), api.gitBranches(id)])
          setStatus(next)
          setBranches(nextBranches)
          setDiff(undefined)
        } catch {}
      }
    } finally {
      wait(false)
    }
  }
  async function createBranch(name: string) {
    if (busy) return
    const result = await api.gitCreateBranch({ id, name })
    setStatus(result.status)
    setBranches(result.branches)
    setBranchInput('')
    setDiff(undefined)
  }
  async function switchBranch(name: string) {
    if (busy) return
    if (dirty)
      throw Error('Ungespeicherter Entwurf. Erst speichern oder verwerfen, dann Branch wechseln.')
    const result = await api.gitSwitchBranch({ id, name })
    setStatus(result.status)
    setBranches(result.branches)
    setSync(await api.gitSync(id))
    setSyncNotice('')
    setDiff(undefined)
    setChosen([])
    setIndexInfo(undefined)
    setOwnStaged([])
    setCommitOpen(false)
    setCommitPreview(undefined)
    setAckForeign(false)
    setAckSensitive(false)
    setLastCommit(undefined)
    open('')
    await browse('', id)
  }
  async function fetchRemote() {
    if (busy) return
    setSyncNotice('')
    const result = await api.gitFetch(id)
    setStatus(result.status)
    setSync(result.info)
    setSyncNotice(
      result.info.hasUpstream
        ? `Abgerufen · ↑${result.status.ahead} ↓${result.status.behind} · ${syncText(result.status, result.info)}`
        : 'Abgerufen · Remote-Stand aktualisiert.',
    )
  }
  async function pullFastForward() {
    if (busy) return
    if (dirty)
      throw Error('Ungespeicherter Entwurf. Erst speichern oder verwerfen, dann Fast-forward.')
    setSyncNotice('')
    try {
      const result = await api.gitPull(id)
      setStatus(result.status)
      setSync(result.info)
      setBranches(await api.gitBranches(id))
      setDiff(undefined)
      setChosen([])
      setIndexInfo(undefined)
      setOwnStaged([])
      setCommitOpen(false)
      setCommitPreview(undefined)
      setAckForeign(false)
      setAckSensitive(false)
      setLastCommit(undefined)
      setSyncNotice(
        result.updated
          ? `Fast-forward ausgeführt: ${result.previous.slice(0, 7)} → ${result.commit.slice(0, 7)}`
          : result.status.ahead > 0
            ? 'Lokal voraus – nichts übernommen.'
            : 'Bereits auf dem neuesten Stand.',
      )
      open('')
      await browse('', id)
    } catch (e) {
      try {
        await refreshGit(id, undefined)
      } catch {}
      throw e
    }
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
              ) : tab === 'git' ? (
                <div className="git">
                  <div className="bar">
                    <GitBranch />
                    <b>
                      {!status
                        ? 'Git'
                        : (status.branch ??
                          (status.detached
                            ? 'losgelöst · ' + (status.commit?.slice(0, 7) ?? 'unbekannt')
                            : 'unbekannt'))}
                    </b>
                    {status?.upstream && (
                      <small title={'Upstream ' + status.upstream}>
                        ↑{status.ahead} ↓{status.behind}
                      </small>
                    )}
                    <button
                      title="Git-Status aktualisieren"
                      aria-label="Git-Status aktualisieren"
                      disabled={busy}
                      onClick={() => {
                        setChosen([])
                        setIndexInfo(undefined)
                        setCommitOpen(false)
                        setCommitPreview(undefined)
                        setAckForeign(false)
                        setAckSensitive(false)
                        setSyncNotice('')
                        void run(() => refreshGit(id, diff))
                      }}
                    >
                      <RefreshCw />
                    </button>
                  </div>
                  {!project.writable ? (
                    <small className="warnText">
                      Schreibgeschützt: Vormerken, Commit, Branch anlegen und Branchwechsel sowie
                      Abrufen und Fast-forward sind erst nach „Bearbeiten erlauben“ möglich. Die
                      Freigabe gilt für Editor und Git-Schreiben in dieser Sitzung; Agenten liefern
                      weiterhin nur Vorschläge.
                    </small>
                  ) : (
                    <small>
                      Freigegeben: Editor und Git-Schreiben (Vormerken, Commit, Branches, Abrufen,
                      Fast-forward) für diese Sitzung.
                    </small>
                  )}
                  <section className="sync" aria-label="Remote und Abgleich">
                    <div className="bar">
                      <b>Remote und Abgleich</b>
                      <small>Ziel vor jedem Abruf sichtbar</small>
                    </div>
                    {!sync ? (
                      <small>Remote wird geladen …</small>
                    ) : (
                      <>
                        <small title={sync.url ?? undefined}>
                          {`Remote: ${sync.remote ?? 'kein Remote eingerichtet'}${
                            sync.remote && sync.url ? ' · ' + sync.url : ''
                          }`}
                        </small>
                        {sync.remote && !sync.url && (
                          <small className="warnText">
                            {sync.remoteError ??
                              'Remote-Adresse ungültig oder enthält Zugangsdaten.'}
                          </small>
                        )}
                        <small>
                          {`Branch: ${sync.branch ?? 'losgelöster Stand'}${
                            sync.detached
                              ? ''
                              : ' · Upstream: ' + (sync.upstream ?? 'kein Upstream')
                          }`}
                        </small>
                        <small className={syncWarn ? 'warnText' : ''}>
                          {sync.hasUpstream && status
                            ? `Abweichung: ↑${status.ahead} ↓${status.behind} · ${syncText(status, sync)}`
                            : `Abgleich: ${syncText(status, sync)}`}
                        </small>
                        <div className="stageBar">
                          <button
                            disabled={busy || !project.writable || !sync.remote || !sync.url}
                            onClick={() => void run(fetchRemote)}
                          >
                            Abrufen
                          </button>
                          <button
                            disabled={busy || !project.writable || !canPull}
                            title={
                              !sync.hasUpstream
                                ? 'Kein Upstream eingerichtet.'
                                : syncAhead > 0 && syncBehind > 0
                                  ? 'Branch ist divergiert. Keine automatische Zusammenführung.'
                                  : dirty
                                    ? 'Ungespeicherten Entwurf zuerst speichern oder verwerfen.'
                                    : syncBehind === 0
                                      ? 'Kein Fast-forward nötig.'
                                      : 'Nur sauberer Fast-forward ohne Zusammenführung.'
                            }
                            onClick={() => void run(pullFastForward)}
                          >
                            Fast-forward
                          </button>
                        </div>
                        {syncNotice && <small role="status">{syncNotice}</small>}
                      </>
                    )}
                  </section>
                  <section className="branches" aria-label="Lokale Branches">
                    <div className="bar">
                      <GitBranch />
                      <b>Branches</b>
                      <small>{branches ? `${branches.branches.length} lokal` : ''}</small>
                    </div>
                    {branches?.detached && (
                      <small className="warnText">
                        Losgelöster Stand {status?.commit?.slice(0, 7) ?? ''}. Zum Weiterarbeiten
                        einen Branch wählen.
                      </small>
                    )}
                    {!branches ? (
                      <small>Branches werden geladen …</small>
                    ) : branches.branches.length ? (
                      <div className="branchList">
                        {branches.branches.map((branch) => (
                          <div className="branchRow" key={branch.name}>
                            <span title={branch.name}>{branch.name}</span>
                            {branch.current ? (
                              <em className="activeBranch">aktiv</em>
                            ) : (
                              <button
                                aria-label={'Zu ' + branch.name + ' wechseln'}
                                disabled={busy || !project.writable}
                                onClick={() => void run(() => switchBranch(branch.name))}
                              >
                                Wechseln
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <small>
                        {status?.commit === null
                          ? 'Noch kein Commit · ' +
                            (status.branch ?? 'losgelöster Stand') +
                            '. Zuerst committen, dann Branch anlegen.'
                          : 'Keine lokalen Branches.'}
                      </small>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        const value = branchInput.trim()
                        if (busy || !status?.commit || !validBranchName(value)) return
                        void run(() => createBranch(value))
                      }}
                    >
                      <input
                        aria-label="Neuer Branchname"
                        placeholder="Neuer Branch"
                        maxLength={200}
                        spellCheck={false}
                        disabled={busy || !status?.commit || !project.writable}
                        value={branchInput}
                        onChange={(e) => setBranchInput(e.target.value)}
                      />
                      <button
                        disabled={
                          busy ||
                          !project.writable ||
                          !status?.commit ||
                          !branchInput.trim() ||
                          !validBranchName(branchInput.trim())
                        }
                      >
                        Branch anlegen
                      </button>
                    </form>
                    {branchInput.trim() && !validBranchName(branchInput.trim()) && (
                      <small className="warnText">Ungültiger Branchname.</small>
                    )}
                  </section>
                  <div className="stageBar">
                    <button
                      disabled={busy || !chosen.length || !project.writable}
                      onClick={() => void run(stageSelected)}
                    >
                      Vormerken
                    </button>
                    <small>{chosen.length} ausgewählt</small>
                    {!!sensitiveChosen.length && (
                      <small className="warnText">
                        Sensible Namen: {sensitiveChosen.join(', ')} – vor dem Vormerken prüfen.
                      </small>
                    )}
                  </div>
                  {indexInfo && (
                    <div className="stageInfo" role="status">
                      <small>
                        Index verglichen: vorher {indexInfo.before.length} · nachher{' '}
                        {indexInfo.after.length}
                      </small>
                      {!!indexInfo.added.length && (
                        <small>Neu vorgemerkt: {indexInfo.added.join(', ')}</small>
                      )}
                      {!!indexInfo.removed.length && (
                        <small>Aus Index entfernt: {indexInfo.removed.join(', ')}</small>
                      )}
                      {!!indexInfo.foreign.length && (
                        <small className="warnText">
                          Fremd vorgemerkt: {indexInfo.foreign.join(', ')}
                        </small>
                      )}
                      {!!indexInfo.sensitive.length && (
                        <small className="warnText">
                          Sensible Namen: {indexInfo.sensitive.join(', ')}
                        </small>
                      )}
                    </div>
                  )}
                  {lastCommit && (
                    <small role="status">
                      Commit {lastCommit.commit.slice(0, 7)} · {lastCommit.paths.length}{' '}
                      {lastCommit.paths.length === 1 ? 'Datei' : 'Dateien'}
                    </small>
                  )}
                  <div className="scroll">
                    {!status && <small>Git-Status wird geladen …</small>}
                    {status && !status.changes.length && (
                      <small>
                        {status.commit === null ? 'Noch keine Commits' : 'Keine Änderungen'}
                      </small>
                    )}
                    {status &&
                      groups.map((group) => (
                        <section key={group.title}>
                          <small>
                            {group.title} · {group.items.length}
                          </small>
                          {group.items.map((change) => {
                            const label = changeTitle(change)
                            const selectable =
                              group.side !== 'index' &&
                              change.kind !== 'unmerged' &&
                              change.worktree !== '.'
                            return (
                              <div className="row" key={group.title + ':' + change.path}>
                                {selectable && (
                                  <input
                                    type="checkbox"
                                    aria-label={'Vormerken: ' + change.path}
                                    checked={chosen.includes(change.path)}
                                    disabled={busy}
                                    onChange={() => toggleChoice(change.path)}
                                  />
                                )}
                                <button
                                  title={label}
                                  aria-label={group.title + ': ' + label}
                                  className={
                                    diff?.side === group.side && diff.change.path === change.path
                                      ? 'selected'
                                      : ''
                                  }
                                  disabled={busy}
                                  onClick={() => void run(() => openDiff(change, group.side))}
                                >
                                  <i className="badge" title={group.title}>
                                    {change.kind === 'untracked'
                                      ? '?'
                                      : group.side === 'index'
                                        ? change.index
                                        : group.side === 'worktree' && change.kind === 'unmerged'
                                          ? change.index + change.worktree
                                          : change.worktree}
                                  </i>
                                  <span>{label}</span>
                                  {group.side === 'index' && !ownStaged.includes(change.path) && (
                                    <em className="flag">fremd</em>
                                  )}
                                  {!!sensitiveNames(change).length && (
                                    <em className="flag">sensibel</em>
                                  )}
                                </button>
                              </div>
                            )
                          })}
                        </section>
                      ))}
                  </div>
                  <div className="commit">
                    <label>
                      Commit-Nachricht
                      <textarea
                        aria-label="Commit-Nachricht"
                        rows={2}
                        maxLength={4000}
                        value={commitMessage}
                        disabled={busy}
                        placeholder="Was ändert dieser Commit?"
                        onChange={(e) => {
                          setCommitMessage(e.target.value)
                          setCommitOpen(false)
                          setCommitPreview(undefined)
                        }}
                      />
                    </label>
                    <small>
                      {staged.length} vorgemerkt
                      {foreignStaged.length
                        ? ' · fremd vorgemerkt: ' + foreignStaged.join(', ')
                        : ''}
                      {sensitiveStaged.length
                        ? ' · sensible Namen: ' + sensitiveStaged.join(', ')
                        : ''}
                    </small>
                    {unmerged && (
                      <small className="warnText">Ungelöste Konflikte zuerst lösen.</small>
                    )}
                    {!commitOpen ? (
                      <button
                        disabled={
                          busy ||
                          !project.writable ||
                          unmerged ||
                          !staged.length ||
                          !commitMessage.trim()
                        }
                        onClick={prepareCommit}
                      >
                        Commit prüfen
                      </button>
                    ) : (
                      <div className="confirm" role="group" aria-label="Commit bestätigen">
                        <small>Vorgemerkte Dateien im Commit:</small>
                        <ul>
                          {commitPreview?.paths.map((item) => (
                            <li key={item}>
                              {item}
                              {commitPreview.foreign.includes(item) && ' · fremd vorgemerkt'}
                              {commitPreview.sensitive.includes(item) && ' · sensibler Name'}
                            </li>
                          ))}
                        </ul>
                        {!!commitPreview?.foreign.length && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={ackForeign}
                              disabled={busy}
                              onChange={(e) => setAckForeign(e.target.checked)}
                            />
                            Fremd vorgemerkte Dateien mit committen
                          </label>
                        )}
                        {!!commitPreview?.sensitive.length && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={ackSensitive}
                              disabled={busy}
                              onChange={(e) => setAckSensitive(e.target.checked)}
                            />
                            Sensible Namen mit committen
                          </label>
                        )}
                        {!!commitPreview?.sensitive.some(
                          (item) => !commitPreview.paths.includes(item),
                        ) && (
                          <small className="warnText">
                            Sensibler Name an der Umbenennung beteiligt:{' '}
                            {commitPreview.sensitive
                              .filter((item) => !commitPreview.paths.includes(item))
                              .join(', ')}
                          </small>
                        )}
                        <div className="bar">
                          <button
                            className="primary"
                            disabled={
                              busy ||
                              !project.writable ||
                              !commitPreview ||
                              (!!commitPreview.foreign.length && !ackForeign) ||
                              (!!commitPreview.sensitive.length && !ackSensitive)
                            }
                            onClick={() => void commitStaged()}
                          >
                            Commit ausführen
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => {
                              setCommitOpen(false)
                              setCommitPreview(undefined)
                              setAckForeign(false)
                              setAckSensitive(false)
                              warn('')
                            }}
                          >
                            Abbrechen
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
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
              {diff ? (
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
