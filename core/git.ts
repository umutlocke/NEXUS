import { execFile } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import type { GitDiff, GitDiffRequest, GitDiffSide, GitStatus } from '../shared/project'
import type { Projects } from './projects'

const maxOutput = 8 * 1024 * 1024
const maxDiff = 512 * 1024
const timeout = 10000
const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const decoder = new TextDecoder('utf-8')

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

type Options = { executable?: string; env?: NodeJS.ProcessEnv }
type Result = { out: Buffer; truncated: boolean }

export class Git {
  constructor(
    private projects: Projects,
    private options: Options = {},
  ) {}

  async status(id: string): Promise<GitStatus> {
    const root = this.projects.root(id)
    if (!this.repository(root)) throw Error('Kein Git-Repository in diesem Projekt.')
    const { out, truncated } = await this.run(root, this.statusArgs(root), maxOutput, 'Git-Status')
    this.projects.root(id)
    if (truncated) throw Error('Git-Status ist zu groß.')
    return parseStatus(decoder.decode(out))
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
      if (realpathSync.native(target) !== target || !lstatSync(target).isDirectory()) throw invalid()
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
        args,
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
          if (error.killed || error.signal)
            return reject(Error(label + ' dauert zu lange.'))
          if (/not a git repository/i.test(message))
            return reject(Error('Kein Git-Repository in diesem Projekt.'))
          if (/dubious ownership|safe\.directory/i.test(message))
            return reject(Error('Git verweigert dieses Repository. Besitzer prüfen.'))
          return reject(Error(label + ' nicht lesbar.'))
        },
      )
    })
  }
}
