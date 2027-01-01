import { statSync } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'

/**
 * Windows would look for git.exe in the opened project first. Only absolute folders from PATH count.
 */
export function gitProgram(env: NodeJS.ProcessEnv = process.env) {
  const name = process.platform === 'win32' ? 'git.exe' : 'git'
  for (const dir of (env.PATH ?? process.env.PATH ?? '').split(delimiter)) {
    const path = join(dir.replace(/^"(.*)"$/, '$1'), name)
    if (!isAbsolute(path)) continue
    try {
      if (statSync(path).isFile()) return path
    } catch {
      /* Next folder. */
    }
  }
  throw Error('Git wurde nicht gefunden. Installation prüfen.')
}

/** Programs and connection settings that a repository brings along in its own configuration. */
export type RepositoryConfig = { filters: string[]; writes: boolean; network: boolean }
const network =
  /^(?:core\.(?:sshcommand|gitproxy|askpass|alternaterefscommand)|remote\.(?:.*\.)?(?:uploadpack|receivepack|vcs|proxy)|protocol\..*|http\.(?:.*\.)?(?:proxy.*|ssl.*|curloptresolve|cookiefile|savecookies))$/s
const helpers = /^(?:|cache|store|manager|manager-core|wincred|osxkeychain|libsecret)$/

/** Expects `git config --list --show-scope -z`. Reading the configuration starts nothing. */
export function repositoryConfig(output: string): RepositoryConfig {
  const parts = output.split('\0')
  const filters = new Set<string>()
  const result = { writes: true, network: true }
  for (let i = 0; i + 1 < parts.length; i += 2) {
    if (!['local', 'worktree'].includes(parts[i])) continue
    const end = parts[i + 1].indexOf('\n')
    const key = end < 0 ? parts[i + 1] : parts[i + 1].slice(0, end)
    const value = end < 0 ? '' : parts[i + 1].slice(end + 1)
    const filter = /^filter\.(.+)\.(?:clean|smudge|process|required)$/s.exec(key)?.[1]
    if (filter !== undefined) {
      if (/[=\n]/.test(filter)) throw Error('Git-Konfiguration des Projekts ist unzulässig.')
      filters.add(filter)
      result.writes = false
    }
    // Conditional includes may only apply after a branch change, too late for this check.
    if (key.startsWith('includeif.')) result.writes = result.network = false
    const helper = /^credential\.(?:.*\.)?helper$/s.test(key) && !helpers.test(value)
    if (helper || (network.test(key) && !['git-upload-pack', 'git-receive-pack'].includes(value)))
      result.network = false
  }
  return { filters: [...filters], ...result }
}
