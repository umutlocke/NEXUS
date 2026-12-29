import { it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
// @ts-ignore local standalone Node program
import { sync } from '../vault-sync.mjs'
it('synchronisiert neue Stände einmalig, schützt lokale Notizen und behält Historie', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-sync-'))
  try {
    const root = join(dir, 'Vault'),
      repo = join(dir, 'source'),
      cache = join(dir, 'cache')
    mkdirSync(root)
    mkdirSync(repo)
    const git = (...args: string[]) =>
      execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
    git('init', '-b', 'main')
    git('config', 'user.name', 'NEXUS Test')
    git('config', 'user.email', 'test@example.invalid')
    const run = () => sync(root, cache, 'git', repo)
    const doc = join(repo, 'README.md'),
      index = join(root, 'Projektindex.md'),
      status = join(root, 'GitHub-Status.md')
    const commit = (text: string) => {
      writeFileSync(doc, text)
      git('add', 'README.md')
      git('commit', '-m', text)
      return git('rev-parse', '--short=12', 'HEAD')
    }
    const first = commit('Start')
    expect(run()).toBe(1)
    const old = readFileSync(index, 'utf8')
    run()
    expect(readFileSync(index, 'utf8')).toBe(old)
    const personal = join(root, 'Eigene Notizen', 'Privat.md')
    writeFileSync(personal, 'Privat')
    git('switch', '-c', 'test/phase.2')
    const second = commit('Weiter')
    expect(run()).toBe(2)
    expect(readFileSync(index, 'utf8')).toContain(second)
    expect(readFileSync(join(root, 'Projektstände', first, 'README.md'), 'utf8')).toBe('Start\n')
    expect(readFileSync(personal, 'utf8')).toBe('Privat')
    writeFileSync(status, 'Eigene Änderungen')
    expect(run).toThrow(/lokal geändert/)
    expect(readFileSync(status, 'utf8')).toBe('Eigene Änderungen')
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
  // Three full syncs start about 50 Git and Node processes. That takes 2 s here and more on GitHub.
}, 30000)
