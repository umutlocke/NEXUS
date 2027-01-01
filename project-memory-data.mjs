// Reads the project documents on all GitHub branches and relates them. Rules only, no model.
// Reads Git objects and nothing else: no working copy, no chats, no notes of the vault.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const list = 'docs/ki-agenten/FREEBUFF.md'
const reviewList = 'docs/ki-agenten/FREEBUFF-GEGENPRUEFUNG.md'
const coordination = 'docs/ki-agenten/KOORDINATION.md'
export const agents = [
  'Codex',
  'Claude NEXUS 1',
  'Claude NEXUS 2',
  'Claude NEXUS 3',
  'Freebuff NEXUS 1',
  'Freebuff NEXUS 2',
]
const sections = [
  'Änderungen für den Nutzer',
  'Verlauf',
  'Entscheidungen',
  'Fehlgeschlagene Wege',
  'Fehler und Lösungen',
  'Gemeinsame Änderungen',
  'Sicherheit',
  'Tests',
  'Offen',
  'Übergaben',
]
const one = '[A-Z]{1,2}\\d{1,2}'
const codes = (text) => [
  ...new Set([...text.matchAll(new RegExp('\\b(' + one + ')[a-z]?\\b', 'g'))].map((m) => m[1])),
]
/** Codes of a list, including „O01 bis O04“. */
const range = (text) =>
  codes(
    text.replace(/\b([A-Z]{1,2})(\d{1,2}) bis \1(\d{1,2})\b/g, (_, k, a, b) =>
      Array.from(
        { length: Math.max(0, b - a + 1) },
        (_, i) => k + String(Number(a) + i).padStart(a.length, '0'),
      ).join(' '),
    ),
  )
export const digest = (text) => createHash('sha256').update(text).digest('hex')

/** Only refs/remotes/origin is read, so local and unpublished branches never appear. */
export function openGit(gitPath, dir) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' }
  for (const key of Object.keys(env))
    if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|CONFIG.*|OBJECT_DIRECTORY)$/i.test(key)) delete env[key]
  const options = { cwd: dir, env, windowsHide: true, maxBuffer: 256 * 1048576, timeout: 120000 }
  const git = (...args) =>
    execFileSync(gitPath, args, {
      ...options,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trimEnd()
  git.test = (...args) => spawnSync(gitPath, args, { ...options, stdio: 'ignore' }).status === 0
  /** Contents of many blobs in one process. */
  git.blobs = (ids) => {
    const found = new Map()
    if (!ids.length) return found
    const out = execFileSync(gitPath, ['cat-file', '--batch'], {
      ...options,
      input: ids.join('\n') + '\n',
    })
    for (let at = 0; at < out.length;) {
      const end = out.indexOf(10, at)
      const [id, type, size] = out.toString('utf8', at, end).split(' ')
      if (type !== 'blob') throw Error('Git-Objekt prüfen')
      found.set(id, out.toString('utf8', end + 1, end + 1 + Number(size)).replaceAll('\r\n', '\n'))
      at = end + 2 + Number(size)
    }
    return found
  }
  /** Files that would conflict. New objects go to a temporary folder, not into the repository. */
  git.conflicts = (a, b) => {
    const objects = git('rev-parse', '--path-format=absolute', '--git-path', 'objects')
    const temp = mkdtempSync(join(tmpdir(), 'nexus-memory-'))
    try {
      const result = spawnSync(
        gitPath,
        ['merge-tree', '--write-tree', '--name-only', '--no-messages', a, b],
        {
          ...options,
          encoding: 'utf8',
          env: { ...env, GIT_OBJECT_DIRECTORY: temp, GIT_ALTERNATE_OBJECT_DIRECTORIES: objects },
        },
      )
      if (result.status === 0) return []
      // Any other status means that Git could not compare, for example without a common ancestor.
      if (result.status !== 1) return null
      return result.stdout.trim().split('\n').slice(1).filter(Boolean)
    } finally {
      rmSync(temp, { recursive: true, force: true, maxRetries: 5 })
    }
  }
  return git
}

// ---- Markdown

/** Text for the overview: links resolved to their words, no markup that acts in another file. */
export function plain(text, limit = 420) {
  const clean = text
    .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, (_, t) => t.replace(/^.*\/(?=[^/]+$)/, ''))
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(?=[a-z/!])/gi, '‹')
    .replace(/\*\*|__/g, '')
    .replace(/[A-Z]:\\Users\\[^\s`|]+|\/(?:home|Users)\/[^\s`|]+/g, '[lokaler Pfad]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[Adresse]')
    .replace(
      /(?:sk-|github_pat_|gh[pousr]_|AKIA|AIza|xox[baprs]-)[\w-]{15,}|Bearer\s+\S{8,}/g,
      '[entfernt]',
    )
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ \^/g, ' ')
    .trim()
  const short = clean.length > limit ? clean.slice(0, limit - 1).trimEnd() + '…' : clean
  // A cut inside code would swallow everything that follows.
  return (short.match(/`/g)?.length ?? 0) % 2 ? short + '`' : short
}
const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replaceAll('\\|', '|'))
const isRule = (line) => /^\s*\|?[\s:|-]+$/.test(line) && line.includes('-')
/** Front matter as flat values and lists. */
export function meta(text) {
  const block = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text)
  const out = {}
  let key
  for (const line of block ? block[1].split('\n') : []) {
    const pair = /^([\wäöüÄÖÜ-]+):\s*(.*)$/.exec(line)
    const unquote = (s) => s.trim().replace(/^["']|["']$/g, '')
    if (pair) {
      key = pair[1]
      const value = pair[2].trim()
      out[key] = /^\[(?!\[).*\]$/.test(value)
        ? value.slice(1, -1).split(',').map(unquote).filter(Boolean)
        : unquote(value)
    } else if (key && /^\s*-\s+/.test(line))
      out[key] = [].concat(out[key] || [], unquote(line.replace(/^\s*-\s+/, '')))
  }
  return { data: out, body: block ? text.slice(block[0].length) : text }
}
/** Parts of a document by heading of one level. Headings inside code blocks do not count. */
export function parts(text, level = 2) {
  const out = []
  let fence = false
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fence = !fence
    const head = !fence && /^(#{1,6})\s+(.+?)\s*$/.exec(line)
    if (head && head[1].length === level) out.push({ title: head[2], lines: [] })
    else if (head && head[1].length < level) out.push({ title: '', lines: [] })
    else out.at(-1)?.lines.push(line)
  }
  return out.filter((p) => p.title).map((p) => ({ title: p.title, text: p.lines.join('\n') }))
}
const field = (text, name) =>
  new RegExp(
    '\\*\\*(?:' + name + ')[^*]*?:?\\*\\*:?\\s*([\\s\\S]*?)(?=\\n\\s*(?:-\\s*)?\\*\\*|\\n\\n|$)',
  )
    .exec(text)?.[1]
    ?.trim()
const nothing = /^(?:[-–—]|keine\b[^.]{0,60}\.?|entfällt\.?)$/i
/**
 * Entries of a section. Tables, one heading per entry and plain lists are all in use.
 * What a document does not say stays undefined and is shown as unknown.
 */
export function entries(text, names) {
  const out = []
  const add = (e) => {
    const title = e.title && plain(e.title, 260)
    if (title && !nothing.test(title)) out.push({ ...e, title })
  }
  const lines = text.split('\n')
  let fence = false
  let heading = ''
  let own = null
  const flush = () => {
    if (!own) return
    const body = own.lines.join('\n').trim()
    const fields = Object.fromEntries(
      Object.entries(names).map(([key, name]) => [key, field(body, name)]),
    )
    if (Object.values(fields).some(Boolean))
      add({ ...fields, title: own.title, fact: fields.title, group: heading })
    else {
      const inner = entries(body, names)
      const prose = !/^\s*(?:\||-\s|\d+\.\s)/m.test(body)
      if (own.numbered && (prose || !inner.length))
        add({ title: own.title, note: body, group: heading })
      else for (const e of inner) add({ ...e, group: e.group || own.title })
    }
    own = null
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```/.test(line)) fence = !fence
    const head = !fence && /^#{2,4}\s+(.+?)\s*$/.exec(line)
    if (head) {
      flush()
      own = { title: head[1], lines: [], numbered: /^(?:[A-Z]{1,3}-?\d+)\b/.test(head[1]) }
      continue
    }
    if (own) {
      own.lines.push(line)
      continue
    }
    if (fence) continue
    if (line.trim().startsWith('|') && isRule(lines[i + 1] ?? '')) {
      const titles = cells(line)
      const column = (name) =>
        name ? titles.findIndex((t) => new RegExp('^(?:' + name + ')', 'i').test(t)) : -1
      const at = Object.fromEntries(Object.entries(names).map(([k, n]) => [k, column(n)]))
      const number = /^(?:Nr\.?|#|ID)$/i.test(titles[0]) ? 0 : -1
      const first = at.title >= 0 ? at.title : number === 0 ? 1 : 0
      for (i += 2; lines[i]?.trim().startsWith('|'); i++) {
        const row = cells(lines[i])
        const get = (k) => (at[k] >= 0 && at[k] !== first ? row[at[k]] : undefined)
        add({
          ...Object.fromEntries(Object.keys(names).map((k) => [k, get(k)])),
          title: row[first],
          number: number === 0 ? row[0] : undefined,
          all: row.map((c, n) => ({ name: titles[n] ?? '', text: c })),
          group: heading,
        })
      }
      i--
      continue
    }
    const item = /^(?:[-*]|\d+\.)\s+(.*)$/.exec(line)
    if (item) {
      let text = item[1]
      while (/^\s{2,}\S/.test(lines[i + 1] ?? '')) text += ' ' + lines[++i].trim()
      add({ title: text, group: heading })
    } else if (line.trim() && !line.startsWith('#')) {
      let text = line.trim()
      while (lines[i + 1]?.trim() && !/^\s*(?:[-*|#]|\d+\.)/.test(lines[i + 1]))
        text += ' ' + lines[++i].trim()
      if (!/^(?:Stand|Zurück zum)\b|[:]$/.test(text)) add({ title: text, group: heading })
    }
  }
  flush()
  return out
}
const decisionNames = {
  title: 'Entscheidung|Wahl',
  reason: 'Begründung|Wahl und Begründung',
  occasion: 'Anlass',
  rejected: 'Verworfen|Alternativen',
}
const errorNames = {
  title: 'Symptom|Fund|Fehler|Fehlversuch',
  cause: 'Ursache',
  fix: 'Lösung|Behebung',
  proof: 'Test|Prüfung|Beleg|Nachweis',
}
const openNames = {
  title: 'Punkt',
  next: 'Nächster Schritt|Wartet auf',
  task: 'Kennung|Aufgabe|Betrifft',
}

// ---- Rules

export function agentName(text = '') {
  const m = /\b(claude|freebuff)(?:[\s-]*nexus)?[\s-]*([1-9])\b/i.exec(text)
  if (m) return (m[1].toLowerCase() === 'claude' ? 'Claude' : 'Freebuff') + ' NEXUS ' + m[2]
  return /\bcodex\b/i.test(text) ? 'Codex' : undefined
}
const state = (text) => /\b(offen|teilweise|fertig)\b/i.exec(text ?? '')?.[1].toLowerCase()
/** Rows of the binding task list. */
export function tasksOf(text = '') {
  const out = []
  let phase = ''
  for (const line of text.split('\n')) {
    phase = /^##\s+(.+?)\s*$/.exec(line)?.[1] ?? phase
    if (!line.startsWith('|')) continue
    const row = cells(line)
    const id = new RegExp('^\\**(' + one + ')\\**\\s*·\\s*(.+)$').exec(row[0])
    if (!id) continue
    const [status, priority] = id[2].split('·').map((s) => s.trim())
    if (!state(status)) continue
    const after = [
      ...(row[2] ?? '').matchAll(
        new RegExp('\\bnach\\s+(' + one + '[a-z]?(?:\\s*(?:,|/|und)\\s*' + one + '[a-z]?)*)', 'gi'),
      ),
    ]
    out.push({
      id: id[1],
      status: plain(status),
      state: state(status),
      priority: priority ?? 'unbekannt',
      goal: plain(row[1] ?? '').replace(/\s*·\s*Mensch$/, ''),
      human: /·\s*Mensch\s*$/.test(row[1] ?? ''),
      phase,
      after: codes(after.map((m) => m[1]).join(' ')).filter((c) => c !== id[1]),
      detail: plain(row[2] ?? '', 700),
      acceptance: plain(row[3] ?? '', 700),
    })
  }
  return out
}
export function coordinationOf(text = '') {
  const assigned = []
  const needs = []
  for (const part of parts(text)) {
    const rows = entries(part.text, { title: 'Agent|Kennung' })
    if (part.title === 'Zuständigkeiten')
      for (const r of rows.filter((r) => r.all)) {
        const get = (n) => r.all.find((c) => c.name === n)?.text ?? ''
        assigned.push({
          agent: agentName(r.title) ?? r.title,
          branch: /`([^`]+)`/.exec(get('Branch'))?.[1],
          tasks: codes(get('Kennung')),
          text: plain(get('Kennung') + ' · ' + get('Auftrag')),
        })
      }
    if (part.title === 'Abhängigkeiten')
      for (const r of rows.filter((r) => r.all))
        for (const id of codes(r.title)) {
          const get = (n) => r.all.find((c) => c.name === n)?.text ?? ''
          needs.push({ id, after: codes(get('Voraussetzung')).filter((c) => c !== id) })
          // Only a list at the start names tasks. Later codes belong to a remark.
          const next = new RegExp('^' + one + '(?:(?:, | bis | und )' + one + ')*').exec(
            get('Wirkt auf'),
          )
          for (const other of range(next?.[0] ?? ''))
            if (other !== id) needs.push({ id: other, after: [id] })
        }
  }
  return { assigned, needs }
}
export function handoverOf(text) {
  const head = text.split(/^## /m)[0]
  const line = (name) => new RegExp('^' + name + ':\\s*(.+)$', 'mi').exec(head)?.[1]
  const proposal = line('(?:Vorschlag für den )?Status')
  const ready = line('Bereit zur Integration')
  const found = parts(text)
  const part = (name) => found.find((p) => p.title.startsWith(name))?.text
  const history = entries(part('Verlauf') ?? '', { title: 'Teilphase', date: 'Datum' })
    .filter((r) => r.all)
    .map((r) => ({
      title: r.title,
      date: plain(r.date ?? ''),
      result: plain(r.all.find((c) => /^Ergebnis/.test(c.name))?.text ?? ''),
      commits: [
        ...(r.all.find((c) => /^Commit/.test(c.name))?.text ?? '').matchAll(/\b[0-9a-f]{7,40}\b/g),
      ].map((m) => m[0]),
    }))
  return {
    mentioned: agentName(head.replace(/`[^`]*`/g, '')),
    title: plain(/^#\s+(.+)$/m.exec(text)?.[1] ?? ''),
    branch: /Branch:\s*`([^`]+)`/.exec(head)?.[1],
    agent:
      agentName(line('Agent')) ?? agentName(/^#+ .*Agentenverlauf \(([^)]+)\)/m.exec(text)?.[1]),
    proposal: proposal && plain(proposal),
    proposed: state(proposal?.split(/[.,;(]/)[0]),
    ready: ready && plain(ready),
    readiness: !ready
      ? undefined
      : /^ja\b/i.test(ready)
        ? /sobald|ausstehend/i.test(ready)
          ? 'bedingt'
          : 'ja'
        : 'nein',
    readyAt: /Stand\s*`?([0-9a-f]{7,40})\b/.exec(ready ?? '')?.[1],
    missing: sections.filter((s) => part(s) === undefined || !part(s).trim()),
    history,
    decisions: entries(part('Entscheidungen') ?? '', decisionNames),
    errors: entries(part('Fehler und Lösungen') ?? '', errorNames),
    failed: entries(part('Fehlgeschlagene Wege') ?? '', errorNames),
    tests: entries(part('Tests') ?? '', { title: 'Befehl|Prüfung', result: 'Ergebnis' }),
    open: entries(part('Offen') ?? '', openNames),
    decide: ownerDecisions(text),
  }
}
/** Decisions the owner has to take. A marked line or section is certain, a phrase is a hint. */
export function ownerDecisions(text) {
  const out = []
  let section = ''
  for (const line of text.split('\n')) {
    section = /^#{2,4}\s+(.+)$/.exec(line)?.[1] ?? section
    const marked = /^[-*\s]*\**Entscheidung nötig:?\**:?\s*(.+)$/i.exec(line)
    if (marked) out.push({ text: plain(marked[1]), sure: true })
    else if (/^[-*]\s/.test(line) && /^Entscheidungen? (?:der|des|durch|für) /.test(section))
      out.push({ text: plain(line.slice(2)), sure: true })
    else if (
      !line.startsWith('#') &&
      /\b(?:Entscheidung liegt bei|noch zu entscheiden|muss (?:der|ein) (?:Nutzer|Entwickler|Projektinhaber)|(?:Verantwortlichen|Entwickler) müssen (?:klären|entscheiden))\b/i.test(
        line,
      )
    )
      out.push({ text: plain(line.replace(/^[-*|\s]+/, '')), sure: false })
  }
  return out
}
/** A keyword is no proof. The original text is always shown beside it. */
export function verdict(text) {
  if (
    /(?:scheiter|fehlgeschlagen|nicht (?:bestanden|ausgeführt|geprüft|ausführbar)|überschritt|Zeitüberschreitung|Zeitlimit|ausstehend|abgestürzt|stürzte|\bstehen? aus\b)/i.test(
      text,
    )
  )
    return 'auffällig'
  const share = /\b(\d+) (?:von|\/) ?(\d+)\b/.exec(text)
  if (share && Number(share[1]) < Number(share[2])) return 'auffällig'
  return share || /\b(?:bestanden|bestand|grün|ok|erfolgreich)\b/i.test(text)
    ? 'bestanden'
    : 'unbekannt'
}

// ---- Collecting

export function collect(git) {
  const refs = git(
    'for-each-ref',
    '--format=%(refname:lstrip=3)%09%(objectname)%09%(committerdate:unix)%09%(symref)',
    'refs/remotes/origin',
  )
    .split('\n')
    .map((l) => l.split('\t'))
    .filter(([name, , , link]) => name && !link && name !== 'HEAD' && /^[\w./-]+$/.test(name))
    .map(([name, tip, time]) => ({ name, tip, time: Number(time) }))
  const main = refs.find((r) => r.name === 'main')
  if (!main) throw Error('origin/main fehlt')
  const commits = new Map()
  const short = new Map()
  const inMain = new Set(git('rev-list', main.tip).split('\n'))
  for (const line of git('log', '--format=%H%x09%ct%x09%P%x09%s', '--remotes=origin').split('\n')) {
    const [id, time, parents, ...subject] = line.split('\t')
    const c = {
      id,
      time: Number(time),
      merge: parents.includes(' '),
      subject: plain(subject.join(' '), 160),
      main: inMain.has(id),
    }
    commits.set(id, c)
    const key = id.slice(0, 7)
    short.set(key, [...(short.get(key) ?? []), c])
  }
  const commit = (id) => {
    const hits = (short.get(id.slice(0, 7)) ?? []).filter((c) => c.id.startsWith(id))
    return hits.length === 1 ? hits[0] : undefined
  }
  // Which commit brought a version of a document. One pass instead of one call per file.
  const folders = ['docs/uebergaben', 'docs/agentenverlauf', 'docs/ki-agenten', 'docs/reviews']
  const origin = new Map()
  let current
  for (const line of git(
    'log',
    '--raw',
    '--no-abbrev',
    '--no-renames',
    '--format=>%H',
    '--remotes=origin',
    '--',
    ...folders,
  ).split('\n')) {
    if (line.startsWith('>')) current = commits.get(line.slice(1))
    const m = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) \w\t(.+)$/.exec(line)
    if (m && current) {
      const key = m[2] + '\n' + m[1]
      const known = origin.get(key)
      if (!known || known.time > current.time) origin.set(key, current)
    }
  }
  const files = new Map()
  for (const ref of refs)
    for (const line of git(
      '-c',
      'core.quotePath=false',
      'ls-tree',
      '-r',
      ref.tip,
      '--',
      ...folders,
      'core/schema.ts',
    ).split('\n')) {
      const m = /^\d+ blob ([0-9a-f]+)\t(.+)$/.exec(line)
      if (!m || !/\.(?:md|ts)$/.test(m[2])) continue
      const versions = files.get(m[2]) ?? files.set(m[2], new Map()).get(m[2])
      const v = versions.get(m[1]) ?? { blob: m[1], path: m[2], refs: [] }
      v.refs.push(ref)
      versions.set(m[1], v)
    }
  const texts = git.blobs([...new Set([...files.values()].flatMap((v) => [...v.keys()]))])
  for (const [path, versions] of files)
    for (const v of versions.values()) {
      v.text = texts.get(v.blob)
      v.commit =
        origin.get(path + '\n' + v.blob) ??
        // A version that exists only as the result of a merge.
        commits.get(git('log', '-1', '--format=%H', v.refs[0].tip, '--', path)) ??
        commits.get(v.refs[0].tip)
    }
  /** The newest version, plus versions that were changed independently of it. */
  const newest = (path) => {
    const all = [...(files.get(path)?.values() ?? [])].sort((a, b) => b.commit.time - a.commit.time)
    if (!all.length) return
    const [first, ...rest] = all
    const apart = rest.filter(
      (v) => !first.refs.some((r) => git.test('merge-base', '--is-ancestor', v.commit.id, r.tip)),
    )
    return { ...first, apart }
  }
  const at = (path, ref) =>
    [...(files.get(path)?.values() ?? [])].find((v) => v.refs.some((r) => r.name === ref))
  return { git, refs, main, commits, commit, files, newest, at }
}

// ---- Relations

export function analyse(raw) {
  const { git, refs, main, commits, commit, files, newest, at } = raw
  const listed = at(list, 'main')
  const tasks = [
    ...tasksOf(at(reviewList, 'main')?.text).map((t) => ({ ...t, from: at(reviewList, 'main') })),
    ...tasksOf(listed?.text).map((t) => ({ ...t, from: listed })),
  ]
  const later = new Map()
  const twice = tasks.filter((t, i) => tasks.findIndex((o) => o.id === t.id) < i).map((t) => t.id)
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const plan = coordinationOf(at(coordination, 'main')?.text)

  // Branches
  const integrating = (name) => /(?:^|\/)integration\b/.test(name)
  const branches = refs
    .filter((r) => r !== main)
    .map((r) => {
      const [behind, ahead] = git('rev-list', '--left-right', '--count', main.tip + '...' + r.tip)
        .split(/\s+/)
        .map(Number)
      return { ...r, ahead, behind, merged: ahead === 0, integration: integrating(r.name) }
    })
  const gathering = branches
    .filter((b) => b.integration && !b.merged)
    .sort((a, b) => b.time - a.time)[0]
  const target = gathering ?? main
  const schema = (ref) =>
    Number(/\bschema\s*=\s*(\d+)/.exec(at('core/schema.ts', ref)?.text ?? '')?.[1]) || undefined
  for (const b of branches) {
    b.schema = schema(b.name)
    if (b.merged) continue
    b.left =
      gathering && b !== gathering
        ? Number(git('rev-list', '--count', target.tip + '..' + b.tip))
        : b.ahead
    b.gathered = !!gathering && b !== gathering && b.left === 0
    b.changed = git('diff', '--name-only', main.tip + '...' + b.tip)
      .split('\n')
      .filter(Boolean)
    b.code = b.changed.some((f) => !f.endsWith('.md') && !f.startsWith('docs/'))
    if (b !== gathering && !b.gathered) b.conflicts = git.conflicts(target.tip, b.tip)
  }
  const branchOf = (name) => branches.find((b) => b.name === name)

  // Handover files, one per task
  const handovers = [...files.keys()]
    .map((path) => /^docs\/uebergaben\/([^/]+)\.md$/.exec(path))
    .filter((m) => m && m[1] !== 'README')
    .map((m) => {
      const v = newest(m[0])
      return { id: m[1], ...handoverOf(v.text), from: v }
    })
  for (const h of handovers) h.ref = branchOf(h.branch)

  // Personal logs of the agents
  const logs = [...files.keys()]
    .map((path) => /^docs\/agentenverlauf\/([^/]+)\/(.+)\.md$/.exec(path))
    .filter(Boolean)
    .map((m) => {
      const v = newest(m[0])
      const { data, body } = meta(v.text)
      const ids = [data.kennung, data.kennungen].flat().filter(Boolean).join(' ')
      const task = m[2].startsWith('Aufgaben/')
      return {
        agent: agentName(m[1]) ?? m[1],
        folder: m[1],
        name: m[2],
        title: plain(data.titel || /^#\s+(.+)$/m.exec(body)?.[1] || m[2]),
        status: data.status && plain(String(data.status)),
        ids: codes(task ? ids || m[2].replace(/^.*\//, '') : ids),
        from: v,
        body,
      }
    })

  // Who works on which branch, with the reason for the answer
  const proposedPlan = gathering ? coordinationOf(at(coordination, gathering.name)?.text) : plan
  for (const b of branches) {
    const said = handovers.find((h) => h.branch === b.name && h.agent)
    const row = plan.assigned.find((a) => a.branch === b.name)
    const later = proposedPlan.assigned.find((a) => a.branch === b.name)
    const own = b.merged
      ? []
      : [
          ...new Set(
            b.changed
              .map((f) => /^docs\/agentenverlauf\/([^/]+)\//.exec(f)?.[1])
              .filter(Boolean)
              .map(agentName),
          ),
        ]
    if (said) [b.agent, b.agentFrom] = [said.agent, 'Übergabedatei']
    else if (row) [b.agent, b.agentFrom] = [row.agent, 'Koordination']
    else if (later) [b.agent, b.agentFrom] = [later.agent, 'Koordination auf ' + gathering.name]
    else if (own.length === 1 && own[0])
      [b.agent, b.agentFrom] = [own[0], 'Agentenverlauf im Branch']
    else if (handovers.some((h) => h.branch === b.name && h.mentioned))
      [b.agent, b.agentFrom] = [
        handovers.find((h) => h.branch === b.name).mentioned,
        'Kopf der Übergabedatei',
      ]
    else if (b.name.startsWith('codex/')) [b.agent, b.agentFrom] = ['Codex', 'Branchname']
  }

  // Decisions, errors and open points with their source
  const collectFrom = (key, file, names) => [
    ...handovers.flatMap((h) =>
      h[key].map((e) => ({
        ...e,
        ids: [...new Set([h.id, ...codes(e.title).filter((c) => byId.has(c))])],
        agent: h.agent ?? h.ref?.agent,
        from: h.from,
      })),
    ),
    ...logs
      .filter((l) => l.name === file)
      .flatMap((l) =>
        entries(l.body, names)
          .filter((e) => e.group || e.all || e.note || /^[A-Z]{1,3}-?\d/.test(e.title))
          .map((e) => ({
            ...e,
            ids: codes([e.title, e.task, e.note, e.group].join(' ')).filter((c) => byId.has(c)),
            agent: l.agent,
            from: l.from,
          })),
      ),
  ]
  const mark = (rows, kind) => {
    const used = new Set()
    for (const r of rows) {
      let key = kind + digest(r.from.path + '\n' + r.title).slice(0, 10)
      while (used.has(key)) key += 'x'
      used.add(key)
      r.key = key
    }
    return rows
  }
  const decisions = mark(collectFrom('decisions', 'ENTSCHEIDUNGEN', decisionNames), 'e')
  const errors = mark(collectFrom('errors', 'FEHLER-UND-LOESUNGEN', errorNames), 'f')
  const open = mark(collectFrom('open', 'OFFENE-PUNKTE', openNames), 'o')
  const tests = handovers.flatMap((h) =>
    h.tests.map((t) => {
      const text = t.all
        ? t.all
            .slice(1)
            .map((c) => c.text)
            .join(' · ')
        : ''
      return {
        title: t.title,
        result: plain(text) || undefined,
        verdict: verdict(t.title + ' ' + text),
        id: h.id,
        from: h.from,
      }
    }),
  )
  // Prose without any result only explains the tests.
  const results = tests.filter((t) => t.result || t.verdict !== 'unbekannt')
  const waiting = [
    ...handovers.flatMap((h) => h.decide.map((d) => ({ ...d, from: h.from }))),
    ...logs.flatMap((l) => ownerDecisions(l.body).map((d) => ({ ...d, from: l.from }))),
  ].filter((d, i, all) => all.findIndex((o) => o.text === d.text) === i)

  // Commits per task: named in the subject or in a handover file
  const linked = new Map()
  const link = (id, c) => {
    const set = linked.get(id) ?? linked.set(id, new Set()).get(id)
    set.add(c)
  }
  for (const c of commits.values())
    if (!c.merge) for (const id of codes(c.subject)) if (byId.has(id)) link(id, c)
  for (const h of handovers)
    for (const row of h.history)
      for (const id of row.commits) {
        const c = commit(id)
        if (c) link(h.id, c)
      }

  // The list on the integration branch is a preview until it reaches main.
  if (gathering) for (const t of tasksOf(at(list, gathering.name)?.text)) later.set(t.id, t)

  // State of every task. The list on main decides, everything else is shown beside it.
  for (const t of tasks) {
    const more = plan.needs.filter((n) => n.id === t.id).flatMap((n) => n.after)
    t.after = [...new Set([...t.after, ...more])]
    t.handover = handovers.find((h) => h.id === t.id)
    t.assigned = plan.assigned.filter((a) => a.tasks.includes(t.id))
    t.later = later.get(t.id)
    t.logs = logs.filter((l) => l.ids.includes(t.id) && l.name.startsWith('Aufgaben/'))
    t.commits = [...(linked.get(t.id) ?? [])].sort((a, b) => b.time - a.time)
    t.branch = t.handover?.ref && !t.handover.ref.merged ? t.handover.ref : undefined
  }
  for (const t of tasks) {
    t.needs = t.after
      .filter((id) => byId.get(id)?.state !== 'fertig')
      .map((id) => {
        const need = byId.get(id)
        const h = handovers.find((h) => h.id === id)
        return {
          id,
          status: need?.status ?? 'unbekannt',
          soon:
            later.get(id)?.state === 'fertig' || (h?.proposed === 'fertig' && h.ref?.gathered)
              ? 'gathered'
              : h?.proposed === 'fertig'
                ? 'branch'
                : undefined,
        }
      })
    t.group =
      t.state === 'fertig'
        ? 'fertig'
        : t.branch && (t.branch.gathered || t.handover.readiness === 'ja')
          ? 'integration'
          : t.branch || t.assigned.length
            ? 'zugewiesen'
            : t.needs.length
              ? 'blockiert'
              : t.human
                ? 'mensch'
                : 'frei'
  }

  // ---- Findings. Each names both sides and decides nothing.
  const gaps = []
  const contradictions = []
  const duplicates = []
  const conflicts = []
  const say = (rows, text, ...from) => rows.push({ text, from: from.filter(Boolean) })
  if (!listed) say(gaps, 'Die Aufgabenliste fehlt auf main. Jeder Status ist unbekannt.')
  if (!at(coordination, 'main'))
    say(gaps, 'Die Koordination fehlt auf main. Zuständigkeiten sind unbekannt.')
  for (const name of agents)
    if (listed && !logs.some((l) => l.agent === name))
      say(gaps, name + ' hat keinen Agentenverlauf auf GitHub.')
  for (const h of handovers) {
    if (h.missing.length)
      say(
        gaps,
        'Übergabe ' + h.id + ': fehlende oder leere Abschnitte: ' + h.missing.join(', '),
        h.from,
      )
    if (!h.proposal) say(gaps, 'Übergabe ' + h.id + ' nennt keinen Status.', h.from)
    else if (!h.proposed)
      say(
        gaps,
        'Übergabe ' + h.id + ' nennt keinen eindeutigen Status: „' + h.proposal + '“',
        h.from,
      )
    if (!h.readiness)
      say(gaps, 'Übergabe ' + h.id + ' nennt keine Integrationsbereitschaft.', h.from)
    if (h.history.length && !h.history.some((r) => r.commits.length))
      say(gaps, 'Übergabe ' + h.id + ': Der Verlauf enthält keine Commit-ID.', h.from)
    const lost = [...new Set(h.history.flatMap((r) => r.commits))].filter((id) => !commit(id))
    if (lost.length)
      say(
        gaps,
        'Übergabe ' +
          h.id +
          ' nennt IDs, die kein Commit auf GitHub sind: ' +
          lost.map((i) => i.slice(0, 12)).join(', '),
        h.from,
      )
    if (h.branch && !h.ref)
      say(
        contradictions,
        'Übergabe ' + h.id + ' nennt den Branch ' + h.branch + '. Auf GitHub gibt es ihn nicht.',
        h.from,
      )
    const t = byId.get(h.id)
    if (listed && !t && new RegExp('^' + one + '$').test(h.id))
      say(contradictions, 'Übergabe ' + h.id + ' hat keine Zeile in der Aufgabenliste.', h.from)
    if (t && h.proposed && h.proposed !== t.state) {
      const text = h.id + ': Aufgabenliste „' + t.status + '“, Übergabe „' + h.proposed + '“. '
      if (h.ref?.merged)
        say(contradictions, text + 'Der Branch ist in main enthalten.', t.from, h.from)
      else h.differs = text + 'Der Branch ist noch nicht in main.'
    }
    if (h.readiness === 'ja' && h.readyAt && h.ref && !h.ref.merged) {
      const c = commit(h.readyAt)
      if (!c)
        say(
          contradictions,
          'Übergabe ' +
            h.id +
            ' meldet Stand ' +
            h.readyAt.slice(0, 12) +
            ' als bereit. Dieser Commit ist nicht auf GitHub.',
          h.from,
        )
      else {
        const later = Number(
          git(
            'rev-list',
            '--count',
            '--no-merges',
            c.id + '..' + h.ref.tip,
            '--',
            '.',
            ':(exclude)docs',
          ),
        )
        if (later)
          say(
            contradictions,
            'Übergabe ' +
              h.id +
              ' meldet Stand ' +
              c.id.slice(0, 12) +
              ' als bereit. Danach änderten ' +
              later +
              ' Commits weiteren Code.',
            h.from,
          )
      }
    }
    const planned = plan.assigned.filter((a) => a.tasks.includes(h.id))
    const agent = h.agent ?? h.ref?.agent
    if (planned.length && agent && !planned.some((a) => a.agent === agent))
      say(
        contradictions,
        h.id +
          ': Koordination nennt ' +
          planned.map((a) => a.agent).join(', ') +
          ', gearbeitet hat ' +
          agent +
          '.',
        at(coordination, 'main'),
        h.from,
      )
    for (const v of h.from.apart)
      say(
        duplicates,
        'Übergabe ' +
          h.id +
          ' hat unabhängig geänderte Fassungen auf ' +
          h.from.refs[0].name +
          ' und ' +
          v.refs[0].name +
          '.',
        h.from,
        v,
      )
  }
  const split = new Map()
  for (const l of logs) {
    for (const v of l.from.apart) {
      const pair = [l.from.refs[0].name, v.refs[0].name].sort().join(' und ')
      const key = l.folder + '\n' + pair
      const known =
        split.get(key) ?? split.set(key, { folder: l.folder, pair, names: [], from: [] }).get(key)
      known.names.push(l.name)
      known.from.push(l.from, v)
    }
    if (l.name.startsWith('Aufgaben/') && !l.status)
      say(gaps, l.agent + ', ' + l.title + ': Die Aufgabennotiz nennt keinen Status.', l.from)
    const t = l.ids.length === 1 && byId.get(l.ids[0])
    const whole = new RegExp('Aufgaben/' + one + '$').test(l.name)
    const said = /^(?:abgeschlossen|fertig|integriert)\b/i.test(l.status ?? '')
    if (t && whole && said && ![t.state, t.handover?.proposed, t.later?.state].includes('fertig'))
      say(
        contradictions,
        l.ids[0] + ': ' + l.agent + ' meldet „' + l.status + '“, Aufgabenliste „' + t.status + '“.',
        l.from,
        t.from,
      )
  }
  for (const d of split.values()) {
    say(
      duplicates,
      d.folder +
        ' hat unabhängig geänderte Fassungen auf ' +
        d.pair +
        ': ' +
        d.names.join(', ') +
        '. Beide Fassungen lesen und zusammenführen.',
      ...d.from,
    )
    duplicates.at(-1).split = true
  }
  for (const id of new Set(twice))
    say(duplicates, id + ' steht mehrfach in der Aufgabenliste.', byId.get(id).from)
  for (const t of tasks) {
    const who = [...new Set(t.logs.map((l) => l.agent))]
    if (who.length > 1)
      say(
        duplicates,
        t.id +
          ' ist in den Verläufen von ' +
          who.join(' und ') +
          ' beschrieben. Das kann beabsichtigt sein.',
        ...t.logs.map((l) => l.from),
      )
  }
  const same = (rows, name) => {
    const seen = new Map()
    for (const r of rows) {
      const key = r.title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
      const first = seen.get(key)
      if (key.length > 20 && first && first.from.path !== r.from.path)
        say(
          duplicates,
          name + ' mit gleichem Wortlaut: „' + plain(r.title, 120) + '“',
          first.from,
          r.from,
        )
      else if (!first) seen.set(key, r)
    }
  }
  same(decisions, 'Entscheidung')
  same(errors, 'Fehler')
  for (const b of branches.filter((b) => !b.merged && b !== gathering)) {
    const has = handovers.some((h) => h.branch === b.name)
    if (b.code && !has && !b.integration && !b.gathered)
      say(gaps, 'Branch ' + b.name + ' ändert Code, hat aber keine Übergabedatei.')
    if (!b.agent && !b.integration)
      say(gaps, 'Branch ' + b.name + ': Der zuständige Agent ist unbekannt.')
    if (b.conflicts?.length)
      say(
        conflicts,
        b.name +
          ' lässt sich nicht ohne Konflikt mit ' +
          target.name +
          ' vereinen: ' +
          b.conflicts.join(', '),
      )
    if (b.conflicts === null)
      say(conflicts, b.name + ' ließ sich nicht mit ' + target.name + ' vergleichen.')
  }
  const parallel = branches.filter((b) => b.integration && !b.merged && !b.gathered)
  if (parallel.length > 1)
    say(
      conflicts,
      'Mehrere offene Integrationsbranches: ' +
        parallel.map((b) => b.name).join(', ') +
        '. Verglichen wird mit dem zuletzt geänderten, ' +
        gathering.name +
        '. Welcher gilt, legt die Integration fest.',
    )
  const base = schema('main')
  const top = schema(target.name)
  const raised = branches.filter(
    (b) => !b.merged && !b.gathered && b !== gathering && base && b.schema > base,
  )
  if (raised.length && (raised.length > 1 || top > base))
    say(
      conflicts,
      'Schemanummern: main hat ' +
        base +
        (gathering ? ', ' + gathering.name + ' hat ' + top : '') +
        '. Eigene Nummern vergeben auch ' +
        raised.map((b) => b.name + ' (' + b.schema + ')').join(', ') +
        '. Die endgültige Nummer vergibt die Integration.',
    )
  return {
    ...raw,
    tasks,
    byId,
    plan,
    proposedPlan,
    branches,
    gathering,
    target,
    handovers,
    logs,
    decisions,
    errors,
    open,
    tests: results,
    waiting,
    linked,
    gaps,
    contradictions,
    duplicates,
    conflicts,
  }
}
