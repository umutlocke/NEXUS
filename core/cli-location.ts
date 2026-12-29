import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'
import type { Provider } from '../shared/api'

const query = [
  "$ErrorActionPreference='Stop'",
  '[Console]::OutputEncoding=[Text.Encoding]::UTF8',
  "Get-AppxPackage -Name OpenAI.Codex | Where-Object { $_.PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0' } | Select-Object -ExpandProperty InstallLocation",
].join('; ')

function installedPackages(cwd: string, signal?: AbortSignal) {
  const shell = win32.join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  )
  return new Promise<string[]>((resolve) => {
    execFile(
      shell,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', query],
      { cwd, signal, windowsHide: true, timeout: 6000, maxBuffer: 16384, encoding: 'utf8' },
      (error, out) => resolve(error ? [] : out.split(/\r?\n/).map((s) => s.trim())),
    )
  })
}
function isFile(path: string) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}
const system = {
  windows: process.platform === 'win32',
  env: process.env,
  home: homedir(),
  isFile,
  installedPackages,
}
const storeFolder = /^OpenAI\.Codex_[\d.]+_(x64|arm64|x86|neutral)__2p2nqsd0c76g0$/i
export async function locateCli(p: Provider, cwd: string, signal?: AbortSignal, host = system) {
  signal?.throwIfAborted()
  const { windows, home, env } = host
  const path = windows ? win32 : posix
  const override = env['NEXUS_' + p.toUpperCase()]
  if (override && path.isAbsolute(override)) return override
  const dirs = [
    path.join(home, '.local', 'bin'),
    ...(env.PATH ?? '').split(path.delimiter),
    ...(windows ? [] : ['/opt/homebrew/bin', '/usr/local/bin']),
  ]
  const found = dirs
    .filter((dir) => path.isAbsolute(dir))
    .map((dir) => path.join(dir, windows ? p + '.exe' : p))
    .find(host.isFile)
  if (!windows || p !== 'codex') return found
  // An inherited Store PATH can point at an older package that still exists.
  if (found && !storeFolder.test(path.basename(path.resolve(found, '../../..')))) return found

  // Store updates replace the versioned folder. Resolve it again for every check.
  const packages = await host.installedPackages(cwd, signal)
  signal?.throwIfAborted()
  return (
    packages
      .filter((dir) => /^[a-z]:\\/i.test(dir) && storeFolder.test(path.basename(dir)))
      .map((dir) => path.join(dir, 'app', 'resources', 'codex.exe'))
      .find(host.isFile) ?? found
  )
}
