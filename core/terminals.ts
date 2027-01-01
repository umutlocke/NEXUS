import type { IPty } from 'node-pty'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { TerminalAction, TerminalEvent } from '../shared/api'

type Shell = { name: string; file: string; args: string[] }
function available(): Shell[] {
  const system = join(process.env.SystemRoot || 'C:/Windows', 'System32')
  const programs = process.env.ProgramFiles || 'C:/Program Files'
  const list: Shell[] =
    process.platform === 'win32'
      ? [
          {
            name: 'PowerShell',
            file: join(programs, 'PowerShell/7/pwsh.exe'),
            args: ['-NoLogo', '-NoProfile'],
          },
          {
            name: 'Windows PowerShell',
            file: join(system, 'WindowsPowerShell/v1.0/powershell.exe'),
            args: ['-NoLogo', '-NoProfile'],
          },
          { name: 'CMD', file: join(system, 'cmd.exe'), args: ['/d'] },
          {
            name: 'Git Bash',
            file: join(programs, 'Git/bin/bash.exe'),
            args: ['--noprofile', '--norc', '-i'],
          },
        ]
      : [
          { name: 'Zsh', file: '/bin/zsh', args: ['-f'] },
          { name: 'Bash', file: '/bin/bash', args: ['--noprofile', '--norc', '-i'] },
        ]
  return list.filter((s) => existsSync(s.file))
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
  private sessions = new Map<string, IPty>()
  private shells = available()
  constructor(
    private cwd: string,
    private emit: (e: TerminalEvent) => void,
  ) {}
  get open() {
    return this.sessions.size
  }
  options() {
    return { names: this.shells.map((s) => s.name), cwd: this.cwd }
  }
  dispatch(action: TerminalAction) {
    const { id } = action
    const current = this.sessions.get(id)
    if (action.type === 'open') {
      const shell = this.shells.find((s) => s.name === action.shell)
      if (!shell || current || this.sessions.size >= 6)
        throw Error('Shell nicht verfügbar oder Tab-Limit erreicht.')
      // Load native code only on an explicit terminal request.
      const pty: typeof import('node-pty') = require('node-pty')
      const child = pty.spawn(shell.file, shell.args, {
        name: 'xterm-256color',
        cwd: this.cwd,
        env: { ...process.env, TERM: 'xterm-256color' },
        cols: 90,
        rows: 24,
      })
      this.sessions.set(id, child)
      child.onData((data) => {
        if (this.sessions.get(id) === child) this.emit({ id, data })
      })
      child.onExit(({ exitCode }) => {
        release(child)
        if (this.sessions.get(id) !== child) return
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
        current.write(action.data)
        break
      case 'resize':
        current.resize(action.cols, action.rows)
        break
      case 'close':
        current.kill()
        this.sessions.delete(id)
        break
    }
  }
  dispose() {
    for (const child of this.sessions.values()) {
      try {
        child.kill()
      } catch {
        /* Sitzung bereits beendet. */
      }
    }
    this.sessions.clear()
  }
}
