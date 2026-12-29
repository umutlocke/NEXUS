import { execFile, spawn, type SpawnOptions } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import {
  sensitivePath,
  validBranchName,
  type GitBranch,
  type GitBranches,
  type GitBranchRequest,
  type GitBranchResult,
  type GitCommitPreview,
  type GitCommitRequest,
  type GitCommitResult,
  type GitDiff,
  type GitDiffRequest,
  type GitDiffSide,
  type GitFetchResult,
  type GitIndexDiff,
  type GitPullResult,
  type GitStageRequest,
  type GitStageResult,
  type GitStatus,
  type GitSyncInfo,
} from '../shared/project'
import { cloneSource } from './clone'
import { processes } from './processes'
import { gitProgram, repositoryConfig } from './git-program'
import type { Projects } from './projects'

const maxOutput = 8 * 1024 * 1024
const maxDiff = 512 * 1024
const timeout = 10000
const networkTimeout = 120000
const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const decoder = new TextDecoder('utf-8')

function samePath(a: string, b: string) {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

/** Entfernt nur ein eigenes temporäres Verzeichnis; begrenzte Wiederholungen, klare Fehlermeldung. */
function removeOwnTemp(dir: string) {
  const target = resolve(dir)
  try {
    const parent = realpathSync.native(dirname(target))
    const root = realpathSync.native(tmpdir())
    const entry = lstatSync(target, { throwIfNoEntry: false })
    const own =
      samePath(parent, root) &&
      basename(target).startsWith('nexus-index-') &&
      (!entry || (!entry.isSymbolicLink() && entry.isDirectory()))
    if (!own) throw Error('Aufräumen nur im eigenen temporären Verzeichnis möglich: ' + target)
    rmSync(target, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 })
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Aufräumen nur im eigenen')) throw error
    throw Error(
      'Temporärer Ordner konnte nicht entfernt werden: ' +
        target +
        ' (' +
        (error instanceof Error ? error.message : String(error)) +
        ')',
    )
  }
}

/** Wertet `git status --porcelain=v2 --branch -z` aus. Pfade bleiben unverändert. */
/** Wertet lokale Branches aus `git for-each-ref` mit NUL-Trennung aus. */
export function parseBranches(output: string, current: string | null): GitBranch[] {
  const branches: GitBranch[] = []
  const records = output.split('\n')
  if (records.at(-1) === '') records.pop()
  for (const record of records) {
    const parts = record.split('\0')
    if (parts.length !== 3 || !parts[0] || !/^[0-9a-f]{40,64}$/.test(parts[1]))
      throw Error('Git-Ausgabe unverständlich.')
    const [reference, commit, rawUpstream] = parts
    const name = reference.startsWith('refs/heads/')
      ? reference.slice('refs/heads/'.length)
      : reference
    const upstream = rawUpstream.startsWith('refs/remotes/')
      ? rawUpstream.slice('refs/remotes/'.length)
      : rawUpstream.startsWith('refs/heads/')
        ? rawUpstream.slice('refs/heads/'.length)
        : rawUpstream
    if (!name) throw Error('Git-Ausgabe unverständlich.')
    branches.push({ name, commit, current: name === current, upstream: upstream || null })
  }
  return branches
}

/** Wertet `git status --porcelain=v2 --branch -z` aus. Pfade bleiben unverändert. */
export function parseStatus(output: string): GitStatus {
  const status: GitStatus = {
    branch: null,
    detached: false,
    commit: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    changes: [],
  }
  const records = output.split('\0')
  if (records.at(-1) === '') records.pop()
  for (let i = 0; i < records.length; i++) {
    const record = records[i]
    if (record.startsWith('# branch.oid ')) {
      const oid = record.slice('# branch.oid '.length)
      status.commit = oid === '(initial)' ? null : oid
    } else if (record.startsWith('# branch.head ')) {
      const head = record.slice('# branch.head '.length)
      status.detached = head === '(detached)'
      status.branch = status.detached ? null : head
    } else if (record.startsWith('# branch.upstream ')) {
      status.upstream = record.slice('# branch.upstream '.length)
    } else if (record.startsWith('# branch.ab ')) {
      const match = /^\+(\d+) -(\d+)$/.exec(record.slice('# branch.ab '.length))
      if (!match) throw Error('Git-Ausgabe unverständlich.')
      status.ahead = Number(match[1])
      status.behind = Number(match[2])
    } else if (record.startsWith('# ')) {
      continue
    } else if (record.startsWith('1 ') || record.startsWith('u ')) {
      const parts = record.split(' ')
      const head = record[0] === '1' ? 8 : 10
      if (parts.length < head + 1 || !/^[.MADTCRU]{2}$/.test(parts[1]))
        throw Error('Git-Ausgabe unverständlich.')
      status.changes.push({
        kind: record[0] === '1' ? 'changed' : 'unmerged',
        path: parts.slice(head).join(' '),
        index: parts[1][0],
        worktree: parts[1][1],
      })
    } else if (record.startsWith('2 ')) {
      const parts = record.split(' ')
      const original = records[++i]
      if (parts.length < 10 || original === undefined || !/^[.MADTCRU]{2}$/.test(parts[1]))
        throw Error('Git-Ausgabe unverständlich.')
      status.changes.push({
        kind: 'renamed',
        path: parts.slice(9).join(' '),
        original,
        index: parts[1][0],
        worktree: parts[1][1],
      })
    } else if (record.startsWith('? ')) {
      status.changes.push({ kind: 'untracked', path: record.slice(2), index: '?', worktree: '?' })
    } else if (record.startsWith('! ') || record === '') {
      continue
    } else {
      throw Error('Git-Ausgabe unverständlich.')
    }
  }
  return status
}

type Options = { executable?: string; env?: NodeJS.ProcessEnv; prefix?: string[] }
type Result = { out: Buffer; truncated: boolean }
type RunOptions = { timeoutMs?: number; userConfig?: boolean; network?: boolean }
type SyncState = {
  info: GitSyncInfo
  remote: string | null
  address: string | null
  remoteError: string | null
  upstreamBranch: string | null
  mergeRef: string | null
}

const staged = (change: GitStatus['changes'][number]) =>
  (change.kind === 'changed' || change.kind === 'renamed') && change.index !== '.'
const stagedPaths = (status: GitStatus) =>
  Array.from(new Set(status.changes.filter(staged).map((change) => change.path))).sort()
const sensitiveStaged = (status: GitStatus) =>
  Array.from(
    new Set(
      status.changes
        .filter(staged)
        .flatMap((change) =>
          change.kind === 'renamed' && change.original
            ? [change.original, change.path]
            : [change.path],
        )
        .filter(sensitivePath),
    ),
  ).sort()
const noneEntry = 'none'

/** Wertet `git ls-files --stage -z` aus; jede Zeile bleibt mit Modus, Objekt, Stufe und Pfad erhalten. */
function parseIndexEntries(output: Buffer): Map<string, string[]> {
  const entries = new Map<string, string[]>()
  const records = decoder.decode(output).split('\0')
  if (records.at(-1) === '') records.pop()
  for (const record of records) {
    const tab = record.indexOf('\t')
    if (tab < 1) throw Error('Git-Ausgabe unverständlich.')
    const meta = record.slice(0, tab).split(' ')
    const path = record.slice(tab + 1)
    if (
      meta.length !== 3 ||
      !/^[0-7]{6}$/.test(meta[0]) ||
      !/^[0-9a-f]{40,64}$/.test(meta[1]) ||
      !/^[0-3]$/.test(meta[2]) ||
      !path
    )
      throw Error('Git-Ausgabe unverständlich.')
    const list = entries.get(path) ?? []
    list.push(meta.join(' '))
    entries.set(path, list)
  }
  for (const list of entries.values()) list.sort()
  return entries
}

const indexSignature = (entries: Map<string, string[]>, path: string) => {
  const list = entries.get(path)
  return list?.length ? list.join('\n') : noneEntry
}

type HeadState = {
  ref: string | null
  branch: string | null
  detached: boolean
  commit: string | null
}

type IndexSnapshot = {
  entries: Map<string, string[]>
  fingerprint: string
  tree: string
  status: GitStatus
}

type PreviewState = {
  id: string
  root: string
  head: HeadState
  index: string
  tree: string
  paths: string[]
  foreign: string[]
  sensitive: string[]
}

export class Git {
  private own = new Map<string, Map<string, string>>()
  private previews = new Map<string, PreviewState>()
  private filters = new Map<string, string[]>()
  private locks = new Map<string, Promise<void>>()
  constructor(
    private projects: Projects,
    private options: Options = {},
  ) {}

  private async locked<T>(root: string, work: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(root) ?? Promise.resolve()
    let release!: () => void
    const gate = new Promise<void>((done) => {
      release = done
    })
    const tail = previous.then(() => gate)
    this.locks.set(root, tail)
    await previous
    try {
      return await work()
    } finally {
      release()
      if (this.locks.get(root) === tail) this.locks.delete(root)
    }
  }

  private clearPreviews(id: string) {
    for (const [reference, state] of this.previews)
      if (state.id === id) this.previews.delete(reference)
  }

  private async headOf(root: string, status: GitStatus): Promise<HeadState> {
    if (status.detached) {
      if (!status.commit) throw Error('Git-Ausgabe unverständlich.')
      return { ref: null, branch: null, detached: true, commit: status.commit }
    }
    const { out, truncated } = await this.run(
      root,
      [...this.base(root), 'symbolic-ref', '--quiet', 'HEAD'],
      maxOutput,
      'HEAD',
    )
    if (truncated) throw Error('Git-Ausgabe unverständlich.')
    const ref = decoder.decode(out).trim()
    if (!ref.startsWith('refs/heads/')) throw Error('Git-Ausgabe unverständlich.')
    const branch = ref.slice('refs/heads/'.length)
    if (branch !== status.branch) throw Error('Git-Ausgabe unverständlich.')
    return { ref, branch, detached: false, commit: status.commit }
  }

  /** Liest den vollständigen Indexstand für Vormerken, ohne eine Kopie anzulegen. */
  private async indexEntries(root: string): Promise<Map<string, string[]>> {
    const { out, truncated } = await this.run(
      root,
      [...this.base(root), 'ls-files', '--stage', '-z'],
      maxOutput,
      'Index',
      false,
      'Index nicht lesbar.',
    )
    if (truncated) throw Error('Index ist zu groß.')
    return parseIndexEntries(out)
  }

  /** Bindet Status, Indexeinträge und Baum an dieselbe isolierte Kopie des echten Index. */
  private async snapshotIndex(root: string): Promise<IndexSnapshot> {
    const pathRun = await this.run(
      root,
      [...this.base(root), 'rev-parse', '--git-path', 'index'],
      4096,
      'Index',
      false,
      'Index nicht lesbar.',
    )
    if (pathRun.truncated) throw Error('Index nicht lesbar.')
    const relative = decoder.decode(pathRun.out).trim()
    if (!relative || /[\0\r\n]/.test(relative)) throw Error('Index nicht lesbar.')
    const indexPath = resolve(root, relative)
    const temp = mkdtempSync(join(tmpdir(), 'nexus-index-'))
    const copy = join(temp, 'index')
    try {
      let bytes: Buffer
      try {
        bytes = readFileSync(indexPath)
      } catch {
        throw Error('Keine vorgemerkten Änderungen.')
      }
      writeFileSync(copy, bytes, { mode: 0o600 })
      const extraEnv = { GIT_INDEX_FILE: copy }
      const statusRun = await this.run(
        root,
        this.statusArgs(root),
        maxOutput,
        'Git-Status',
        false,
        'Git-Status nicht lesbar.',
        undefined,
        extraEnv,
      )
      if (statusRun.truncated) throw Error('Git-Status ist zu groß.')
      const status = parseStatus(decoder.decode(statusRun.out))
      const entriesRun = await this.run(
        root,
        [...this.base(root), 'ls-files', '--stage', '-z'],
        maxOutput,
        'Index',
        false,
        'Index nicht lesbar.',
        undefined,
        extraEnv,
      )
      if (entriesRun.truncated) throw Error('Index ist zu groß.')
      const treeRun = await this.run(
        root,
        [...this.base(root), 'write-tree'],
        maxOutput,
        'Bestätigung',
        false,
        'Bestätigung nicht möglich.',
        undefined,
        extraEnv,
      )
      if (treeRun.truncated) throw Error('Bestätigung nicht möglich.')
      const tree = decoder.decode(treeRun.out).trim()
      if (!/^[0-9a-f]{40,64}$/.test(tree)) throw Error('Git-Ausgabe unverständlich.')
      return {
        entries: parseIndexEntries(entriesRun.out),
        fingerprint: createHash('sha256').update(entriesRun.out).digest('hex'),
        tree,
        status,
      }
    } finally {
      removeOwnTemp(temp)
    }
  }

  private async statusOf(root: string): Promise<GitStatus> {
    const { out, truncated } = await this.run(root, this.statusArgs(root), maxOutput, 'Git-Status')
    if (truncated) throw Error('Git-Status ist zu groß.')
    return parseStatus(decoder.decode(out))
  }

  async status(id: string): Promise<GitStatus> {
    const root = this.projects.root(id)
    await this.inspect(root)
    const status = await this.statusOf(root)
    this.projects.root(id)
    return status
  }

  /** Merkt nur Pfade aus dem aktuellen Arbeitsbaum oder neuen Dateien vor und vergleicht den Index. */
  async stage(input: GitStageRequest): Promise<GitStageResult> {
    const root = this.projects.root(input.id)
    await this.inspect(root, 'writes')
    return this.locked(root, () => this.stageLocked(input, root))
  }

  private async stageLocked(input: GitStageRequest, root: string): Promise<GitStageResult> {
    this.clearPreviews(input.id)
    const current = await this.statusOf(root)
    this.projects.root(input.id)
    const allowed = new Set(
      current.changes
        .filter((change) => change.kind !== 'unmerged' && change.worktree !== '.')
        .map((change) => change.path),
    )
    for (const path of input.paths) {
      if (current.changes.some((change) => change.kind === 'unmerged' && change.path === path))
        throw Error('Ungelöste Konflikte zuerst lösen.')
      if (!allowed.has(path))
        throw Error('Datei ist nicht mehr geändert oder nicht vormerkbar. Status aktualisieren.')
    }
    this.requireInside(root, input.paths)
    const beforeEntries = await this.indexEntries(root)
    this.projects.root(input.id)
    const previousOwn = this.own.get(input.id) ?? new Map<string, string>()
    for (const path of input.paths) {
      const signature = indexSignature(beforeEntries, path)
      const hasStaged = current.changes.some(
        (change) =>
          staged(change) &&
          (change.path === path || (change.kind === 'renamed' && change.original === path)),
      )
      if (hasStaged && previousOwn.get(path) !== signature)
        throw Error(
          'Datei ist bereits fremd vorgemerkt oder teilvorgemerkt. Fremde Vormerkung bleibt erhalten. Zuerst Index prüfen.',
        )
    }
    const before = stagedPaths(current)
    await this.run(
      root,
      [
        ...this.base(root),
        '-c',
        'core.hooksPath=' + nullDevice,
        '-c',
        'gc.auto=0',
        'add',
        '--',
        ...input.paths,
      ],
      maxOutput,
      'Vormerken',
      false,
      'Vormerken nicht möglich.',
    )
    this.projects.root(input.id)
    const after = await this.statusOf(root)
    this.projects.root(input.id)
    const afterEntries = await this.indexEntries(root)
    this.projects.root(input.id)
    const afterPaths = stagedPaths(after)
    const selected = new Set(input.paths)
    const nextOwn = new Map<string, string>()
    for (const path of afterPaths) {
      const signature = indexSignature(afterEntries, path)
      if (selected.has(path) || previousOwn.get(path) === signature) nextOwn.set(path, signature)
    }
    this.own.set(input.id, nextOwn)
    this.clearPreviews(input.id)
    const own = afterPaths.filter(
      (path) => nextOwn.get(path) === indexSignature(afterEntries, path),
    )
    const beforeSet = new Set(before)
    const afterSet = new Set(afterPaths)
    const index: GitIndexDiff = {
      before,
      after: afterPaths,
      added: afterPaths.filter((path) => !beforeSet.has(path)),
      removed: before.filter((path) => !afterSet.has(path)),
      foreign: afterPaths.filter((path) => !own.includes(path)),
      sensitive: sensitiveStaged(after),
    }
    return { status: after, index, own }
  }

  /** Listet lokale Branches ohne Änderungen an Dateien, Index oder Konfiguration. */
  async branches(id: string): Promise<GitBranches> {
    const root = this.projects.root(id)
    await this.inspect(root)
    const status = await this.statusOf(root)
    this.projects.root(id)
    const list = await this.branchList(root, status)
    this.projects.root(id)
    return list
  }

  /** Legt einen lokalen Branch am aktuellen HEAD an, ohne zu wechseln oder Dateien zu ändern. */
  async createBranch(input: GitBranchRequest): Promise<GitBranchResult> {
    const root = this.projects.root(input.id)
    await this.inspect(root)
    return this.locked(root, () => this.createBranchLocked(input, root))
  }

  private async createBranchLocked(
    input: GitBranchRequest,
    root: string,
  ): Promise<GitBranchResult> {
    this.clearPreviews(input.id)
    if (!validBranchName(input.name)) throw Error('Ungültiger Branchname.')
    const current = await this.statusOf(root)
    this.projects.root(input.id)
    if (!current.commit) throw Error('Zuerst einen Commit anlegen, dann Branch erstellen.')
    const list = await this.branchList(root, current)
    this.projects.root(input.id)
    if (list.branches.some((branch) => branch.name === input.name))
      throw Error('Branch existiert bereits: ' + input.name)
    await this.run(
      root,
      [
        ...this.base(root),
        '-c',
        'core.hooksPath=' + nullDevice,
        '-c',
        'gc.auto=0',
        'branch',
        '--no-track',
        '--',
        input.name,
        'HEAD',
      ],
      maxOutput,
      'Branch anlegen',
      false,
      'Branch konnte nicht angelegt werden.',
    )
    this.projects.root(input.id)
    const after = await this.statusOf(root)
    this.projects.root(input.id)
    const afterList = await this.branchList(root, after)
    this.projects.root(input.id)
    return { status: after, branches: afterList }
  }

  /** Wechselt nur auf einen vorhandenen lokalen Branch, wenn Arbeitsbaum und Index sauber sind. */
  async switchBranch(input: GitBranchRequest): Promise<GitBranchResult> {
    const root = this.projects.root(input.id)
    await this.inspect(root, 'writes')
    return this.locked(root, () => this.switchBranchLocked(input, root))
  }

  private async switchBranchLocked(
    input: GitBranchRequest,
    root: string,
  ): Promise<GitBranchResult> {
    this.clearPreviews(input.id)
    if (!validBranchName(input.name)) throw Error('Ungültiger Branchname.')
    const current = await this.statusOf(root)
    this.projects.root(input.id)
    const list = await this.branchList(root, current)
    this.projects.root(input.id)
    if (!list.branches.some((branch) => branch.name === input.name))
      throw Error('Branch nicht gefunden: ' + input.name)
    if (!current.detached && current.branch === input.name) throw Error('Branch ist bereits aktiv.')
    if (current.changes.some((change) => change.kind === 'unmerged'))
      throw Error('Ungelöste Konflikte zuerst lösen. Branchwechsel nicht möglich.')
    if (current.changes.length)
      throw Error(
        'Ungesicherte Änderungen (' +
          current.changes.length +
          '). Vor dem Branchwechsel Änderungen committen oder verwerfen. Der aktive Stand bleibt erhalten.',
      )
    await this.requireInsideTarget(root, 'refs/heads/' + input.name)
    processes.guard()
    await this.run(
      root,
      [
        ...this.base(root),
        '-c',
        'core.hooksPath=' + nullDevice,
        '-c',
        'submodule.recurse=false',
        '-c',
        'rebase.autoStash=false',
        '-c',
        'gc.auto=0',
        'switch',
        '--no-guess',
        '--no-overwrite-ignore',
        input.name,
      ],
      maxOutput,
      'Branchwechsel',
      false,
      'Branchwechsel nicht möglich.',
    )
    this.projects.root(input.id)
    const after = await this.statusOf(root)
    this.projects.root(input.id)
    if (after.detached || after.branch !== input.name) throw Error('Branchwechsel nicht bestätigt.')
    this.own.delete(input.id)
    const afterList = await this.branchList(root, after)
    this.projects.root(input.id)
    return { status: after, branches: afterList }
  }

  private async branchList(root: string, status: GitStatus): Promise<GitBranches> {
    const { out, truncated } = await this.run(
      root,
      [
        ...this.base(root),
        'for-each-ref',
        '--format=%(refname)%00%(objectname)%00%(upstream)',
        'refs/heads',
      ],
      maxOutput,
      'Branches',
    )
    if (truncated) throw Error('Branches-Liste ist zu groß.')
    return {
      current: status.branch,
      detached: status.detached,
      commit: status.commit,
      branches: parseBranches(decoder.decode(out), status.branch),
    }
  }

  /** Liest Remote, Upstream und Abweichung ohne Netzwerkzugriff. */
  async syncInfo(id: string): Promise<GitSyncInfo> {
    const root = this.projects.root(id)
    await this.inspect(root)
    const status = await this.statusOf(root)
    this.projects.root(id)
    const state = await this.syncState(root, status)
    this.projects.root(id)
    return state.info
  }

  private async syncState(root: string, status: GitStatus): Promise<SyncState> {
    const branch = status.detached ? null : status.branch
    let upstreamRemote: string | null = null
    let upstreamBranch: string | null = null
    let mergeRef: string | null = null
    if (branch) {
      const { out, truncated } = await this.run(
        root,
        [
          ...this.base(root),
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
    const remotesRun = await this.run(root, [...this.base(root), 'remote'], 64 * 1024, 'Remotes')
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
      const urlRun = await this.run(
        root,
        [...this.base(root), 'remote', 'get-url', '--', remote],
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
    const root = this.projects.root(id)
    await this.inspect(root, 'network')
    return this.locked(root, () => this.fetchLocked(id, root))
  }

  private async fetchLocked(id: string, root: string): Promise<GitFetchResult> {
    const before = await this.statusOf(root)
    this.projects.root(id)
    const state = await this.syncState(root, before)
    this.projects.root(id)
    if (!state.remote) throw Error('Kein Remote eingerichtet.')
    if (!state.address) throw Error(state.remoteError ?? 'Remote-Adresse ungültig.')
    await this.run(
      root,
      [
        ...this.base(root),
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
    this.projects.root(id)
    const status = await this.statusOf(root)
    this.projects.root(id)
    const after = await this.syncState(root, status)
    this.projects.root(id)
    return { status, info: after.info }
  }

  /** Holt den Remote-Stand und übernimmt nur einen sauberen Fast-forward ohne Zusammenführung. */
  async pull(id: string): Promise<GitPullResult> {
    const root = this.projects.root(id)
    await this.inspect(root, 'writes', 'network')
    return this.locked(root, () => this.pullLocked(id, root))
  }

  private async pullLocked(id: string, root: string): Promise<GitPullResult> {
    const initial = await this.statusOf(root)
    this.projects.root(id)
    const state = await this.syncState(root, initial)
    this.projects.root(id)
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
    this.projects.root(id)
    const behind = await this.countRange(root, head + '..' + remoteCommit)
    this.projects.root(id)
    const ahead = await this.countRange(root, remoteCommit + '..' + head)
    this.projects.root(id)
    if (behind === 0) {
      const after = await this.statusOf(root)
      this.projects.root(id)
      const info = (await this.syncState(root, after)).info
      this.projects.root(id)
      return { status: after, info, updated: false, previous: head, commit: head }
    }
    if (ahead > 0)
      throw Error(
        'Branch ist auseinandergelaufen. Keine automatische Zusammenführung. Der lokale Stand bleibt erhalten.',
      )
    const fresh = await this.statusOf(root)
    this.projects.root(id)
    if (fresh.detached || fresh.branch !== initial.branch || fresh.commit !== head)
      throw Error(
        'Stand hat sich geändert. Aktualisierung abgebrochen. Der aktive Stand bleibt erhalten.',
      )
    this.requireClean(fresh)
    await this.requireInsideTarget(root, remoteCommit)
    processes.guard()
    await this.run(
      root,
      [
        ...this.base(root),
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
    this.projects.root(id)
    const after = await this.statusOf(root)
    this.projects.root(id)
    if (
      after.detached ||
      after.branch !== initial.branch ||
      after.commit !== remoteCommit ||
      after.changes.length
    )
      throw Error('Fast-forward nicht bestätigt. Status prüfen.')
    this.clearPreviews(id)
    this.own.delete(id)
    const info = (await this.syncState(root, after)).info
    this.projects.root(id)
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
    const { out, truncated } = await this.run(
      root,
      [...this.base(root), 'rev-parse', '--verify', '--quiet', ref + '^{commit}'],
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

  private async countRange(root: string, range: string): Promise<number> {
    const { out, truncated } = await this.run(
      root,
      [...this.base(root), 'rev-list', '--count', range],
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

  /** Erstellt im Hauptprozess eine Vorschau, gebunden an Projekt, HEAD und exakten Indexstand. */
  async previewCommit(id: string): Promise<GitCommitPreview> {
    const root = this.projects.root(id)
    await this.inspect(root)
    return this.locked(root, () => this.previewCommitLocked(id, root))
  }

  private async previewCommitLocked(id: string, root: string): Promise<GitCommitPreview> {
    this.clearPreviews(id)
    const snapshot = await this.snapshotIndex(root)
    this.projects.root(id)
    const current = snapshot.status
    if (current.changes.some((change) => change.kind === 'unmerged'))
      throw Error('Ungelöste Konflikte zuerst lösen.')
    const paths = stagedPaths(current)
    if (!paths.length) throw Error('Keine vorgemerkten Änderungen.')
    const head = await this.headOf(root, current)
    const own = this.own.get(id) ?? new Map<string, string>()
    const foreign = paths.filter((path) => own.get(path) !== indexSignature(snapshot.entries, path))
    const ownPaths = paths.filter((path) => !foreign.includes(path))
    const sensitive = sensitiveStaged(current)
    const reference = randomUUID()
    this.previews.set(reference, {
      id,
      root,
      head,
      index: snapshot.fingerprint,
      tree: snapshot.tree,
      paths,
      foreign,
      sensitive,
    })
    return { reference, paths, foreign, sensitive, own: ownPaths }
  }

  /** Committet den bestätigten Baum per CAS und lässt den echten Index unangetastet. */
  async commit(input: GitCommitRequest): Promise<GitCommitResult> {
    const root = this.projects.root(input.id)
    await this.inspect(root)
    return this.locked(root, () => this.commitLocked(input, root))
  }

  private async commitLocked(input: GitCommitRequest, root: string): Promise<GitCommitResult> {
    const state = this.previews.get(input.reference)
    if (!state) throw Error('Bestätigung fehlt oder ist abgelaufen. Neue Vorschau anfordern.')
    const invalidate = (message: string): never => {
      this.previews.delete(input.reference)
      this.clearPreviews(input.id)
      throw Error(message)
    }
    if (state.id !== input.id || state.root !== root)
      invalidate('Bestätigung passt nicht zum Projekt. Neue Vorschau anfordern.')
    let snapshot: IndexSnapshot
    try {
      snapshot = await this.snapshotIndex(root)
      this.projects.root(input.id)
    } catch {
      return invalidate('Index hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.')
    }
    const current = snapshot.status
    if (current.changes.some((change) => change.kind === 'unmerged'))
      return invalidate('Index hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.')
    const head = await this.headOf(root, current)
    if (
      head.ref !== state.head.ref ||
      head.branch !== state.head.branch ||
      head.detached !== state.head.detached ||
      head.commit !== state.head.commit
    )
      return invalidate(
        'Branch oder HEAD hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.',
      )
    if (snapshot.fingerprint !== state.index || snapshot.tree !== state.tree)
      return invalidate('Index hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.')
    const paths = stagedPaths(current)
    if (
      !paths.length ||
      paths.length !== state.paths.length ||
      paths.some((path, index) => path !== state.paths[index])
    )
      return invalidate('Index hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.')
    const own = this.own.get(input.id) ?? new Map<string, string>()
    const foreign = paths.filter((path) => own.get(path) !== indexSignature(snapshot.entries, path))
    const sensitive = sensitiveStaged(current)
    if (
      foreign.length !== state.foreign.length ||
      foreign.some((path, index) => path !== state.foreign[index]) ||
      sensitive.length !== state.sensitive.length ||
      sensitive.some((path, index) => path !== state.sensitive[index])
    )
      return invalidate('Index hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.')
    if (sensitive.length && !input.sensitive)
      throw Error('Sensible Namen bestätigen: ' + sensitive.join(', '))
    if (foreign.length && !input.foreign)
      throw Error('Fremde vorgemerkte Dateien bestätigen: ' + foreign.join(', '))
    const { name, email } = await this.identity(root)
    processes.guard()
    const { out, truncated } = await this.run(
      root,
      [
        ...this.base(root),
        '-c',
        'core.hooksPath=' + nullDevice,
        '-c',
        'commit.gpgsign=false',
        '-c',
        'gc.auto=0',
        '-c',
        'maintenance.auto=false',
        '-c',
        'user.name=' + name,
        '-c',
        'user.email=' + email,
        'commit-tree',
        state.tree,
        ...(state.head.commit ? ['-p', state.head.commit] : []),
        '-m',
        input.message,
      ],
      maxOutput,
      'Commit',
      false,
      'Commit nicht möglich.',
    )
    if (truncated) throw Error('Commit nicht möglich.')
    const commit = decoder.decode(out).trim()
    if (!/^[0-9a-f]{40,64}$/.test(commit)) throw Error('Commit nicht angelegt.')
    const now = await this.statusOf(root)
    this.projects.root(input.id)
    const headNow = await this.headOf(root, now)
    if (
      headNow.ref !== state.head.ref ||
      headNow.branch !== state.head.branch ||
      headNow.detached !== state.head.detached ||
      headNow.commit !== state.head.commit
    )
      return invalidate(
        'Branch oder HEAD hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.',
      )
    const ref = state.head.detached ? 'HEAD' : state.head.ref!
    const old = state.head.commit ?? '0'.repeat(commit.length)
    try {
      await this.run(
        root,
        [
          ...this.base(root),
          '-c',
          'core.hooksPath=' + nullDevice,
          '-c',
          'gc.auto=0',
          'update-ref',
          '--no-deref',
          ref,
          commit,
          old,
        ],
        maxOutput,
        'Commit',
        false,
        'Commit nicht möglich.',
      )
    } catch {
      return invalidate(
        'Branch oder HEAD hat sich geändert. Bestätigung verworfen. Neue Vorschau anfordern.',
      )
    }
    this.projects.root(input.id)
    this.previews.delete(input.reference)
    this.clearPreviews(input.id)
    this.own.delete(input.id)
    const after = await this.statusOf(root)
    this.projects.root(input.id)
    const check = await this.run(
      root,
      [...this.base(root), 'rev-parse', '--verify', ref],
      4096,
      'Commit',
      false,
      'Commit nicht angelegt.',
    )
    if (check.truncated || decoder.decode(check.out).trim() !== commit)
      throw Error('Commit nicht bestätigt.')
    return { status: after, commit, paths: state.paths }
  }

  /** Liest Name und E-Mail aus der Git-Konfiguration des Benutzers, ohne sie zu verändern. */
  private identity(root: string): Promise<{ name: string; email: string }> {
    const executable = this.options.executable ?? gitProgram(this.options.env)
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...this.options.env,
      GIT_TERMINAL_PROMPT: '0',
    }
    const read = (key: string) =>
      new Promise<string | undefined>((resolve) => {
        execFile(
          executable,
          [
            ...(this.options.prefix ?? []),
            '-C',
            root,
            '--no-optional-locks',
            'config',
            '--get',
            key,
          ],
          {
            cwd: root,
            env,
            timeout,
            maxBuffer: 64 * 1024,
            windowsHide: true,
            encoding: 'utf8',
            shell: false,
          },
          (error, stdout) => {
            if (error) return resolve(undefined)
            const value = String(stdout).trim()
            resolve(value || undefined)
          },
        )
      })
    return Promise.all([read('user.name'), read('user.email')]).then(([name, email]) => {
      if (!name || !email || /[\0\r\n]/.test(name + email))
        throw Error('Git-Benutzername oder E-Mail fehlt. user.name und user.email einrichten.')
      return { name, email }
    })
  }

  /** Liefert den Textdiff einer gemeldeten Änderung, ohne externe Helfer oder Textkonverter. */
  async diff(input: GitDiffRequest): Promise<GitDiff> {
    const root = this.projects.root(input.id)
    await this.inspect(root)
    const status = await this.run(root, this.statusArgs(root), maxOutput, 'Git-Status')
    this.projects.root(input.id)
    if (status.truncated) throw Error('Git-Status ist zu groß.')
    const change = parseStatus(decoder.decode(status.out)).changes.find(
      (entry) => entry.path === input.path,
    )
    if (!change) throw Error('Datei ist nicht mehr geändert. Status aktualisieren.')
    const allowed =
      input.side === 'new'
        ? change.kind === 'untracked'
        : input.side === 'index'
          ? (change.kind === 'changed' || change.kind === 'renamed') && change.index !== '.'
          : change.kind !== 'untracked' && change.worktree !== '.'
    if (!allowed) throw Error('Diese Änderungsart gibt es für die Datei nicht.')
    this.requireInside(root, [change.path])
    const paths =
      change.kind === 'renamed' && change.original ? [change.original, change.path] : [change.path]
    const spec = input.side === 'new' ? ['/dev/null', ...paths] : paths
    if (input.side !== 'new') {
      const stat = await this.run(
        root,
        this.diffArgs(root, input.side, spec, true),
        64 * 1024,
        'Diff',
        true,
      )
      if (stat.truncated) throw Error('Diff nicht lesbar.')
      if (
        decoder
          .decode(stat.out)
          .split('\0')
          .some((record) => record.startsWith('-\t'))
      ) {
        this.projects.root(input.id)
        return { path: input.path, side: input.side, text: '', binary: true, truncated: false }
      }
    }
    const patch = await this.run(
      root,
      this.diffArgs(root, input.side, spec, false),
      maxDiff,
      'Diff',
      true,
    )
    this.projects.root(input.id)
    let text = decoder.decode(patch.out)
    if (patch.out.includes(0) || /^Binary files .* differ$/m.test(text))
      return { path: input.path, side: input.side, text: '', binary: true, truncated: false }
    if (patch.truncated) text = text.slice(0, text.lastIndexOf('\n') + 1)
    return { path: input.path, side: input.side, text, binary: false, truncated: patch.truncated }
  }

  /**
   * Ein fremder Projektordner bringt eine eigene Git-Konfiguration mit, und die kann Programme
   * nennen. Lesen bleibt möglich, Schreiben und Netzwerk nur ohne solche Einträge.
   */
  private async inspect(root: string, ...needs: ('writes' | 'network')[]) {
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    const { out, truncated } = await this.run(
      root,
      ['-C', root, 'config', '--list', '--show-scope', '-z'],
      1024 * 1024,
      'Git-Konfiguration',
    )
    if (truncated) throw Error('Git-Konfiguration des Projekts ist zu groß.')
    const config = repositoryConfig(decoder.decode(out))
    this.filters.set(
      root,
      config.filters.flatMap((name) => [
        ...['clean', 'smudge', 'process'].flatMap((key) => ['-c', `filter.${name}.${key}=`]),
        '-c',
        `filter.${name}.required=false`,
      ]),
    )
    if (needs.some((need) => !config[need]))
      throw Error(
        'Die Git-Konfiguration dieses Projekts legt eigene Programme oder Verbindungseinstellungen fest. NEXUS führt sie nicht aus. Diese Aktion im eigenen Terminal ausführen.',
      )
  }

  /** Windows behandelt Ordnerverknüpfungen wie Ordner. Git würde dahinter lesen und schreiben. */
  private requireInside(root: string, paths: string[]) {
    const seen = new Set<string>()
    for (const path of paths)
      for (let dir = dirname(path); dir !== '.' && !seen.has(dir); dir = dirname(dir)) {
        seen.add(dir)
        if (lstatSync(join(root, dir), { throwIfNoEntry: false })?.isSymbolicLink())
          throw Error('Verknüpfte Ordner gesperrt: ' + dir)
      }
  }
  private async requireInsideTarget(root: string, target: string) {
    const { out, truncated } = await this.run(
      root,
      [...this.base(root), 'diff-tree', '-r', '--name-only', '-z', 'HEAD', target, '--'],
      maxOutput,
      'Git-Stand',
    )
    if (truncated) throw Error('Zu viele Änderungen. Diese Aktion im eigenen Terminal ausführen.')
    this.requireInside(root, decoder.decode(out).split('\0').filter(Boolean))
  }

  /** Eigenes Repository im Projektstamm; eine .git-Datei muss im Projekt bleiben. */
  private repository(root: string) {
    const marker = lstatSync(join(root, '.git'), { throwIfNoEntry: false })
    if (!marker || marker.isSymbolicLink()) return false
    if (marker.isDirectory()) {
      this.requireOwnData(root, join(root, '.git'))
      return realpathSync.native(join(root, '.git')) === join(root, '.git')
    }
    if (!marker.isFile()) return false
    const invalid = () =>
      Error('Git-Verweis in .git ist ungültig oder zeigt aus dem Projekt heraus.')
    if (marker.size > 8192) throw invalid()
    try {
      const match = /^gitdir: ([^\r\n]{1,4096})\r?\n?$/.exec(
        readFileSync(join(root, '.git'), 'utf8'),
      )
      if (!match) throw invalid()
      const target = resolve(root, match[1])
      if (target === root || !target.startsWith(root + sep)) throw invalid()
      if (realpathSync.native(target) !== target || !lstatSync(target).isDirectory())
        throw invalid()
      this.requireOwnData(root, target)
    } catch {
      throw invalid()
    }
    return true
  }

  /** `commondir` verlegt Branches, Objekte und Konfiguration, bei Fremden auch nach außen. */
  private requireOwnData(root: string, dir: string) {
    const file = join(dir, 'commondir')
    const entry = lstatSync(file, { throwIfNoEntry: false })
    if (!entry) return
    const target =
      entry.isFile() && entry.size < 8192 ? resolve(dir, readFileSync(file, 'utf8').trim()) : ''
    if (!target.startsWith(root + sep) || realpathSync.native(target) !== target)
      throw Error('Git-Daten dieses Projekts liegen außerhalb des Projektordners.')
  }

  private base(root: string) {
    return [
      '-C',
      root,
      // Sonst könnte core.worktree auf einen anderen Ordner zeigen.
      '--work-tree=' + root,
      '--no-optional-locks',
      '--no-pager',
      '-c',
      'core.fsmonitor=false',
      '-c',
      'core.hooksPath=' + nullDevice,
      '-c',
      'core.quotepath=false',
      '-c',
      'protocol.allow=never',
    ]
  }

  private statusArgs(root: string) {
    return [
      ...this.base(root),
      '-c',
      'status.showUntrackedFiles=all',
      'status',
      '--porcelain=v2',
      '--branch',
      '--untracked-files=all',
      '--ignore-submodules=dirty',
      '-z',
    ]
  }

  private diffArgs(root: string, side: GitDiffSide, paths: string[], stat: boolean) {
    const args = [...this.base(root), 'diff']
    if (side === 'index') args.push('--cached')
    if (side === 'new') args.push('--no-index')
    args.push('--no-ext-diff', '--no-textconv', '--no-color', '--unified=3')
    args.push('--submodule=short', '--ignore-submodules=dirty')
    if (stat) args.push('--numstat', '-z')
    args.push('--', ...paths)
    return args
  }

  private run(
    root: string,
    args: string[],
    max: number,
    label: string,
    difference = false,
    failure = label + ' nicht lesbar.',
    input?: string,
    extraEnv?: NodeJS.ProcessEnv,
    options?: RunOptions,
  ): Promise<Result> {
    const executable = this.options.executable ?? gitProgram(this.options.env)
    const baseEnv = options?.userConfig ? (this.options.env ?? process.env) : this.options.env
    const env: NodeJS.ProcessEnv = {
      ...baseEnv,
      PATH: baseEnv?.PATH ?? process.env.PATH ?? '',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      ...(options?.userConfig ? {} : { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: nullDevice }),
      GIT_CEILING_DIRECTORIES: dirname(root),
      GIT_LITERAL_PATHSPECS: '1',
      GIT_NO_LAZY_FETCH: '1',
      GIT_ALLOW_PROTOCOL: options?.network ? 'https:ssh:file' : 'none',
      NoDefaultCurrentDirectoryInExePath: '1',
      ...(process.platform === 'win32'
        ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec }
        : {}),
      ...extraEnv,
    }
    const maxError = 64 * 1024
    return new Promise<Result>((resolveRun, rejectRun) => {
      const command = [...(this.options.prefix ?? []), ...(this.filters.get(root) ?? []), ...args]
      const settings: SpawnOptions = {
        cwd: root,
        env,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      }
      // Local steps take moments. Cutting them off could leave a half-written working tree.
      const child = options?.network
        ? processes.spawn(executable, command, {
            ...settings,
            detached: process.platform !== 'win32',
          })
        : spawn(executable, command, settings)
      const out: Buffer[] = []
      const err: Buffer[] = []
      let outLength = 0
      let errLength = 0
      let truncated = false
      let timedOut = false
      let done = false
      let exited = false
      let closed = false
      let exitCode: number | null = null
      let exitSignal: NodeJS.Signals | null = null
      let killTimer: NodeJS.Timeout | undefined
      const stop = () => {
        if (child.exitCode !== null || child.signalCode !== null) return
        try {
          child.kill()
        } catch {}
        if (!killTimer) {
          killTimer = setTimeout(() => {
            if (child.exitCode === null && child.signalCode === null) {
              try {
                child.kill('SIGKILL')
              } catch {}
            }
          }, 200)
          killTimer.unref()
        }
      }
      const finish = (action: () => void) => {
        if (done) return
        done = true
        clearTimeout(timer)
        if (killTimer) clearTimeout(killTimer)
        action()
      }
      const settle = () => {
        if (done || !exited || !closed) return
        finish(() => {
          const stdout = Buffer.concat(out)
          const stderr = Buffer.concat(err)
          if (options?.network && processes.since !== null)
            return rejectRun(Error('Durch Notstopp beendet.'))
          if (timedOut) return rejectRun(Error(label + ' dauert zu lange.'))
          if (truncated) return resolveRun({ out: stdout, truncated: true })
          if (exitCode === 0) return resolveRun({ out: stdout, truncated: false })
          if (difference && exitCode === 1 && stdout.length)
            return resolveRun({ out: stdout, truncated: false })
          if (exitSignal) return rejectRun(Error(label + ' dauert zu lange.'))
          const message = decoder.decode(stderr)
          if (/not a git repository/i.test(message))
            return rejectRun(Error('Kein Git-Repository in diesem Projekt.'))
          if (
            /unknown option.*no-overwrite-ignore|unrecognized option.*no-overwrite-ignore/i.test(
              message,
            )
          )
            return rejectRun(
              Error(
                label === 'Fast-forward'
                  ? 'Fast-forward nicht möglich: --no-overwrite-ignore wird von dieser Git-Version nicht unterstützt. Der aktive Stand bleibt erhalten.'
                  : 'Branchwechsel nicht möglich: --no-overwrite-ignore wird von dieser Git-Version nicht unterstützt. Der aktive Stand bleibt erhalten.',
              ),
            )
          if (
            /would be overwritten by checkout|untracked working tree files would be overwritten/i.test(
              message,
            )
          ) {
            if (label === 'Fast-forward' || label === 'Aktualisieren')
              return rejectRun(
                Error(
                  'Fast-forward würde lokale Dateien überschreiben. Dateien sichern oder entfernen. Der aktive Stand bleibt erhalten.',
                ),
              )
            return rejectRun(
              Error(
                'Branchwechsel würde lokale Dateien überschreiben. Dateien sichern oder entfernen. Der aktive Stand bleibt erhalten.',
              ),
            )
          }
          if (/your local changes .* would be overwritten/i.test(message))
            return rejectRun(
              Error(
                'Fast-forward würde lokale Dateien überschreiben. Dateien sichern oder entfernen. Der aktive Stand bleibt erhalten.',
              ),
            )
          if (
            /not possible to fast-forward|diverging branches|need to specify how to reconcile divergent branches/i.test(
              message,
            )
          )
            return rejectRun(
              Error(
                'Branch ist auseinandergelaufen. Keine automatische Zusammenführung. Der lokale Stand bleibt erhalten.',
              ),
            )
          if (
            /could not read (?:username|password)|authentication failed|permission denied \(publickey\)|terminal prompts disabled|access denied|invalid username or password/i.test(
              message,
            )
          )
            return rejectRun(Error('Anmeldung fehlgeschlagen. Zugang im System prüfen.'))
          if (/host key verification failed/i.test(message))
            return rejectRun(Error('SSH-Host nicht bestätigt. Verbindung im System prüfen.'))
          if (
            /could not resolve host|unable to access|connection refused|network is unreachable|connection timed out|operation timed out|failed to connect/i.test(
              message,
            )
          )
            return rejectRun(Error('Remote nicht erreichbar. Verbindung und Adresse prüfen.'))
          if (
            /does not appear to be a git repository|repository .* not found|repository not found/i.test(
              message,
            )
          )
            return rejectRun(Error('Remote nicht gefunden. Adresse prüfen.'))
          if (/couldn't find remote ref|no such remote ref/i.test(message))
            return rejectRun(Error('Branch ist im Remote nicht vorhanden.'))
          if (/already exists/i.test(message)) return rejectRun(Error('Branch existiert bereits.'))
          if (/already used by worktree|already checked out/i.test(message))
            return rejectRun(Error('Branch ist in einem anderen Arbeitsverzeichnis ausgecheckt.'))
          if (/not a valid branch name|not a valid ref name/i.test(message))
            return rejectRun(Error('Ungültiger Branchname.'))
          if (/dubious ownership|safe\.directory/i.test(message))
            return rejectRun(Error('Git verweigert dieses Repository. Besitzer prüfen.'))
          if (/nothing to commit|no changes added to commit/i.test(message))
            return rejectRun(Error('Keine vorgemerkten Änderungen.'))
          if (/please tell me who you are|unable to auto-detect email|empty ident/i.test(message))
            return rejectRun(
              Error('Git-Benutzername oder E-Mail fehlt. user.name und user.email einrichten.'),
            )
          return rejectRun(Error(failure))
        })
      }
      const timer = setTimeout(() => {
        timedOut = true
        stop()
      }, options?.timeoutMs ?? timeout)
      child.stdout?.on('data', (chunk: Buffer) => {
        if (truncated) return
        const remaining = max - outLength
        if (chunk.length > remaining) {
          if (remaining > 0) {
            out.push(chunk.subarray(0, remaining))
            outLength += remaining
          }
          truncated = true
          stop()
          return
        }
        out.push(chunk)
        outLength += chunk.length
      })
      child.stderr?.on('data', (chunk: Buffer) => {
        if (errLength >= maxError) return
        const remaining = maxError - errLength
        const part = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk
        err.push(part)
        errLength += part.length
      })
      child.stdin?.on('error', () => {})
      child.stdout?.on('error', () => {})
      child.stderr?.on('error', () => {})
      child.on('error', (error: NodeJS.ErrnoException) => {
        finish(() => {
          if (error.code === 'ENOENT')
            rejectRun(Error('Git wurde nicht gefunden. Installation prüfen.'))
          else rejectRun(Error(failure))
        })
      })
      child.on('exit', (code, signal) => {
        exited = true
        exitCode = code
        exitSignal = signal
        settle()
      })
      child.on('close', (code, signal) => {
        closed = true
        exitCode = code
        exitSignal = signal
        settle()
      })
      if (input !== undefined) child.stdin?.end(input)
      else child.stdin?.end()
    })
  }
}
