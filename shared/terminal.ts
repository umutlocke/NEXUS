export const MAX_TERMINAL_SESSIONS = 6

export type ShellKind =
  'powershell' | 'windows-powershell' | 'cmd' | 'git-bash' | 'wsl' | 'zsh' | 'bash' | 'fish'

export type ShellInfo = { name: string; kind: ShellKind }
export type TerminalOptions = { names: string[]; shells: ShellInfo[]; cwd: string }
