// The export runs in a small copy, never against the real vault.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commitOf } from './commit-of'

let base: string, repo: string, vault: string
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd: repo,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
const run = (target = vault) =>
  spawnSync(process.execPath, [join(repo, 'scripts-vault.mjs'), target], { encoding: 'utf8' })
function commit(file: string, text: string, title: string) {
  writeFileSync(join(repo, file), text)
  git('add', '.')
  git('commit', '-q', '-m', title)
  return commitOf(repo).slice(0, 12)
}
beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-export-')))
  repo = join(base, 'quelle')
  vault = join(base, 'Test Vault')
  mkdirSync(join(repo, 'docs', 'uebergaben'), { recursive: true })
  copyFileSync('scripts-vault.mjs', join(repo, 'scripts-vault.mjs'))
  git('init', '-q', '-b', 'main')
})
afterEach(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }))

it('ergänzt neue Stände und erhält eigene Notizen und frühere Stände', () => {
  const first = commit('docs/uebergaben/M07.md', 'Eins\n', 'Erster [[Stand]]')
  expect(run().status).toBe(0)
  const own = join(vault, 'Eigene Notizen', 'Privat.md')
  writeFileSync(own, 'privat\n')
  writeFileSync(join(vault, 'Start.md'), 'Eigene Startseite\n')
  const second = commit('docs/uebergaben/M07.md', 'Zwei\n', 'Zweiter Stand')
  expect(run().status).toBe(0)
  const note = (id: string) =>
    readFileSync(join(vault, 'Projektstände', id, 'docs', 'uebergaben', 'M07.md'), 'utf8')
  expect([note(first), note(second)]).toEqual(['Eins\n', 'Zwei\n'])
  expect(readFileSync(own, 'utf8')).toBe('privat\n')
  expect(readFileSync(join(vault, 'Start.md'), 'utf8')).toBe('Eigene Startseite\n')
  expect(readFileSync(join(vault, 'Git-Verlauf', second + '.md'), 'utf8')).toContain(
    '[[Git-Verlauf/' + first + ']]',
  )
  expect(readFileSync(join(vault, 'Git-Verlauf', first + '.md'), 'utf8')).not.toContain('[[Stand')
})
it('überschreibt keine bearbeitete Exportdatei', () => {
  const id = commit('README.md', 'Text\n', 'Stand')
  expect(run().status).toBe(0)
  const file = join(vault, 'Projektstände', id, 'README.md')
  writeFileSync(file, 'Bearbeitet\n')
  const again = run()
  expect(again.status).not.toBe(0)
  expect(again.stderr).toContain('abweichend')
  expect(readFileSync(file, 'utf8')).toBe('Bearbeitet\n')
})
it('legt keinen Vault in einem Git-Ordner an', () => {
  commit('README.md', 'Text\n', 'Stand')
  const before = readdirSync(repo)
  for (const target of [repo, join(repo, 'vault')]) {
    const result = run(target)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('Git')
  }
  expect(readdirSync(repo)).toEqual(before)
  expect(existsSync(join(repo, 'vault'))).toBe(false)
})
