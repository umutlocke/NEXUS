import type { IPty } from 'node-pty'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { posix, win32 } from 'node:path'
import type { TerminalAction, TerminalEvent } from '../shared/api'
import {
  MAX_TERMINAL_SESSIONS,
  type ShellInfo,
  type ShellKind,
  type TerminalOptions,
} from '../shared/terminal'

export type Shell = { name: string; kind: ShellKind; file: string; args: string[] }
export type ShellProbe = {
  platform?: NodeJS.Platform
  env?: NodeJS.ProcessEnv
  exists?: (file: string) => boolean
}
type PtyOptions = {
  name: string
  cwd: string
  env: NodeJS.ProcessEnv
  cols: number
  rows: number
}
type PtySpawn = (file: string, args: string[], options: PtyOptions) => IPty
export type TerminalDeps = ShellProbe & {
  spawn?: PtySpawn
  wsl?: (file: string) => Promise<boolean>
  resolveProject?: (id: string) => string
}

/** Windows ships wsl.exe without a distribution. It then reports an error instead of a name. */
function wslUsable(file: string) {
  return new Promise<boolean>((resolve) => {
    execFile(file, ['--list', '--quiet'], { windowsHide: true, timeout: 3000 }, (error, output) => {
      const text = String(output).replace(/\u0000/g, '')
      resolve(!error && !!text.trim() && !/no installed distributions/i.test(text))
    })
  })
}
const wslFile = (env: NodeJS.ProcessEnv) =>
  win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'wsl.exe')

export function detectShells(probe: ShellProbe = {}): Shell[] {
  const platform = probe.platform ?? process.platform
  const env = probe.env ?? process.env
  const has = probe.exists ?? existsSync
  const result: Shell[] = []
  const add = (name: string, kind: ShellKind, files: Array<string | undefined>, args: string[]) => {
    const file = [...new Set(files.filter((item): item is string => !!item))].find(has)
    if (file) result.push({ name, kind, file, args })
  }
  if (platform === 'win32') {
    const join = win32.join
    const system = join(env.SystemRoot || 'C:\\Windows', 'System32')
    const programFiles = [
      ...new Set(
        [env.ProgramFiles, env.ProgramW6432, 'C:\\Program Files'].filter(
          (dir): dir is string => !!dir,
        ),
      ),
    ]
    add(
      'PowerShell',
      'powershell',
      programFiles.map((dir) => join(dir, 'PowerShell', '7', 'pwsh.exe')),
      ['-NoLogo', '-NoProfile'],
    )
    add(
      'Windows PowerShell',
      'windows-powershell',
      [join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe')],
      ['-NoLogo', '-NoProfile'],
    )
    add('CMD', 'cmd', [join(system, 'cmd.exe')], ['/d'])
    const git = join(env.ProgramFiles || 'C:\\Program Files', 'Git', 'bin', 'bash.exe')
    const gitX86 = env['ProgramFiles(x86)']
      ? join(env['ProgramFiles(x86)'], 'Git', 'bin', 'bash.exe')
      : undefined
    const gitLocal = env.LOCALAPPDATA
      ? join(env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe')
      : undefined
    add('Git Bash', 'git-bash', [git, gitX86, gitLocal], ['--noprofile', '--norc', '-i'])
    return result
  }
  add('Zsh', 'zsh', ['/bin/zsh'], ['-f'])
  add(
    'Bash',
    'bash',
    ['/bin/bash', '/usr/bin/bash', '/opt/homebrew/bin/bash', '/usr/local/bin/bash'],
    ['--noprofile', '--norc', '-i'],
  )
  add(
    'Fish',
    'fish',
    ['/opt/homebrew/bin/fish', '/usr/local/bin/fish', '/usr/bin/fish', '/bin/fish'],
    ['--no-config', '-i'],
  )
  return result
}

function shellArguments(shell: Shell, cwd: string) {
  return shell.kind === 'wsl' ? [...shell.args, '--cd', cwd] : [...shell.args]
}

// node-pty 1.1.0 keeps the input pipe open on Windows, and the output thread as well when the shell ends itself.
type Agent = {
  inSocket?: { destroy(): void }
  _conoutSocketWorker?: { dispose(): void }
}
function release(child: IPty) {
  if (process.platform !== 'win32') return
  const agent = (child as unknown as { _agent?: Agent })._agent
  agent?._conoutSocketWorker?.dispose()
  agent?.inSocket?.destroy()
}

export class Terminals {
  private sessions = new Map<string, { pty: IPty }>()
  private shells: Shell[]
  private wsl?: Promise<void>
  constructor(
    private cwd: string,
    private emit: (e: TerminalEvent) => void,
    private deps: TerminalDeps = {},
  ) {
    this.shells = detectShells(deps)
  }
  get open() {
    return this.sessions.size
  }
  /** Asking WSL can take seconds, so it happens once and never delays the start. */
  private async findWsl() {
    const { platform = process.platform, env = process.env, exists = existsSync } = this.deps
    const file = wslFile(env)
    if (platform === 'win32' && exists(file) && (await (this.deps.wsl ?? wslUsable)(file)))
      this.shells.push({ name: 'WSL', kind: 'wsl', file, args: [] })
  }
  async options(): Promise<TerminalOptions> {
    await (this.wsl ??= this.findWsl())
    const shells: ShellInfo[] = this.shells.map(({ name, kind }) => ({ name, kind }))
    return { names: shells.map((shell) => shell.name), shells, cwd: this.cwd }
  }
  private directory(project: string | undefined) {
    if (project === undefined) return this.cwd
    if (!this.deps.resolveProject) throw Error('Projektordner nicht zugelassen.')
    return this.deps.resolveProject(project)
  }
  dispatch(action: TerminalAction) {
    const { id } = action
    const current = this.sessions.get(id)
    if (action.type === 'open') {
      const shell = this.shells.find((s) => s.name === action.shell)
      if (!shell || current || this.sessions.size >= MAX_TERMINAL_SESSIONS)
        throw Error('Shell nicht verfügbar oder Tab-Limit erreicht.')
      const cwd = this.directory(action.project)
      // Load native code only on an explicit terminal request.
      let spawn = this.deps.spawn
      if (!spawn) {
        const pty: typeof import('node-pty') = require('node-pty')
        spawn = (file, args, options) => pty.spawn(file, args, options)
      }
      let child: IPty
      try {
        child = spawn(shell.file, shellArguments(shell, cwd), {
          name: 'xterm-256color',
          cwd,
          env: { ...process.env, TERM: 'xterm-256color' },
          cols: 90,
          rows: 24,
        })
      } catch (error) {
        throw Error(
          'Terminal konnte nicht gestartet werden' +
            (error instanceof Error && error.message ? ' · ' + error.message : '.'),
        )
      }
      this.sessions.set(id, { pty: child })
      child.onData((data) => {
        if (this.sessions.get(id)?.pty === child) this.emit({ id, data })
      })
      child.onExit(({ exitCode }) => {
        release(child)
        if (this.sessions.get(id)?.pty !== child) return
        this.sessions.delete(id)
        this.emit({ id, exitCode })
      })
      return
    }
    if (!current) {
      if (action.type === 'close') return
      throw Error('Sitzung beendet.')
    }
    switch (action.type) {
      case 'write':
        current.pty.write(action.data)
        break
      case 'resize':
        current.pty.resize(action.cols, action.rows)
        break
      case 'close':
        try {
          current.pty.kill()
        } finally {
          if (this.sessions.get(id) === current) this.sessions.delete(id)
        }
        break
    }
  }
  dispose() {
    for (const { pty } of this.sessions.values()) {
      try {
        pty.kill()
      } catch {
        /* Sitzung bereits beendet. */
      }
    }
    this.sessions.clear()
  }
}
