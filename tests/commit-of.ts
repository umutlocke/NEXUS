import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Reads a commit from the ref files, as every Git call starts a process. */
export function commitOf(repo: string, ref = 'HEAD'): string {
  const dir = existsSync(join(repo, '.git')) ? join(repo, '.git') : repo
  const file = join(dir, ref)
  const text = existsSync(file) ? readFileSync(file, 'utf8').trim() : ''
  if (/^[0-9a-f]{40,64}$/.test(text)) return text
  if (text.startsWith('ref: refs/heads/')) return commitOf(repo, text.slice(5))
  // Packed refs, a worktree or another storage format
  return execFileSync('git', ['rev-parse', '--verify', ref], {
    cwd: repo,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}
