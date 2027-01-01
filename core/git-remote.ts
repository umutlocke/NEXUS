import { randomUUID } from 'node:crypto'
import {
  validBranchName,
  type GitFetchResult,
  type GitPushCommit,
  type GitPushPreview,
  type GitPushRequest,
  type GitPushResult,
  type GitPullResult,
  type GitStatus,
  type GitSyncInfo,
} from '../shared/project'
import { plain } from '../shared/text'
import { cloneSource } from './clone'
import { processes } from './processes'

const maxOutput = 8 * 1024 * 1024
const networkTimeout = 120000
const decoder = new TextDecoder('utf-8')

type RunOptions = { timeoutMs?: number; userConfig?: boolean; network?: boolean }
type RunResult = { out: Buffer; truncated: boolean }

export type RemoteHost = {
  project(id: string): string
  /** Rejects repositories whose own configuration names programs or connections. */
  inspect(root: string, ...needs: ('writes' | 'network')[]): Promise<void>
  requireInsideTarget(root: string, target: string): Promise<void>
  base(root: string): string[]
  run(
    root: string,
    args: string[],
    max: number,
    label: string,
    difference?: boolean,
    failure?: string,
    input?: string,
    extraEnv?: NodeJS.ProcessEnv,
    options?: RunOptions,
  ): Promise<RunResult>
  statusOf(root: string): Promise<GitStatus>
  locked<T>(root: string, work: () => Promise<T>): Promise<T>
  forget(id: string): void
}

type SyncState = {
  info: GitSyncInfo
  remote: string | null
  address: string | null
  remoteError: string | null
  upstreamBranch: string | null
  mergeRef: string | null
}

type PushTarget = {
  remote: string
  remoteBranch: string
  mergeRef: string
  setUpstream: boolean
  url: string
  remoteCommit: string | null
  ahead: number
  behind: number
}

type PushState = {
  id: string
  root: string
  branch: string
  commit: string
  remote: string
  remoteBranch: string
  mergeRef: string
  url: string
  setUpstream: boolean
  remoteCommit: string | null
  ahead: number
}

export class GitRemote {
  private pushes = new Map<string, PushState>()
  constructor(private host: RemoteHost) {}

  clear(id: string) {
    for (const [reference, state] of this.pushes) if (state.id === id) this.pushes.delete(reference)
  }

  /** Liest Remote, Upstream und Abweichung ohne Netzwerkzugriff. */
  async syncInfo(id: string): Promise<GitSyncInfo> {
    const root = this.host.project(id)
    await this.host.inspect(root)
    const status = await this.host.statusOf(root)
    this.host.project(id)
    const state = await this.syncState(root, status)
    this.host.project(id)
    return state.info
  }

  private async syncState(root: string, status: GitStatus): Promise<SyncState> {
    const branch = status.detached ? null : status.branch
    let upstreamRemote: string | null = null
    let upstreamBranch: string | null = null
    let mergeRef: string | null = null
    if (branch) {
      const { out, truncated } = await this.host.run(
        root,
        [
          ...this.host.base(root),
          'for-each-ref',
          '--format=%(refname)%00%(objectname)%00%(upstream:remotename)%00%(upstream:remoteref)',
          'refs/heads',
        ],
        maxOutput,
        'Branches',
      )
      if (truncated) throw Error('Branches-Liste ist zu groß.')
      const records = decoder.decode(out).split('\n')
      if (records.at(-1) === '') records.pop()
      const target = 'refs/heads/' + branch
      for (const record of records) {
        const parts = record.split('\0')
        if (parts.length !== 4 || !parts[0].startsWith('refs/heads/'))
          throw Error('Git-Ausgabe unverständlich.')
        if (!validBranchName(parts[0].slice('refs/heads/'.length)))
          throw Error('Git-Ausgabe unverständlich.')
        if (parts[0] !== target) continue
        const [, , name, ref] = parts
        if (!name && !ref) break
        if (!validBranchName(name) || !ref.startsWith('refs/heads/')) break
        const upstreamName = ref.slice('refs/heads/'.length)
        if (!validBranchName(upstreamName)) break
        upstreamRemote = name
        upstreamBranch = upstreamName
        mergeRef = ref
        break
      }
    }
    const remotesRun = await this.host.run(
      root,
      [...this.host.base(root), 'remote'],
      64 * 1024,
      'Remotes',
    )
    if (remotesRun.truncated) throw Error('Remote-Liste ist zu groß.')
    const remotes = decoder.decode(remotesRun.out).split('\n').filter(Boolean)
    if (remotes.some((name) => !validBranchName(name))) throw Error('Git-Ausgabe unverständlich.')
    const hasUpstream =
      !!upstreamRemote && !!upstreamBranch && !!mergeRef && remotes.includes(upstreamRemote)
    let remote: string | null = null
    if (hasUpstream) remote = upstreamRemote
    else if (remotes.includes('origin')) remote = 'origin'
    else if (remotes.length === 1) remote = remotes[0]
    let url: string | null = null
    let address: string | null = null
    let remoteError: string | null = null
    if (remote) {
      const urlRun = await this.host.run(
        root,
        [...this.host.base(root), 'remote', 'get-url', '--', remote],
        8192,
        'Remote',
      )
      if (urlRun.truncated) throw Error('Remote-Adresse unzulässig.')
      const raw = decoder.decode(urlRun.out).trim()
      if (!raw || /[\0\r\n]/.test(raw)) throw Error('Remote-Adresse ungültig.')
      try {
        address = cloneSource(raw).address
        url = raw
      } catch (error) {
        remoteError = error instanceof Error ? error.message : 'Remote-Adresse ungültig.'
      }
    }
    const upstream =
      hasUpstream && upstreamRemote && upstreamBranch ? upstreamRemote + '/' + upstreamBranch : null
    const info: GitSyncInfo = {
      branch,
      detached: status.detached,
      commit: status.commit,
      remote,
      url,
      remoteError,
      upstream,
      upstreamBranch: upstream ? upstreamBranch : null,
      hasUpstream: !!upstream,
      ahead: upstream ? status.ahead : 0,
      behind: upstream ? status.behind : 0,
      clean: status.changes.length === 0,
      fastForward:
        !status.detached &&
        !!upstream &&
        !!address &&
        status.changes.length === 0 &&
        status.behind > 0 &&
        status.ahead === 0,
    }
    return {
      info,
      remote,
      address,
      remoteError,
      upstreamBranch: upstream ? upstreamBranch : null,
      mergeRef: upstream ? mergeRef : null,
    }
  }

  /** Ruft vom konfigurierten Remote ab; mit Upstream nur den Upstream-Branch. Arbeitsbaum und Index bleiben unverändert. */
  async fetch(id: string): Promise<GitFetchResult> {
    const root = this.host.project(id)
    await this.host.inspect(root, 'network')
    return this.host.locked(root, () => this.fetchLocked(id, root))
  }

  private async fetchLocked(id: string, root: string): Promise<GitFetchResult> {
    const before = await this.host.statusOf(root)
    this.host.project(id)
    const state = await this.syncState(root, before)
    this.host.project(id)
    if (!state.remote) throw Error('Kein Remote eingerichtet.')
    if (!state.address) throw Error(state.remoteError ?? 'Remote-Adresse ungültig.')
    await this.host.run(
      root,
      [
        ...this.host.base(root),
        '-c',
        'protocol.https.allow=always',
        '-c',
        'protocol.ssh.allow=always',
        '-c',
        'protocol.file.allow=always',
        '-c',
        'submodule.recurse=false',
        '-c',
        'gc.auto=0',
        '-c',
        'maintenance.auto=false',
        'fetch',
        '--no-tags',
        '--no-recurse-submodules',
        '--no-prune',
        state.remote,
        ...(state.mergeRef && state.upstreamBranch
          ? [`+${state.mergeRef}:refs/remotes/${state.remote}/${state.upstreamBranch}`]
          : []),
      ],
      maxOutput,
      'Abrufen',
      false,
      'Abrufen nicht möglich.',
      undefined,
      undefined,
      { timeoutMs: networkTimeout, userConfig: true, network: true },
    )
    this.host.project(id)
    const status = await this.host.statusOf(root)
    this.host.project(id)
    const after = await this.syncState(root, status)
    this.host.project(id)
    return { status, info: after.info }
  }

  /** Holt den Remote-Stand und übernimmt nur einen sauberen Fast-forward ohne Zusammenführung. */
  async pull(id: string): Promise<GitPullResult> {
    const root = this.host.project(id)
    await this.host.inspect(root, 'writes', 'network')
    return this.host.locked(root, () => this.pullLocked(id, root))
  }

  private async pullLocked(id: string, root: string): Promise<GitPullResult> {
    const initial = await this.host.statusOf(root)
    this.host.project(id)
    const state = await this.syncState(root, initial)
    this.host.project(id)
    if (initial.detached || !initial.branch)
      throw Error('Losgelöster Stand. Zum Aktualisieren zuerst einen Branch wählen.')
    if (!state.info.hasUpstream || !state.remote || !state.upstreamBranch || !state.mergeRef)
      throw Error('Kein Upstream für diesen Branch eingerichtet. Fast-forward nicht möglich.')
    if (!state.address) throw Error(state.remoteError ?? 'Remote-Adresse ungültig.')
    this.requireClean(initial)
    const fetched = await this.fetchLocked(id, root)
    const current = fetched.status
    if (current.detached || current.branch !== initial.branch)
      throw Error(
        'Branch hat sich geändert. Aktualisierung abgebrochen. Der aktive Stand bleibt erhalten.',
      )
    this.requireClean(current)
    const head = current.commit
    if (!head) throw Error('Zuerst einen Commit anlegen. Fast-forward nicht möglich.')
    const upstreamRef = `refs/remotes/${state.remote}/${state.upstreamBranch}`
    const remoteCommit = await this.resolveCommit(root, upstreamRef)
    this.host.project(id)
    const behind = await this.countRange(root, head + '..' + remoteCommit)
    this.host.project(id)
    const ahead = await this.countRange(root, remoteCommit + '..' + head)
    this.host.project(id)
    if (behind === 0) {
      const after = await this.host.statusOf(root)
      this.host.project(id)
      const info = (await this.syncState(root, after)).info
      this.host.project(id)
      return { status: after, info, updated: false, previous: head, commit: head }
    }
    if (ahead > 0)
      throw Error(
        'Branch ist auseinandergelaufen. Keine automatische Zusammenführung. Der lokale Stand bleibt erhalten.',
      )
    const fresh = await this.host.statusOf(root)
    this.host.project(id)
    if (fresh.detached || fresh.branch !== initial.branch || fresh.commit !== head)
      throw Error(
        'Stand hat sich geändert. Aktualisierung abgebrochen. Der aktive Stand bleibt erhalten.',
      )
    this.requireClean(fresh)
    await this.host.requireInsideTarget(root, remoteCommit)
    processes.guard()
    await this.host.run(
      root,
      [
        ...this.host.base(root),
        '-c',
        'submodule.recurse=false',
        '-c',
        'merge.autoStash=false',
        '-c',
        'rebase.autoStash=false',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'gc.auto=0',
        '-c',
        'maintenance.auto=false',
        'merge',
        '--ff-only',
        '--no-edit',
        '--no-verify',
        '--no-autostash',
        '--no-overwrite-ignore',
        remoteCommit,
      ],
      maxOutput,
      'Fast-forward',
      false,
      'Fast-forward nicht möglich. Der aktive Stand bleibt erhalten.',
    )
    this.host.project(id)
    const after = await this.host.statusOf(root)
    this.host.project(id)
    if (
      after.detached ||
      after.branch !== initial.branch ||
      after.commit !== remoteCommit ||
      after.changes.length
    )
      throw Error('Fast-forward nicht bestätigt. Status prüfen.')
    this.host.forget(id)
    const info = (await this.syncState(root, after)).info
    this.host.project(id)
    return { status: after, info, updated: true, previous: head, commit: remoteCommit }
  }

  private requireClean(status: GitStatus) {
    if (status.changes.some((change) => change.kind === 'unmerged'))
      throw Error(
        'Ungelöste Konflikte zuerst lösen. Fast-forward nicht möglich. Der aktive Stand bleibt erhalten.',
      )
    if (status.changes.length)
      throw Error(
        'Ungesicherte Änderungen (' +
          status.changes.length +
          '). Vor dem Aktualisieren Änderungen committen oder verwerfen. Der aktive Stand bleibt erhalten.',
      )
  }

  private async resolveCommit(root: string, ref: string): Promise<string> {
    const { out, truncated } = await this.host.run(
      root,
      [...this.host.base(root), 'rev-parse', '--verify', '--quiet', ref + '^{commit}'],
      4096,
      'Remote-Branch',
      false,
      'Remote-Branch nicht gefunden.',
    )
    if (truncated) throw Error('Remote-Branch nicht gefunden.')
    const commit = decoder.decode(out).trim()
    if (!/^[0-9a-f]{40,64}$/.test(commit)) throw Error('Git-Ausgabe unverständlich.')
    return commit
  }

  private async optionalCommit(root: string, ref: string): Promise<string | null> {
    try {
      return await this.resolveCommit(root, ref)
    } catch {
      return null
    }
  }

  private async countRange(root: string, range: string): Promise<number> {
    const { out, truncated } = await this.host.run(
      root,
      [...this.host.base(root), 'rev-list', '--count', range],
      4096,
      'Abgleich',
      false,
      'Fast-forward nicht möglich. Der aktive Stand bleibt erhalten.',
    )
    if (truncated) throw Error('Fast-forward nicht möglich. Der aktive Stand bleibt erhalten.')
    const text = decoder.decode(out).trim()
    if (!/^\d+$/.test(text)) throw Error('Git-Ausgabe unverständlich.')
    return Number(text)
  }

  /** `pushurl` und `pushInsteadOf` können das Ziel ändern, auch aus der Benutzerkonfiguration. */
  private async pushUrl(root: string, remote: string): Promise<string> {
    const { out, truncated } = await this.host.run(
      root,
      [...this.host.base(root), 'remote', 'get-url', '--push', '--all', '--', remote],
      8192,
      'Push-Ziel',
      false,
      undefined,
      undefined,
      undefined,
      { userConfig: true },
    )
    if (truncated) throw Error('Remote-Adresse unzulässig.')
    const urls = decoder.decode(out).split(/\r?\n/).filter(Boolean)
    if (urls.length !== 1)
      throw Error('Für diesen Remote sind mehrere Push-Ziele eingerichtet. Push nicht möglich.')
    cloneSource(urls[0])
    return urls[0]
  }

  /** Liest das Ziel, den Branch und die ausgehenden Commits für eine Bestätigung. */
  private async pushTarget(root: string, status: GitStatus, sync: SyncState): Promise<PushTarget> {
    if (status.detached || !status.branch)
      throw Error('Losgelöster Stand. Zum Push zuerst einen Branch wählen.')
    if (!status.commit) throw Error('Zuerst einen Commit anlegen. Push nicht möglich.')
    if (status.changes.some((change) => change.kind === 'unmerged'))
      throw Error(
        'Ungelöste Konflikte zuerst lösen. Push nicht möglich. Der aktive Stand bleibt erhalten.',
      )
    if (!sync.remote) throw Error('Kein Remote eingerichtet.')
    if (!sync.address || !sync.info.url) throw Error(sync.remoteError ?? 'Remote-Adresse ungültig.')
    const remote = sync.remote
    const setUpstream = !sync.info.hasUpstream
    const remoteBranch = setUpstream ? status.branch : (sync.upstreamBranch ?? status.branch)
    const mergeRef = setUpstream
      ? 'refs/heads/' + remoteBranch
      : (sync.mergeRef ?? 'refs/heads/' + remoteBranch)
    if (!validBranchName(remoteBranch)) throw Error('Ungültiger Branchname.')
    const url = await this.pushUrl(root, remote)
    const remoteCommit = await this.optionalCommit(root, `refs/remotes/${remote}/${remoteBranch}`)
    const head = status.commit
    const ahead = remoteCommit
      ? await this.countRange(root, remoteCommit + '..' + head)
      : await this.countRange(root, head)
    const behind = remoteCommit ? await this.countRange(root, head + '..' + remoteCommit) : 0
    return {
      remote,
      remoteBranch,
      mergeRef,
      setUpstream,
      url,
      remoteCommit,
      ahead,
      behind,
    }
  }

  private async outgoingCommits(root: string, range: string): Promise<GitPushCommit[]> {
    const { out, truncated } = await this.host.run(
      root,
      [
        ...this.host.base(root),
        'log',
        '--no-show-signature',
        '--no-color',
        '--max-count=50',
        '--format=%H%x09%s',
        range,
      ],
      512 * 1024,
      'Push-Vorschau',
      false,
      'Push-Vorschau nicht lesbar.',
    )
    if (truncated) throw Error('Commit-Liste ist zu groß.')
    const commits: GitPushCommit[] = []
    const lines = decoder.decode(out).split('\n')
    if (lines.at(-1) === '') lines.pop()
    for (const line of lines) {
      const tab = line.indexOf('\t')
      if (tab < 0) throw Error('Git-Ausgabe unverständlich.')
      const commit = line.slice(0, tab)
      if (!/^[0-9a-f]{40,64}$/.test(commit)) throw Error('Git-Ausgabe unverständlich.')
      const subject = plain(line.slice(tab + 1))
        .trim()
        .slice(0, 200)
      commits.push({ commit, subject: subject || '(keine Nachricht)' })
    }
    return commits
  }

  /** Erstellt eine an Projekt, Branch, HEAD, Remote und ausgehende Commits gebundene Push-Vorschau. */
  async previewPush(id: string): Promise<GitPushPreview> {
    const root = this.host.project(id)
    await this.host.inspect(root, 'network')
    return this.host.locked(root, async () => {
      this.clear(id)
      const status = await this.host.statusOf(root)
      this.host.project(id)
      const sync = await this.syncState(root, status)
      this.host.project(id)
      const target = await this.pushTarget(root, status, sync)
      this.host.project(id)
      if (target.ahead === 0 && !target.setUpstream)
        throw Error('Keine ausgehenden Commits. Alles ist bereits im Remote enthalten.')
      const head = status.commit!
      const range = target.remoteCommit ? target.remoteCommit + '..' + head : head
      const commits = await this.outgoingCommits(root, range)
      this.host.project(id)
      const reference = randomUUID()
      this.pushes.set(reference, {
        id,
        root,
        branch: status.branch!,
        commit: head,
        remote: target.remote,
        remoteBranch: target.remoteBranch,
        mergeRef: target.mergeRef,
        url: target.url,
        setUpstream: target.setUpstream,
        remoteCommit: target.remoteCommit,
        ahead: target.ahead,
      })
      return {
        reference,
        remote: target.remote,
        url: target.url,
        branch: status.branch!,
        remoteBranch: target.remoteBranch,
        upstream: sync.info.upstream,
        setUpstream: target.setUpstream,
        ahead: target.ahead,
        behind: target.behind,
        commits,
      }
    })
  }

  private pushArgs(root: string, state: PushState) {
    return [
      ...this.host.base(root),
      '-c',
      'protocol.https.allow=always',
      '-c',
      'protocol.ssh.allow=always',
      '-c',
      'protocol.file.allow=always',
      '-c',
      'submodule.recurse=false',
      '-c',
      'gc.auto=0',
      '-c',
      'maintenance.auto=false',
      '-c',
      'push.gpgSign=false',
      '-c',
      'push.followTags=false',
      'push',
      '--recurse-submodules=no',
      '--no-verify',
      ...(state.setUpstream ? ['--set-upstream'] : []),
      state.remote,
      `refs/heads/${state.branch}:${state.mergeRef}`,
    ]
  }

  private async remoteHead(root: string, url: string, branch: string): Promise<string | null> {
    const ref = 'refs/heads/' + branch
    const { out, truncated } = await this.host.run(
      root,
      [
        ...this.host.base(root),
        '-c',
        'protocol.https.allow=always',
        '-c',
        'protocol.ssh.allow=always',
        '-c',
        'protocol.file.allow=always',
        '-c',
        'submodule.recurse=false',
        '-c',
        'gc.auto=0',
        '-c',
        'maintenance.auto=false',
        'ls-remote',
        '--refs',
        '--',
        url,
        ref,
      ],
      64 * 1024,
      'Push',
      false,
      'Push nicht bestätigt. Der Remote-Stand konnte nicht gelesen werden.',
      undefined,
      undefined,
      { timeoutMs: networkTimeout, userConfig: true, network: true },
    )
    if (truncated) throw Error('Push nicht bestätigt.')
    const lines = decoder
      .decode(out)
      .split('\n')
      .filter((line) => line.length > 0)
    if (lines.length === 0) return null
    if (lines.length !== 1) throw Error('Git-Ausgabe unverständlich.')
    const match = /^([0-9a-f]{40,64})\t(.+)$/.exec(lines[0])
    if (!match || match[2] !== ref) throw Error('Git-Ausgabe unverständlich.')
    return match[1]
  }

  /** Pusht nur bestätigte Commits ohne Zwang und vergleicht danach die Remote-Commit-ID. */
  async push(input: GitPushRequest): Promise<GitPushResult> {
    const root = this.host.project(input.id)
    await this.host.inspect(root, 'network')
    return this.host.locked(root, () => this.pushLocked(input, root))
  }

  private async pushLocked(input: GitPushRequest, root: string): Promise<GitPushResult> {
    const state = this.pushes.get(input.reference)
    if (!state) throw Error('Bestätigung fehlt oder ist abgelaufen. Neue Push-Vorschau anfordern.')
    const invalidate = (message: string): never => {
      this.pushes.delete(input.reference)
      this.clear(input.id)
      throw Error(message)
    }
    if (state.id !== input.id || state.root !== root)
      invalidate('Bestätigung passt nicht zum Projekt. Neue Push-Vorschau anfordern.')
    const status = await this.host.statusOf(root)
    this.host.project(input.id)
    if (status.detached || status.branch !== state.branch || status.commit !== state.commit)
      invalidate(
        'Branch oder HEAD hat sich geändert. Bestätigung verworfen. Neue Push-Vorschau anfordern.',
      )
    const sync = await this.syncState(root, status)
    this.host.project(input.id)
    const setUpstream = !sync.info.hasUpstream
    const remoteBranch = setUpstream ? status.branch : (sync.upstreamBranch ?? status.branch)
    const mergeRef = setUpstream
      ? 'refs/heads/' + remoteBranch
      : (sync.mergeRef ?? 'refs/heads/' + remoteBranch)
    if (
      sync.remote !== state.remote ||
      !sync.remote ||
      (await this.pushUrl(root, sync.remote)) !== state.url ||
      setUpstream !== state.setUpstream ||
      remoteBranch !== state.remoteBranch ||
      mergeRef !== state.mergeRef
    )
      invalidate(
        'Remote oder Branch hat sich geändert. Bestätigung verworfen. Neue Push-Vorschau anfordern.',
      )
    const remoteCommit = await this.optionalCommit(
      root,
      `refs/remotes/${state.remote}/${state.remoteBranch}`,
    )
    this.host.project(input.id)
    if (remoteCommit !== state.remoteCommit)
      invalidate(
        'Remote-Stand hat sich geändert. Bestätigung verworfen. Neue Push-Vorschau anfordern.',
      )
    const ahead = remoteCommit
      ? await this.countRange(root, remoteCommit + '..' + state.commit)
      : await this.countRange(root, state.commit)
    this.host.project(input.id)
    if (ahead !== state.ahead)
      invalidate('Stand hat sich geändert. Bestätigung verworfen. Neue Push-Vorschau anfordern.')
    try {
      processes.guard()
      await this.host.run(
        root,
        this.pushArgs(root, state),
        maxOutput,
        'Push',
        false,
        'Push abgewiesen. Der lokale Commit bleibt erhalten.',
        undefined,
        undefined,
        { timeoutMs: networkTimeout, userConfig: true, network: true },
      )
    } catch (error) {
      this.pushes.delete(input.reference)
      this.clear(input.id)
      throw error
    }
    this.host.project(input.id)
    this.pushes.delete(input.reference)
    this.clear(input.id)
    const confirmed = await this.remoteHead(root, state.url, state.remoteBranch)
    this.host.project(input.id)
    if (!confirmed)
      throw Error(
        'Push nicht bestätigt: Branch fehlt im Remote. Der lokale Commit bleibt erhalten.',
      )
    if (confirmed !== state.commit)
      throw Error(
        'Push nicht bestätigt: Remote-Commit weicht vom lokalen Commit ab. Status prüfen.',
      )
    this.host.forget(input.id)
    const after = await this.host.statusOf(root)
    this.host.project(input.id)
    const info = (await this.syncState(root, after)).info
    this.host.project(input.id)
    if (
      state.setUpstream &&
      (!info.hasUpstream || info.upstream !== state.remote + '/' + state.remoteBranch)
    )
      throw Error('Upstream wurde nicht eingerichtet. Status prüfen.')
    return {
      status: after,
      info,
      remote: state.remote,
      branch: state.branch,
      remoteBranch: state.remoteBranch,
      previous: state.remoteCommit,
      commit: state.commit,
    }
  }
}
