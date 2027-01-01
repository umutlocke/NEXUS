import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync, lstatSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
const home = fileURLToPath(new URL('.', import.meta.url))
const url = 'https://github.com/umutlocke/NEXUS.git'
const digest = (text) => createHash('sha256').update(text).digest('hex')
function save(path, text) {
  const tmp = path + '.' + randomUUID()
  writeFileSync(tmp, text, { flag: 'wx' })
  renameSync(tmp, path)
}
export function sync(root, cache, gitPath, remote = url) {
  if (!existsSync(cache)) mkdirSync(cache, { recursive: true })
  if (lstatSync(cache).isSymbolicLink()) throw Error('Cache prüfen')
  const env = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'Never',
    NEXUS_VAULT_GIT: gitPath,
  }
  for (const key of Object.keys(env))
    if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|CONFIG.*|OBJECT_DIRECTORY)$/i.test(key)) delete env[key]
  const options = {
    cwd: cache,
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    timeout: 120000,
  }
  const git = (...args) => execFileSync(gitPath, args, options).trim()
  if (!existsSync(join(cache, 'HEAD'))) git('init', '--bare')
  git(
    'fetch',
    '--no-tags',
    '--no-recurse-submodules',
    '--prune',
    remote,
    '+refs/heads/*:refs/remotes/origin/*',
  )
  const main = git('rev-parse', '--verify', 'refs/remotes/origin/main')
  const rows = git('for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/remotes/origin')
    .split('\n')
    .map((l) => l.split(' '))
  const statePath = join(cache, 'sync.json')
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : { refs: {} }
  if (!lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink())
    throw Error('Vault prüfen')
  const dashboard = join(root, 'GitHub-Status.md')
  const current = existsSync(dashboard) ? readFileSync(dashboard, 'utf8') : null
  const refs = {}
  const failures = []
  const lines = [
    '# NEXUS · GitHub',
    '',
    '[[Start]] · [[Projektindex]]',
    '',
    'Stand der letzten Änderung · ' + new Date().toLocaleString('de-DE'),
    '',
    '## Hauptstand und parallele Arbeiten',
    '',
  ]
  for (const [ref, id] of rows.sort(
    ([a], [b]) => Number(b === 'origin/main') - Number(a === 'origin/main'),
  )) {
    if (!/^origin\/[a-zA-Z0-9_./-]+$/.test(ref)) {
      failures.push('Branchname')
      continue
    }
    const short = id.slice(0, 12)
    const base = 'Projektstände/' + short + '/'
    try {
      if (
        state.refs[ref] !== id ||
        !existsSync(join(root, base, 'Chronik.md')) ||
        !existsSync(join(root, 'Projektindex.md'))
      ) {
        execFileSync(process.execPath, [join(home, 'scripts-vault.mjs'), root, ref], {
          ...options,
          env: { ...env, GIT_DIR: cache },
        })
      }
      refs[ref] = id
      const ahead = git('rev-list', '--count', main + '..' + id)
      lines.push(
        '- **' +
          ref.slice(7) +
          '** · ' +
          (ref === 'origin/main'
            ? 'Hauptstand'
            : ahead === '0'
              ? 'in main enthalten'
              : ahead + ' eigene Commits') +
          ' · [[Git-Verlauf/' +
          short +
          ']] · [[' +
          base +
          'Übersicht|Dokumentation]] · [[' +
          base +
          'Chronik|Verlauf]]',
      )
    } catch {
      failures.push(ref)
    }
  }
  if (failures.length) throw Error('Export prüfen: ' + failures.join(', '))
  const content = lines.join('\n') + '\n'
  if (current !== null && digest(current) !== state.hash)
    throw Error('GitHub-Status.md lokal geändert')
  if (current === null || JSON.stringify(refs) !== JSON.stringify(state.refs)) {
    save(dashboard, content)
    state.hash = digest(content)
  }
  save(statePath, JSON.stringify({ refs, hash: state.hash, checked: new Date() }))
  return Object.keys(refs).length
}
/** Project memory from the same cache. It runs after the export and cannot damage it. */
export async function remember(root, cache, gitPath) {
  const { update } = await import('./project-memory.mjs')
  const { skipped } = update(root, cache, gitPath)
  return skipped.length ? ' · ' + skipped.length + ' lokal geänderte Notizen nicht ersetzt' : ''
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , root, cache, gitPath] = process.argv
  try {
    console.log(sync(root, cache, gitPath), 'Branches')
    let hint
    try {
      hint = await remember(root, cache, gitPath)
    } catch (e) {
      hint =
        ' · Projektgedächtnis prüfen: ' +
        (e.message.startsWith('Command failed') ? 'Git-Auswertung' : e.message.slice(0, 180))
      process.exitCode = 1
    }
    if (hint) console.log(hint.slice(3))
    save(join(cache, 'status.txt'), new Date().toISOString() + ' OK' + hint)
  } catch (e) {
    const msg = e.message.startsWith('Command failed')
      ? 'Abruf oder Git-Prüfung fehlgeschlagen'
      : e.message.slice(0, 180)
    console.error(msg)
    if (existsSync(cache)) save(join(cache, 'status.txt'), new Date().toISOString() + ' ' + msg)
    process.exitCode = 1
  }
}
