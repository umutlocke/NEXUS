import { useEffect, useState } from 'react'
import { GitBranch, RefreshCw } from 'lucide-react'
import { sensitivePath, validBranchName } from '../shared/project'
import type {
  GitBranches,
  GitChange,
  GitCommitPreview,
  GitDiff,
  GitDiffSide,
  GitIndexDiff,
  GitPushPreview,
  GitStatus,
  GitSyncInfo,
} from '../shared/project'
const api = window.nexus
export const sideName = (side: GitDiffSide) =>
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
export const lineClass = (line: string) =>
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
export const changeTitle = (change: GitChange) =>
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

export type GitDiffView = { change: GitChange; side: GitDiffSide; data: GitDiff }

export function GitTab({
  id,
  writable,
  dirty,
  diff,
  onDiff,
  onReset,
  conflictPath,
  onConflict,
  notice,
  reload,
}: {
  id: string
  writable: boolean
  dirty: boolean
  diff?: GitDiffView
  onDiff: (next: GitDiffView | undefined) => void
  onReset: () => Promise<void>
  conflictPath: string
  onConflict: (path: string) => void
  notice: string
  reload: number
}) {
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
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
  const [pushPreview, setPushPreview] = useState<GitPushPreview>()
  const [pushOpen, setPushOpen] = useState(false)
  const [pushNotice, setPushNotice] = useState('')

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
  async function load(keep?: GitDiffView) {
    try {
      const [next, nextBranches, nextSync] = await Promise.all([
        api.gitStatus(id),
        api.gitBranches(id),
        api.gitSync(id),
      ])
      setStatus(next)
      setBranches(nextBranches)
      setSync(nextSync)
      setPushOpen(false)
      setPushPreview(undefined)
      if (
        conflictPath &&
        !next.changes.some((c) => c.kind === 'unmerged' && c.path === conflictPath)
      )
        onConflict('')
      if (!keep) return onDiff(undefined)
      const change = next.changes.find((c) => c.path === keep.change.path)
      if (!change || !allows(change, keep.side)) return onDiff(undefined)
      const data = await api.gitDiff({ id, path: change.path, side: keep.side })
      onDiff({ change, side: keep.side, data })
    } catch (e) {
      setStatus(undefined)
      setBranches(undefined)
      setSync(undefined)
      setPushOpen(false)
      setPushPreview(undefined)
      onDiff(undefined)
      throw e
    }
  }
  async function openDiff(change: GitChange, side: GitDiffSide) {
    const data = await api.gitDiff({ id, path: change.path, side })
    onConflict('')
    onDiff({ change, side, data })
  }
  useEffect(() => {
    void run(async () => load())
  }, [id, reload])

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
    !!writable &&
    !busy &&
    !dirty &&
    !sync.detached &&
    sync.hasUpstream &&
    !!sync.url &&
    syncAhead === 0 &&
    syncBehind > 0 &&
    !!status &&
    status.changes.length === 0
  const canPush =
    !!sync &&
    writable &&
    !busy &&
    !sync.detached &&
    !!sync.branch &&
    !!sync.commit &&
    !!sync.remote &&
    !!sync.url &&
    !!status &&
    !unmerged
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
    onDiff(undefined)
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
        onDiff(undefined)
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
      onDiff(undefined)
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
          onDiff(undefined)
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
    onDiff(undefined)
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
    setPushNotice('')
    setPushOpen(false)
    setPushPreview(undefined)
    onDiff(undefined)
    setChosen([])
    setIndexInfo(undefined)
    setOwnStaged([])
    setCommitOpen(false)
    setCommitPreview(undefined)
    setAckForeign(false)
    setAckSensitive(false)
    setLastCommit(undefined)
    await onReset()
  }
  async function fetchRemote() {
    if (busy) return
    setSyncNotice('')
    setPushNotice('')
    setPushOpen(false)
    setPushPreview(undefined)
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
    setPushNotice('')
    setPushOpen(false)
    setPushPreview(undefined)
    try {
      const result = await api.gitPull(id)
      setStatus(result.status)
      setSync(result.info)
      setBranches(await api.gitBranches(id))
      onDiff(undefined)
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
      await onReset()
    } catch (e) {
      try {
        await load()
      } catch {}
      throw e
    }
  }

  async function preparePush() {
    if (busy) return
    setPushNotice('')
    setPushOpen(false)
    setPushPreview(undefined)
    const preview = await api.gitPushPreview(id)
    setPushPreview(preview)
    setPushOpen(true)
  }
  async function pushCommits() {
    if (busy || !pushPreview) return
    setPushNotice('')
    try {
      const result = await api.gitPush({ id, reference: pushPreview.reference })
      setStatus(result.status)
      setSync(result.info)
      setBranches(await api.gitBranches(id))
      setPushOpen(false)
      setPushPreview(undefined)
      onDiff(undefined)
      setChosen([])
      setIndexInfo(undefined)
      setOwnStaged([])
      setCommitOpen(false)
      setCommitPreview(undefined)
      setAckForeign(false)
      setAckSensitive(false)
      setLastCommit(undefined)
      setPushNotice(
        `Push ausgeführt: ${result.branch} → ${result.remote}/${result.remoteBranch} · ${result.commit.slice(0, 7)}`,
      )
    } catch (e) {
      setPushOpen(false)
      setPushPreview(undefined)
      try {
        await load()
      } catch {}
      throw e
    }
  }
  return (
    <div className="git">
      {error && <p role="alert">{error}</p>}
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
                        void run(() => load(diff))
                      }}
                    >
                      <RefreshCw />
                    </button>
                  </div>
                  {!writable ? (
                    <small className="warnText">
                      Schreibgeschützt: Vormerken, Commit, Branch anlegen und Branchwechsel sowie
                      Abrufen, Fast-forward und Push sind erst nach „Bearbeiten erlauben“ möglich. Die
                      Freigabe gilt für Editor und Git-Schreiben in dieser Sitzung; Agenten liefern
                      weiterhin nur Vorschläge.
                    </small>
                  ) : (
                    <small>
                      Freigegeben: Editor und Git-Schreiben (Vormerken, Commit, Branches, Abrufen,
                      Fast-forward, Push) für diese Sitzung.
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
                            disabled={busy || !writable || !sync.remote || !sync.url}
                            onClick={() => void run(fetchRemote)}
                          >
                            Abrufen
                          </button>
                          <button
                            disabled={busy || !writable || !canPull}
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
                          <button
                            disabled={busy || !writable || !canPush}
                            title={
                              !sync.remote || !sync.url
                                ? 'Remote-Adresse fehlt oder ist ungültig.'
                                : !sync.branch || !sync.commit
                                  ? 'Zuerst einen Commit auf einem Branch anlegen.'
                                  : unmerged
                                    ? 'Ungelöste Konflikte zuerst lösen.'
                                    : 'Ziel, Branch und ausgehende Commits vor dem Push prüfen.'
                            }
                            onClick={() => void run(preparePush)}
                          >
                            Push prüfen
                          </button>
                        </div>
                        {syncNotice && <small role="status">{syncNotice}</small>}
                        {pushNotice && <small role="status">{pushNotice}</small>}
                        {notice && <small role="status">{notice}</small>}
                        {pushOpen && pushPreview && (
                          <div className="confirm push" role="group" aria-label="Push bestätigen">
                            <small>
                              Ziel: {pushPreview.remote} · {pushPreview.url}
                            </small>
                            <small>
                              Branch: {pushPreview.branch} → {pushPreview.remote}/
                              {pushPreview.remoteBranch}
                              {pushPreview.setUpstream
                                ? ' · Upstream wird eingerichtet'
                                : ' · Upstream eingerichtet'}
                            </small>
                            <small>
                              {pushPreview.ahead === 0
                                ? 'Keine neuen Commits · nur Upstream einrichten'
                                : `Ausgehende Commits: ${pushPreview.ahead}`}
                            </small>
                            {!!pushPreview.commits.length && (
                              <ul>
                                {pushPreview.commits.map((item) => (
                                  <li key={item.commit}>
                                    <code>{item.commit.slice(0, 7)}</code> {item.subject}
                                  </li>
                                ))}
                              </ul>
                            )}
                            {pushPreview.ahead > pushPreview.commits.length && (
                              <small>
                                … und {pushPreview.ahead - pushPreview.commits.length} weitere
                              </small>
                            )}
                            {pushPreview.behind > 0 && (
                              <small className="warnText">
                                Remote ist {pushPreview.behind}{' '}
                                {pushPreview.behind === 1 ? 'Commit' : 'Commits'} voraus. Zuerst
                                abrufen und zusammenführen. Kein erzwungener Push.
                              </small>
                            )}
                            <small>
                              Kein erzwungener Push. Bei Abweisung bleibt der lokale Commit erhalten.
                            </small>
                            <div className="bar">
                              <button
                                className="primary"
                                disabled={busy || !writable || pushPreview.behind > 0}
                                onClick={() => void run(pushCommits)}
                              >
                                Push ausführen
                              </button>
                              <button
                                disabled={busy}
                                onClick={() => {
                                  setPushOpen(false)
                                  setPushPreview(undefined)
                                }}
                              >
                                Abbrechen
                              </button>
                            </div>
                          </div>
                        )}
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
                                disabled={busy || !writable}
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
                        disabled={busy || !status?.commit || !writable}
                        value={branchInput}
                        onChange={(e) => setBranchInput(e.target.value)}
                      />
                      <button
                        disabled={
                          busy ||
                          !writable ||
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
                      disabled={busy || !chosen.length || !writable}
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
                                    (diff?.side === group.side &&
                                      diff.change.path === change.path) ||
                                    (change.kind === 'unmerged' && conflictPath === change.path)
                                      ? 'selected'
                                      : ''
                                  }
                                  disabled={busy}
                                  onClick={() =>
                                    void run(async () => {
                                      if (change.kind === 'unmerged') onConflict(change.path)
                                      else await openDiff(change, group.side)
                                    })
                                  }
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
                          !writable ||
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
                              !writable ||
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
  )
}
