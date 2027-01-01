import { execFile, spawn, type SpawnOptions } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import {
  sensitivePath,
  validBranchName,
  type ConflictAction,
  type ConflictResolution,
  type ConflictResolutionSource,
  type GitBranch,
  type GitBranches,
  type GitBranchRequest,
  type GitBranchResult,
  type GitCommitPreview,
  type GitCommitRequest,
  type GitCommitResult,
  type GitConflict,
  type GitConflictRequest,
  type GitConflictVersion,
  type GitConflictWorktree,
  type GitDiff,
  type GitDiffRequest,
  type GitDiffSide,
  type GitFetchResult,
  type GitIndexDiff,
  type GitPullResult,
  type GitResolvePreview,
  type GitResolvePreviewRequest,
  type GitResolveRequest,
  type GitResolveResult,
  type GitPushPreview,
  type GitPushRequest,
  type GitPushResult,
  type GitStageRequest,
  type GitStageResult,
  type GitStatus,
  type GitSyncInfo,
} from '../shared/project'
import { GitRemote } from './git-remote'
import { processes } from './processes'
import { gitProgram, repositoryConfig } from './git-program'
import type { Projects } from './projects'

const maxOutput = 8 * 1024 * 1024
const maxDiff = 512 * 1024
const maxConflict = 256 * 1024
const timeout = 10000
const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const decoder = new TextDecoder('utf-8')

function samePath(a: string, b: string) {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function decodeConflict(bytes: Buffer, truncated: boolean) {
  if (bytes.includes(0)) return { binary: true, text: '' }
  try {
    return {
      binary: false,
      text: new TextDecoder('utf-8', { fatal: !truncated, ignoreBOM: true }).decode(bytes),
    }
  } catch {
    return { binary: true, text: '' }
  }
}

function readPrefix(target: string, limit: number) {
  const fd = openSync(target, 'r')
  try {
    const stat = fstatSync(fd, { bigint: true })
    if (!stat.isFile()) throw Error('Nur einzelne Dateien können gelesen werden.')
    const size = Number(stat.size)
    const length = Math.min(size, limit)
    const buffer = Buffer.alloc(length)
    let offset = 0
    while (offset < length) {
      const read = readSync(fd, buffer, offset, length - offset, offset)
      if (read <= 0) break
      offset += read
    }
    return { bytes: buffer.subarray(0, offset), size, truncated: size > limit }
  } finally {
    closeSync(fd)
  }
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

type StageEntry = { mode: string; oid: string }

type ConflictState = {
  status: GitStatus
  code: string
  stages: Map<number, StageEntry>
  worktree: { present: boolean; special: boolean; version: string | null; size: number; target: string }
  signature: string
}

type ConflictPreviewState = {
  id: string
  root: string
  path: string
  signature: string
  resolution: ConflictResolution
  action: ConflictAction
  source: ConflictResolutionSource
  digest: string | null
}

export class Git {
  private own = new Map<string, Map<string, string>>()
  private previews = new Map<string, PreviewState>()
  private conflictPreviews = new Map<string, ConflictPreviewState>()
  private filters = new Map<string, string[]>()
  private locks = new Map<string, Promise<void>>()
  private remote: GitRemote
  constructor(
    private projects: Projects,
    private options: Options = {},
  ) {
    this.remote = new GitRemote({
      project: (id) => this.projects.root(id),
      inspect: (root, ...needs) => this.inspect(root, ...needs),
      requireInsideTarget: (root, target) => this.requireInsideTarget(root, target),
      base: (root) => this.base(root),
      run: (root, args, max, label, difference, failure, input, extraEnv, options) =>
        this.run(root, args, max, label, difference, failure, input, extraEnv, options),
      statusOf: (root) => this.statusOf(root),
      locked: (root, work) => this.locked(root, work),
      forget: (id) => {
        this.clearPreviews(id)
        this.clearConflictPreviews(id)
        this.own.delete(id)
      },
    })
  }

  /** One write per project at a time. Worktree actions share this lock. */
  async locked<T>(root: string, work: () => Promise<T>): Promise<T> {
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
    this.remote.clear(id)
  }

  private clearConflictPreviews(id: string) {
    for (const [reference, state] of this.conflictPreviews)
      if (state.id === id) this.conflictPreviews.delete(reference)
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
    this.clearConflictPreviews(input.id)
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
    this.clearConflictPreviews(input.id)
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
  syncInfo(id: string): Promise<GitSyncInfo> {
    return this.remote.syncInfo(id)
  }

  /** Ruft vom konfigurierten Remote ab. Arbeitsbaum und Index bleiben unverändert. */
  fetch(id: string): Promise<GitFetchResult> {
    return this.remote.fetch(id)
  }

  /** Holt den Remote-Stand und übernimmt nur einen sauberen Fast-forward. */
  pull(id: string): Promise<GitPullResult> {
    return this.remote.pull(id)
  }

  /** Erstellt eine an Projekt, Branch, HEAD, Remote und ausgehende Commits gebundene Push-Vorschau. */
  previewPush(id: string): Promise<GitPushPreview> {
    return this.remote.previewPush(id)
  }

  /** Pusht nur bestätigte Commits ohne Zwang und vergleicht die Remote-Commit-ID. */
  push(input: GitPushRequest): Promise<GitPushResult> {
    return this.remote.push(input)
  }

  /** Zeigt Basis-, lokale, fremde und Arbeitsstandsfassung eines Konflikts getrennt. */
  async conflict(input: GitConflictRequest): Promise<GitConflict> {
    const root = this.projects.root(input.id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    const state = await this.conflictState(input.id, root, input.path)
    const version = async (stage: number): Promise<GitConflictVersion> => {
      const entry = state.stages.get(stage)
      if (!entry)
        return { present: false, oid: null, size: 0, binary: false, text: '', truncated: false }
      const blob = await this.readBlob(input.id, root, entry.oid)
      const decoded = decodeConflict(blob.bytes, blob.truncated)
      return {
        present: true,
        oid: entry.oid,
        size: blob.size,
        binary: decoded.binary,
        text: decoded.text,
        truncated: blob.truncated,
      }
    }
    const base = await version(1)
    const local = await version(2)
    const remote = await version(3)
    let worktree: GitConflictWorktree = {
      present: state.worktree.present,
      special: state.worktree.special,
      size: state.worktree.size,
      binary: false,
      text: '',
      truncated: false,
      version: state.worktree.version,
    }
    if (state.worktree.present && !state.worktree.special) {
      const prefix = readPrefix(state.worktree.target, maxConflict)
      const decoded = decodeConflict(prefix.bytes, prefix.truncated)
      worktree = {
        ...worktree,
        size: prefix.size,
        binary: decoded.binary,
        text: decoded.text,
        truncated: prefix.truncated,
      }
    }
    this.projects.root(input.id)
    return { path: input.path, code: state.code, base, local, remote, worktree }
  }

  private async conflictState(id: string, root: string, path: string): Promise<ConflictState> {
    const status = await this.statusOf(root)
    this.projects.root(id)
    const change = status.changes.find((item) => item.kind === 'unmerged' && item.path === path)
    if (!change) throw Error('Kein offener Konflikt für diese Datei.')
    const entries = await this.indexEntries(root)
    this.projects.root(id)
    const stages = new Map<number, StageEntry>()
    for (const meta of entries.get(path) ?? []) {
      const match = /^([0-7]{6}) ([0-9a-f]{40,64}) ([0-3])$/.exec(meta)
      if (!match) throw Error('Git-Ausgabe unverständlich.')
      const stage = Number(match[3])
      if (stage > 0) stages.set(stage, { mode: match[1], oid: match[2] })
    }
    if (!stages.size) throw Error('Kein offener Konflikt für diese Datei.')
    const worktree = this.worktreeVersion(root, path)
    const code = change.index + change.worktree
    const stagePart = Array.from(stages.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([stage, entry]) => `${stage}:${entry.mode}:${entry.oid}`)
    const worktreePart = worktree.special ? 'special' : (worktree.version ?? 'missing')
    return {
      status,
      code,
      stages,
      worktree,
      signature: [code, ...stagePart, 'worktree:' + worktreePart].join('|'),
    }
  }

  private worktreeVersion(
    root: string,
    path: string,
  ): { present: boolean; special: boolean; version: string | null; size: number; target: string } {
    if (!path || path.length > 4096 || path.includes('\0')) throw Error('Pfad nicht zugelassen.')
    const parts = path.split('/')
    if (
      parts.some(
        (part) =>
          !part ||
          part === '.' ||
          part === '..' ||
          part.includes('\\') ||
          /[\x00-\x1f\x7f]/.test(part),
      )
    )
      throw Error('Pfad nicht zugelassen.')
    let current = root
    for (let index = 0; index < parts.length; index++) {
      current = join(current, parts[index])
      if (resolve(current) !== current || !current.startsWith(root + sep))
        throw Error('Pfad nicht zugelassen.')
      const entry = lstatSync(current, { throwIfNoEntry: false })
      if (!entry) {
        if (index < parts.length - 1) throw Error('Pfad nicht zugelassen.')
        return { present: false, special: false, version: null, size: 0, target: current }
      }
      if (entry.isSymbolicLink()) {
        if (index < parts.length - 1) throw Error('Pfad nicht zugelassen.')
        return { present: true, special: true, version: null, size: 0, target: current }
      }
      if (index < parts.length - 1) {
        if (!entry.isDirectory()) throw Error('Pfad nicht zugelassen.')
        continue
      }
      if (!entry.isFile() || entry.nlink !== 1)
        return { present: true, special: true, version: null, size: 0, target: current }
      const hash = createHash('sha256')
      const fd = openSync(current, 'r')
      try {
        const stat = fstatSync(fd, { bigint: true })
        if (!stat.isFile() || stat.nlink !== 1n || Number(stat.size) !== entry.size)
          throw Error('Datei ändert sich während der Prüfung.')
        const buffer = Buffer.alloc(64 * 1024)
        let total = 0
        for (;;) {
          const read = readSync(fd, buffer, 0, buffer.length, null)
          if (read <= 0) break
          hash.update(buffer.subarray(0, read))
          total += read
        }
        if (total !== entry.size) throw Error('Datei ändert sich während der Prüfung.')
        return {
          present: true,
          special: false,
          version: hash.digest('hex'),
          size: total,
          target: current,
        }
      } finally {
        closeSync(fd)
      }
    }
    throw Error('Pfad nicht zugelassen.')
  }

  private async readBlob(id: string, root: string, oid: string) {
    const sizeRun = await this.run(
      root,
      [...this.base(root), 'cat-file', '-s', oid],
      4096,
      'Konflikt',
      false,
      'Konflikt nicht lesbar.',
    )
    this.projects.root(id)
    if (sizeRun.truncated) throw Error('Konflikt nicht lesbar.')
    const sizeText = decoder.decode(sizeRun.out).trim()
    if (!/^\d+$/.test(sizeText)) throw Error('Git-Ausgabe unverständlich.')
    const size = Number(sizeText)
    const truncated = size > maxConflict
    const { out, truncated: cut } = await this.run(
      root,
      [...this.base(root), 'cat-file', 'blob', oid],
      truncated ? maxConflict : size + 16,
      'Konflikt',
      false,
      'Konflikt nicht lesbar.',
    )
    this.projects.root(id)
    return { bytes: out, size, truncated: truncated || cut }
  }

  private async resolutionData(
    id: string,
    root: string,
    stages: Map<number, StageEntry>,
    resolution: ConflictResolution,
  ): Promise<{
    action: ConflictAction
    source: ConflictResolutionSource
    bytes: Buffer | null
    mode: number
  }> {
    if (resolution.type === 'delete')
      return { action: 'delete', source: 'delete', bytes: null, mode: 0o644 }
    if (resolution.type === 'text') {
      const bytes = Buffer.from(resolution.text, 'utf8')
      if (
        resolution.text.includes('\0') ||
        bytes.length > maxConflict ||
        bytes.toString('utf8') !== resolution.text
      )
        throw Error('Kein gültiger Text oder zu groß (Grenze 256 KiB).')
      return { action: 'write', source: 'text', bytes, mode: 0o644 }
    }
    const entry = stages.get(resolution.side === 'local' ? 2 : 3)
    if (!entry) return { action: 'delete', source: resolution.side, bytes: null, mode: 0o644 }
    if (entry.mode !== '100644' && entry.mode !== '100755')
      throw Error('Nur einzelne Text- oder Binärdateien können übernommen werden.')
    const blob = await this.readBlob(id, root, entry.oid)
    if (blob.truncated || blob.bytes.length !== blob.size)
      throw Error('Datei ist für die Auflösung zu groß (Grenze 256 KiB).')
    return {
      action: 'write',
      source: resolution.side,
      bytes: blob.bytes,
      mode: entry.mode === '100755' ? 0o755 : 0o644,
    }
  }

  /** Prüft eine manuelle Auflösung und bindet sie an den aktuellen Konfliktstand. */
  async previewResolve(input: GitResolvePreviewRequest): Promise<GitResolvePreview> {
    const root = this.projects.root(input.id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    return this.locked(root, () => this.previewResolveLocked(input, root))
  }

  private async previewResolveLocked(
    input: GitResolvePreviewRequest,
    root: string,
  ): Promise<GitResolvePreview> {
    this.clearConflictPreviews(input.id)
    if (sensitivePath(input.path))
      throw Error('Sensible Namen bleiben für die Auflösung gesperrt.')
    const state = await this.conflictState(input.id, root, input.path)
    const data = await this.resolutionData(input.id, root, state.stages, input.resolution)
    this.projects.root(input.id)
    const digest = data.bytes ? createHash('sha256').update(data.bytes).digest('hex') : null
    const decoded = data.bytes ? decodeConflict(data.bytes, false) : { binary: false, text: '' }
    const reference = randomUUID()
    this.conflictPreviews.set(reference, {
      id: input.id,
      root,
      path: input.path,
      signature: state.signature,
      resolution: input.resolution,
      action: data.action,
      source: data.source,
      digest,
    })
    return {
      reference,
      path: input.path,
      action: data.action,
      source: data.source,
      size: data.bytes?.length ?? 0,
      binary: decoded.binary,
      text: decoded.text,
      truncated: false,
      version: digest,
    }
  }

  /** Schreibt die bestätigte Auflösung, prüft den Stand erneut und merkt sie vor. */
  async resolve(input: GitResolveRequest): Promise<GitResolveResult> {
    const root = this.projects.root(input.id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    return this.locked(root, () => this.resolveLocked(input, root))
  }

  private async resolveLocked(input: GitResolveRequest, root: string): Promise<GitResolveResult> {
    const state = this.conflictPreviews.get(input.reference)
    if (!state) throw Error('Bestätigung fehlt oder ist abgelaufen. Auflösung erneut prüfen.')
    const invalidate = (message: string): never => {
      this.conflictPreviews.delete(input.reference)
      this.clearConflictPreviews(input.id)
      throw Error(message)
    }
    if (state.id !== input.id || state.root !== root || state.path !== input.path)
      invalidate('Bestätigung passt nicht zu Projekt oder Datei. Auflösung erneut prüfen.')
    if (sensitivePath(input.path))
      invalidate('Sensible Namen bleiben für die Auflösung gesperrt.')
    let current: ConflictState
    try {
      current = await this.conflictState(input.id, root, input.path)
    } catch (error) {
      this.conflictPreviews.delete(input.reference)
      this.clearConflictPreviews(input.id)
      if (error instanceof Error && /Kein offener Konflikt/.test(error.message))
        throw Error('Konflikt hat sich geändert. Auflösung erneut prüfen.')
      throw error
    }
    if (current.signature !== state.signature)
      return invalidate('Konflikt oder Datei hat sich geändert. Auflösung erneut prüfen.')
    const data = await this.resolutionData(input.id, root, current.stages, state.resolution)
    this.projects.root(input.id)
    const digest = data.bytes ? createHash('sha256').update(data.bytes).digest('hex') : null
    if (data.action !== state.action || data.source !== state.source || digest !== state.digest)
      return invalidate('Auflösung hat sich geändert. Auflösung erneut prüfen.')
    this.conflictPreviews.delete(input.reference)
    this.clearConflictPreviews(input.id)
    const info = this.worktreeVersion(root, input.path)
    const target = info.target
    if (data.action === 'delete') {
      if (info.present) {
        if (info.special) throw Error('Sonderdateien können nicht gelöscht werden.')
        const check = this.worktreeVersion(root, input.path)
        if (
          check.present !== current.worktree.present ||
          check.special !== current.worktree.special ||
          check.version !== current.worktree.version
        )
          invalidate('Datei hat sich geändert. Auflösung erneut prüfen.')
        unlinkSync(target)
      }
    } else {
      const bytes = data.bytes!
      let mode = data.mode
      if (info.present) {
        if (info.special) throw Error('Sonderdateien können nicht ersetzt werden.')
        const stat = lstatSync(target)
        if (stat.mode & 0o7000) throw Error('Datei hat besondere Rechte und bleibt gesperrt.')
        if (!(stat.mode & 0o222)) throw Error('Datei ist schreibgeschützt.')
        mode = stat.mode & 0o777
      }
      const tmp = join(dirname(target), '.nexus-' + randomUUID())
      const fd = openSync(tmp, 'wx', 0o600)
      try {
        try {
          writeFileSync(fd, bytes)
        } finally {
          closeSync(fd)
        }
        chmodSync(tmp, mode)
        const check = this.worktreeVersion(root, input.path)
        if (
          check.present !== current.worktree.present ||
          check.special !== current.worktree.special ||
          check.version !== current.worktree.version
        )
          invalidate('Datei hat sich geändert. Auflösung erneut prüfen.')
        renameSync(tmp, target)
      } catch (error) {
        try {
          unlinkSync(tmp)
        } catch {}
        throw error
      }
    }
    const written = this.worktreeVersion(root, input.path)
    if (
      data.action === 'delete'
        ? written.present
        : written.special || written.version !== state.digest
    )
      throw Error('Auflösung nicht bestätigt. Datei erneut prüfen.')
    await this.run(
      root,
      [...this.base(root), 'add', '-A', '--', input.path],
      maxOutput,
      'Konflikt',
      false,
      'Konflikt konnte nicht vorgemerkt werden. Der Arbeitsstand bleibt erhalten.',
    )
    this.projects.root(input.id)
    const after = await this.statusOf(root)
    this.projects.root(input.id)
    if (after.changes.some((change) => change.kind === 'unmerged' && change.path === input.path))
      throw Error('Konflikt nicht aufgelöst. Status prüfen.')
    const afterEntries = await this.indexEntries(root)
    this.projects.root(input.id)
    const remaining = afterEntries.get(input.path) ?? []
    if (data.action === 'delete') {
      if (remaining.length) throw Error('Löschung nicht vorgemerkt. Status prüfen.')
    } else if (
      remaining.length !== 1 ||
      !/^[0-7]{6} [0-9a-f]{40,64} 0$/.test(remaining[0])
    )
      throw Error('Auflösung nicht vorgemerkt. Status prüfen.')
    const own = new Map(this.own.get(input.id) ?? [])
    own.set(
      input.path,
      data.action === 'delete' ? noneEntry : indexSignature(afterEntries, input.path),
    )
    this.own.set(input.id, own)
    this.clearPreviews(input.id)
    return { status: after, path: input.path, action: data.action }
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
    this.clearConflictPreviews(input.id)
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
          if (/non-fast-forward|fetch first|\[rejected\]/i.test(message))
            return rejectRun(
              Error(
                label === 'Push'
                  ? 'Push abgewiesen: Remote hat neuere Commits. Zuerst abrufen. Der lokale Commit bleibt erhalten.'
                  : failure,
              ),
            )
          if (
            /\[remote rejected\]|remote: error:|hook declined|protected branch|remote unpack failed|unpacker error/i.test(
              message,
            )
          )
            return rejectRun(
              Error(
                label === 'Push'
                  ? 'Push vom Remote abgewiesen. Der lokale Commit bleibt erhalten.'
                  : failure,
              ),
            )
          if (/failed to push some refs/i.test(message))
            return rejectRun(
              Error(
                label === 'Push' ? 'Push abgewiesen. Der lokale Commit bleibt erhalten.' : failure,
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
