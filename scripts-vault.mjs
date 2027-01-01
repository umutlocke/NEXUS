import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  mkdirSync,
  writeFileSync,
  lstatSync,
  existsSync,
  readFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('.', import.meta.url))
const git = (...args) =>
  execFileSync(process.env.NEXUS_VAULT_GIT || 'git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 16000000,
    windowsHide: true,
    timeout: 30000,
  }).trimEnd()
if (!process.argv[2]) throw Error('Zielordner für den NEXUS Vault angeben.')
const root = resolve(process.argv[2])
const ref = process.argv[3] ?? 'HEAD'
if (!/^(HEAD|origin\/[a-zA-Z0-9_./-]+)$/.test(ref)) throw Error('Branch prüfen')
const commit = git('rev-parse', '--verify', ref + '^{commit}')
function folder(path) {
  if (!existsSync(path)) mkdirSync(path)
  const stat = lstatSync(path)
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Kein regulärer Ordner: ' + path)
  return path
}
// Private notes must not end up in a commit by accident.
for (let dir = root; ; dir = dirname(dir)) {
  if (existsSync(join(dir, '.git'))) throw Error('Der Vault darf nicht in einem Git-Ordner liegen.')
  if (dir === dirname(dir)) break
}
folder(root)
for (const name of [
  '.obsidian',
  'Eigene Notizen',
  'Entscheidungen',
  'KI-Freigaben',
  'Projektstände',
])
  folder(join(root, name))
const dest = folder(join(root, 'Projektstände', commit.slice(0, 12)))
function create(path, text) {
  if (existsSync(path)) {
    if (!lstatSync(path).isFile() || readFileSync(path, 'utf8') !== text)
      throw Error('Datei bereits vorhanden und abweichend: ' + path)
    return
  }
  writeFileSync(path, text, { flag: 'wx' })
}
const files = git(
  '-c',
  'core.quotePath=false',
  'ls-tree',
  '-r',
  '--name-only',
  commit,
  '--',
  'docs',
  'README.md',
  'CHANGELOG.md',
  'SECURITY.md',
  'AGENTS.md',
)
  .split('\n')
  .filter(
    (f) =>
      f.endsWith('.md') &&
      f.split('/').every((part) => /^[\p{L}\p{N}_ -][\p{L}\p{N}_. -]*$/u.test(part)),
  )
for (const file of files) {
  const parts = file.split('/')
  const name = parts.pop()
  const dir = parts.reduce((base, part) => folder(join(base, part)), dest)
  create(join(dir, name), git('show', commit + ':' + file) + '\n')
}
create(
  join(dest, 'Übersicht.md'),
  '# NEXUS · ' +
    commit.slice(0, 12) +
    '\n\n' +
    files.map((f) => '- [' + f + '](' + encodeURI(f) + ')').join('\n') +
    '\n',
)
const home = join(root, 'Start.md')
if (!existsSync(home))
  create(
    home,
    '# NEXUS · Projektwissen\n\nÖffne [[Projektindex]] oder unter **Projektstände** die Übersicht des jeweiligen Git-Stands.\n\n## Eigene Bereiche\n\n- Eigene Notizen für Ideen und offene Fragen\n- Entscheidungen für Begründungen und Alternativen\n- KI-Freigaben für selbst ausgewählte, bereinigte Notizen\n\nKeine Schlüssel oder privaten Chats in Freigaben ablegen. Verlinkte Notizen werden nicht automatisch mitgesendet.\n',
  )
console.log(dest, files.length, 'Markdown-Dateien')
const history = folder(join(root, 'Git-Verlauf'))
const entries = git(
  'log',
  '--reverse',
  '--topo-order',
  '--format=%H%x09%as%x09%P%x09%s',
  commit,
).split('\n')
const links = []
for (const line of entries) {
  const [id, date, parent, ...subject] = line.split('\t')
  const short = id.slice(0, 12)
  const title = subject
    .join(' ')
    .replace(/[^\p{L}\p{N} .,·_+–-]/gu, ' ')
    .slice(0, 160)
  const parents = parent
    ? parent
        .split(' ')
        .map((p) => '[[Git-Verlauf/' + p.slice(0, 12) + ']]')
        .join(' · ')
    : 'Projektbeginn'
  create(
    join(history, short + '.md'),
    '# ' +
      title +
      '\n\n' +
      date +
      ' · [Änderungen auf GitHub](https://github.com/umutlocke/NEXUS/commit/' +
      id +
      ')\n\nVorherige Stände · ' +
      parents +
      '\n',
  )
  links.push('- ' + date + ' · [[Git-Verlauf/' + short + '|' + title + ']]')
}
create(
  join(dest, 'Chronik.md'),
  '# Chronik bis ' + commit.slice(0, 12) + '\n\n' + links.reverse().join('\n') + '\n',
)
const base = 'Projektstände/' + commit.slice(0, 12) + '/'
const index = join(root, 'Projektindex.md')
const header = '# Projektstände\n\n[[Start]]\n\n'
const row =
  '- ' +
  ref +
  ' · [[Git-Verlauf/' +
  commit.slice(0, 12) +
  ']] · [[' +
  base +
  'Übersicht|Dokumentation]] · [[' +
  base +
  'Chronik|Chronik]] · [[' +
  base +
  'docs/planung/ROADMAP|Roadmap]] · [[' +
  base +
  'docs/ki-agenten/FREEBUFF|Aufgaben]]\n'
if (!existsSync(index)) create(index, header)
if (!lstatSync(index).isFile() || lstatSync(index).nlink !== 1) throw Error('Index prüfen')
const prior = readFileSync(index, 'utf8')
const linked = row.replace(
  / · \[\[Projektstände\/[^/]+\/(docs\/[^|]+)\|[^\]]+\]\]/g,
  (link, path) => (files.includes(path + '.md') ? link : ''),
)
if (!prior.includes(linked)) appendFileSync(index, linked)
console.log(entries.length, 'verknüpfte Commits')
