import { execFile } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import {
  sensitivePath,
  validBranchName,
  type GitBranch,
  type GitBranches,
  type GitBranchRequest,
  type GitBranchResult,
  type GitCommitRequest,
  type GitCommitResult,
  type GitDiff,
  type GitDiffRequest,
  type GitDiffSide,
  type GitIndexDiff,
  type GitStageRequest,
  type GitStageResult,
  type GitStatus,
} from '../shared/project'
import type { Projects } from './projects'

const maxOutput = 8 * 1024 * 1024
const maxDiff = 512 * 1024
const timeout = 10000
const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const decoder = new TextDecoder('utf-8')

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
    const [name, commit, upstream] = parts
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

const stagedPaths = (status: GitStatus) =>
  Array.from(
    new Set(
      status.changes
        .filter(
          (change) =>
            (change.kind === 'changed' || change.kind === 'renamed') && change.index !== '.',
        )
        .map((change) => change.path),
    ),
  ).sort()

export class Git {
  private own = new Map<string, Set<string>>()
  constructor(
    private projects: Projects,
    private options: Options = {},
  ) {}

  private async statusOf(root: string): Promise<GitStatus> {
    const { out, truncated } = await this.run(root, this.statusArgs(root), maxOutput, 'Git-Status')
    if (truncated) throw Error('Git-Status ist zu groß.')
    return parseStatus(decoder.decode(out))
  }

  async status(id: string): Promise<GitStatus> {
    const root = this.projects.root(id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    const status = await this.statusOf(root)
    this.projects.root(id)
    return status
  }

  /** Merkt nur Pfade aus dem aktuellen Arbeitsbaum oder neuen Dateien vor und vergleicht den Index. */
  async stage(input: GitStageRequest): Promise<GitStageResult> {
    const root = this.projects.root(input.id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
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
    const afterPaths = stagedPaths(after)
    const selected = new Set(input.paths)
    const own = new Set([...afterPaths.filter((path) => selected.has(path))])
    for (const path of this.own.get(input.id) ?? []) if (afterPaths.includes(path)) own.add(path)
    this.own.set(input.id, own)
    const beforeSet = new Set(before)
    const afterSet = new Set(afterPaths)
    const index: GitIndexDiff = {
      before,
      after: afterPaths,
      added: afterPaths.filter((path) => !beforeSet.has(path)),
      removed: before.filter((path) => !afterSet.has(path)),
      foreign: afterPaths.filter((path) => !own.has(path)),
      sensitive: afterPaths.filter(sensitivePath),
    }
    return { status: after, index }
  }

  /** Listet lokale Branches ohne Änderungen an Dateien, Index oder Konfiguration. */
  async branches(id: string): Promise<GitBranches> {
    const root = this.projects.root(id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    const status = await this.statusOf(root)
    this.projects.root(id)
    const list = await this.branchList(root, status)
    this.projects.root(id)
    return list
  }

  /** Legt einen lokalen Branch am aktuellen HEAD an, ohne zu wechseln oder Dateien zu ändern. */
  async createBranch(input: GitBranchRequest): Promise<GitBranchResult> {
    const root = this.projects.root(input.id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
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
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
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
        '--format=%(refname:short)%00%(objectname)%00%(upstream:short)',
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

  /** Committet nur die exakt bestätigte Indexliste; Hooks und Signaturprogramme bleiben aus. */
  async commit(input: GitCommitRequest): Promise<GitCommitResult> {
    const root = this.projects.root(input.id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    const current = await this.statusOf(root)
    this.projects.root(input.id)
    if (current.changes.some((change) => change.kind === 'unmerged'))
      throw Error('Ungelöste Konflikte zuerst lösen.')
    const staged = stagedPaths(current)
    if (!staged.length) throw Error('Keine vorgemerkten Änderungen.')
    const confirmed = [...input.paths].sort()
    if (
      confirmed.length !== staged.length ||
      confirmed.some((path, index) => path !== staged[index])
    )
      throw Error('Index hat sich geändert. Status aktualisieren und Liste erneut bestätigen.')
    const sensitive = staged.filter(sensitivePath)
    if (sensitive.length && !input.sensitive)
      throw Error('Sensible Namen bestätigen: ' + sensitive.join(', '))
    const own = this.own.get(input.id) ?? new Set<string>()
    const foreign = staged.filter((path) => !own.has(path))
    if (foreign.length && !input.foreign)
      throw Error('Fremde vorgemerkte Dateien bestätigen: ' + foreign.join(', '))
    const { name, email } = await this.identity(root)
    await this.run(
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
        'commit',
        '--no-verify',
        '-m',
        input.message,
      ],
      maxOutput,
      'Commit',
      false,
      'Commit nicht möglich.',
    )
    this.projects.root(input.id)
    const after = await this.statusOf(root)
    this.projects.root(input.id)
    if (!after.commit || after.commit === current.commit) throw Error('Commit nicht angelegt.')
    this.own.delete(input.id)
    return { status: after, commit: after.commit, paths: staged }
  }

  /** Liest Name und E-Mail aus der Git-Konfiguration des Benutzers, ohne sie zu verändern. */
  private identity(root: string): Promise<{ name: string; email: string }> {
    const executable = this.options.executable ?? 'git'
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...this.options.env,
      GIT_TERMINAL_PROMPT: '0',
    }
    const read = (key: string) =>
      new Promise<string | undefined>((resolve) => {
        execFile(
          executable,
          [...(this.options.prefix ?? []), '-C', root, '--no-optional-locks', 'config', '--get', key],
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
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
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

  /** Eigenes Repository im Projektstamm; eine .git-Datei muss im Projekt bleiben. */
  private repository(root: string) {
    const marker = lstatSync(join(root, '.git'), { throwIfNoEntry: false })
    if (!marker || marker.isSymbolicLink()) return false
    if (marker.isDirectory()) return realpathSync.native(join(root, '.git')) === join(root, '.git')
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
    } catch {
      throw invalid()
    }
    return true
  }

  private base(root: string) {
    return [
      '-C',
      root,
      '--no-optional-locks',
      '--no-pager',
      '-c',
      'core.fsmonitor=false',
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
      '-z',
    ]
  }

  private diffArgs(root: string, side: GitDiffSide, paths: string[], stat: boolean) {
    const args = [...this.base(root), 'diff']
    if (side === 'index') args.push('--cached')
    if (side === 'new') args.push('--no-index')
    args.push('--no-ext-diff', '--no-textconv', '--no-color', '--unified=3')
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
  ): Promise<Result> {
    const executable = this.options.executable ?? 'git'
    const env: NodeJS.ProcessEnv = {
      ...this.options.env,
      PATH: this.options.env?.PATH ?? process.env.PATH ?? '',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: nullDevice,
      GIT_CEILING_DIRECTORIES: dirname(root),
      GIT_LITERAL_PATHSPECS: '1',
      ...(process.platform === 'win32'
        ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec }
        : {}),
    }
    return new Promise<Result>((resolve, reject) => {
      execFile(
        executable,
        [...(this.options.prefix ?? []), ...args],
        {
          cwd: root,
          env,
          timeout,
          maxBuffer: max,
          windowsHide: true,
          encoding: 'buffer',
          shell: false,
        },
        (error, stdout, stderr) => {
          if (!error) return resolve({ out: stdout, truncated: false })
          const code: unknown = (error as NodeJS.ErrnoException).code
          const message = decoder.decode(stderr)
          if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
            return resolve({ out: stdout, truncated: true })
          if (difference && code === 1 && stdout.length)
            return resolve({ out: stdout, truncated: false })
          if (code === 'ENOENT')
            return reject(Error('Git wurde nicht gefunden. Installation prüfen.'))
          if (error.killed || error.signal) return reject(Error(label + ' dauert zu lange.'))
          if (/not a git repository/i.test(message))
            return reject(Error('Kein Git-Repository in diesem Projekt.'))
          if (/unknown option.*no-overwrite-ignore|unrecognized option.*no-overwrite-ignore/i.test(message))
            return reject(
              Error(
                'Branchwechsel nicht möglich: --no-overwrite-ignore wird von dieser Git-Version nicht unterstützt. Der aktive Stand bleibt erhalten.',
              ),
            )
          if (/would be overwritten by checkout|untracked working tree files would be overwritten/i.test(message))
            return reject(
              Error(
                'Branchwechsel würde lokale Dateien überschreiben. Dateien sichern oder entfernen. Der aktive Stand bleibt erhalten.',
              ),
            )
          if (/already exists/i.test(message)) return reject(Error('Branch existiert bereits.'))
          if (/already used by worktree|already checked out/i.test(message))
            return reject(Error('Branch ist in einem anderen Arbeitsverzeichnis ausgecheckt.'))
          if (/not a valid branch name|not a valid ref name/i.test(message))
            return reject(Error('Ungültiger Branchname.'))
          if (/dubious ownership|safe\.directory/i.test(message))
            return reject(Error('Git verweigert dieses Repository. Besitzer prüfen.'))
          if (/nothing to commit|no changes added to commit/i.test(message))
            return reject(Error('Keine vorgemerkten Änderungen.'))
          if (/please tell me who you are|unable to auto-detect email|empty ident/i.test(message))
            return reject(
              Error('Git-Benutzername oder E-Mail fehlt. user.name und user.email einrichten.'),
            )
          return reject(Error(failure))
        },
      )
    })
  }
}
