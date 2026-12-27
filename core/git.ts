import { execFile } from 'node:child_process'
import { lstatSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { GitStatus } from '../shared/project'
import type { Projects } from './projects'

const maxOutput = 8 * 1024 * 1024
const timeout = 10000
const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'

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

export class Git {
  constructor(
    private projects: Projects,
    private options: Options = {},
  ) {}

  async status(id: string): Promise<GitStatus> {
    const root = this.projects.root(id)
    const marker = lstatSync(join(root, '.git'), { throwIfNoEntry: false })
    if (!marker || marker.isSymbolicLink() || !(marker.isDirectory() || marker.isFile()))
      throw Error('Kein Git-Repository in diesem Projekt.')
    return parseStatus(new TextDecoder('utf-8').decode(await this.run(root)))
  }

  private run(root: string): Promise<Buffer> {
    const executable = this.options.executable ?? 'git'
    const env: NodeJS.ProcessEnv = {
      ...this.options.env,
      PATH: this.options.env?.PATH ?? process.env.PATH ?? '',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: nullDevice,
      GIT_CEILING_DIRECTORIES: dirname(root),
      ...(process.platform === 'win32'
        ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec }
        : {}),
    }
    const args = [
      '-C',
      root,
      '--no-optional-locks',
      '-c',
      'core.fsmonitor=false',
      '-c',
      'core.quotepath=false',
      '-c',
      'protocol.allow=never',
      '-c',
      'status.showUntrackedFiles=all',
      'status',
      '--porcelain=v2',
      '--branch',
      '--untracked-files=all',
      '-z',
    ]
    return new Promise<Buffer>((resolve, reject) => {
      execFile(
        executable,
        args,
        {
          cwd: root,
          env,
          timeout,
          maxBuffer: maxOutput,
          windowsHide: true,
          encoding: 'buffer',
          shell: false,
        },
        (error, stdout, stderr) => {
          if (!error) return resolve(stdout)
          const code = (error as NodeJS.ErrnoException).code
          const text = new TextDecoder('utf-8').decode(stderr)
          if (code === 'ENOENT')
            return reject(Error('Git wurde nicht gefunden. Installation prüfen.'))
          if (error.killed || error.signal)
            return reject(Error('Git-Status dauert zu lange.'))
          if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
            return reject(Error('Git-Status ist zu groß.'))
          if (/not a git repository/i.test(text))
            return reject(Error('Kein Git-Repository in diesem Projekt.'))
          if (/dubious ownership|safe\.directory/i.test(text))
            return reject(Error('Git verweigert dieses Repository. Besitzer prüfen.'))
          return reject(Error('Git-Status nicht lesbar.'))
        },
      )
    })
  }
}
