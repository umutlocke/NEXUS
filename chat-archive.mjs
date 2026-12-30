import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  lstatSync,
  readdirSync,
  renameSync,
  globSync,
} from 'node:fs'
import { join, basename, dirname, resolve } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { randomUUID, createHash } from 'node:crypto'

const hash = (s) => createHash('sha256').update(s).digest('hex')
const read = (f) => readFileSync(f, 'utf8')
function regular(f) {
  const s = lstatSync(f)
  if (!s.isFile() || s.nlink !== 1) throw Error('Kein reguläres Dokument')
}
function folder(f) {
  if (!existsSync(f)) mkdirSync(f)
  if (!lstatSync(f).isDirectory()) throw Error('Ordner prüfen')
  return f
}
function replace(f, s) {
  const tmp = f + '.' + randomUUID()
  writeFileSync(tmp, s, { flag: 'wx' })
  renameSync(tmp, f)
}
const clean = (s) =>
  s
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, '')
    .replace(/<system-reminder>[\s\S]*/gi, '')
    .replace(
      /-----BEGIN [^\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^\n]*PRIVATE KEY-----|$)/g,
      '[entfernt]',
    )
    .replace(
      /(?:sk-|github_pat_|gh[pousr]_|AKIA|AIza|xox[baprs]-)[\w-]{15,}|Bearer\s+\S+|(?:password|passwort|api[_-]?key|token|secret)["']?\s*[:=]\s*["']?[^\s,]{4,}/gi,
      '[entfernt]',
    )
    .replace(/[\u0000\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
export function parse(line, source) {
  const m = JSON.parse(line)
  const codex = source === 'Codex'
  if (
    codex
      ? m.type !== 'response_item' || m.payload?.type !== 'message'
      : !['user', 'assistant'].includes(m.type) ||
        m.isMeta ||
        m.isSidechain ||
        m.isCompactSummary ||
        m.promptSource === 'system'
  )
    return
  const a = codex ? m.payload : m.message
  if (!['assistant', 'user'].includes(a?.role)) return
  if (
    codex &&
    a.role === 'assistant' &&
    !['commentary', 'final_answer', undefined].includes(a.phase)
  )
    return
  if (!codex && a.role === 'user' && m.origin?.kind && m.origin.kind !== 'human') return
  const kind = codex ? (a.role === 'assistant' ? 'output_text' : 'input_text') : 'text'
  const raw =
    typeof a.content === 'string'
      ? a.content
      : a.content
          .filter((b) => b.type === kind)
          .map((b) => b.text)
          .join('\n')
  if (
    !raw ||
    /^\s*<(?:environment_context|command-|task-notification|local-command|system_instruction|permissions)/.test(
      raw,
    )
  )
    return
  let body = clean(raw)
  if (body.startsWith('<send_user_message_question_reply>')) {
    try {
      body = JSON.parse(body.split('>')[1].split('</')[0])
        .map((x) => x.question + '\n' + x.answer)
        .join('\n')
    } catch {
      return
    }
  }
  if (!body || /^This session is being continued/.test(body)) return
  return {
    body,
    role: a.role === 'user' ? 'Du' : source,
    time: new Date(m.timestamp).toISOString(),
  }
}
const directory = 'NEXUS-Chats'
export function archive(home, root, storage) {
  // Private chats must not end up in a commit by accident.
  for (let dir = resolve(root); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git')))
      throw Error('Der Vault darf nicht in einem Git-Ordner liegen.')
    if (dir === dirname(dir)) break
  }
  folder(root)
  const out = folder(join(root, directory))
  folder(join(out, 'Aufgaben'))
  const inbox = folder(join(home, 'Documents', 'NEXUS Freebuff Import'))
  const statePath = join(storage, 'chat-state.json')
  const state = existsSync(statePath)
    ? JSON.parse(read(statePath))
    : { files: {}, sources: {}, sessions: {} }
  const errors = []
  function write(name, text) {
    const path = join(out, name + '.md')
    if (existsSync(path)) {
      regular(path)
      const prior = read(path)
      if (prior === text) {
        state.files[name] = hash(text)
        return
      }
      if (hash(prior) !== state.files[name]) {
        errors.push(name)
        return
      }
    }
    replace(path, text)
    state.files[name] = hash(text)
  }
  const commits = readdirSync(join(root, 'Git-Verlauf'))
    .filter((f) => /^[a-f0-9]{12}\.md$/.test(f))
    .map((f) => f.slice(0, 12))
  const tasks = new Set()
  for (const dir of readdirSync(join(root, 'Projektstände')).filter((d) =>
    /^[0-9a-f]{12}$/.test(d),
  )) {
    const f = join(root, 'Projektstände', dir, 'docs', 'ki-agenten', 'FREEBUFF.md')
    if (existsSync(f))
      for (const m of read(f).matchAll(/^\|\s*([A-Z]{1,4}-?\d{1,3}[a-z]?)\b/gm)) tasks.add(m[1])
  }
  const codes = (s) => [
    ...new Set(
      (s.match(/\b[A-Z]{1,4}-?\d{1,3}[a-z]?\b/g) || [])
        .map((k) => (tasks.has(k) ? k : k.replace(/[a-z]$/, '')))
        .filter((k) => tasks.has(k)),
    ),
  ]
  const known = new Set()
  const codexIndex = join(home, '.codex', 'session_index.jsonl')
  for (const line of (existsSync(codexIndex) ? read(codexIndex) : '').split('\n')) {
    try {
      const row = JSON.parse(line)
      if (/^NEXUS(?:\b|_)/i.test(row.thread_name)) known.add(row.id)
    } catch {}
  }
  const files = []
  for (const dir of ['sessions', 'archived_sessions']) {
    for (const file of globSync(join(home, '.codex', dir, '**', '*.jsonl'))) {
      const id = basename(file).match(/([a-f0-9-]{36})\.jsonl$/)?.[1]
      if (id && (known.has(id) || state.sources[id])) files.push(['Codex', file, id])
    }
  }
  for (const file of globSync(join(home, '.claude', 'projects', '*', '*.jsonl'))) {
    if (
      !/-outputs-NEXUS[\\/]/i.test(file) &&
      !read(file)
        .split('\n')
        .some((line) => {
          if (!line.includes('"custom-title"')) return false
          try {
            return /^NEXUS(?:\b|_)/i.test(JSON.parse(line).customTitle)
          } catch {
            return false
          }
        })
    )
      continue
    const id = basename(file, '.jsonl')
    if (/^[a-f0-9-]{36}$/.test(id)) files.push(['Claude', file, id])
  }
  for (const name of readdirSync(inbox))
    if (/^NEXUS[ _-].+\.(md|txt)$/i.test(name))
      files.push(['Freebuff', join(inbox, name), hash(name)])
  const stamp = hash('2' + commits.join() + [...tasks].join())
  for (const [source, file, id] of files) {
    const name = source + '-' + id.slice(0, 12)
    try {
      regular(file)
      const stat = lstatSync(file)
      const revision = stamp + stat.size + ':' + stat.mtimeMs
      if (state.sources[id] === revision && existsSync(join(out, name + '.md'))) continue
      let title = source + ' ' + id.slice(0, 8),
        messages = []
      if (source === 'Freebuff') {
        const body = clean(read(file).replace(/\r\n?/g, '\n'))
        if (body) messages.push({ body, role: 'Export', time: stat.mtime.toISOString() })
      } else {
        const lines = read(file).split('\n')
        for (const line of lines) {
          if (!line) continue
          if (source === 'Claude' && line.includes('"custom-title"')) {
            const value = JSON.parse(line).customTitle
            if (/^NEXUS [0-9]+$/i.test(value)) title = 'Claude ' + value + ' · ' + id.slice(0, 6)
          }
          try {
            const msg = parse(line, source)
            if (msg) messages.push(msg)
          } catch {
            if (line !== lines.at(-1)) throw Error('Format')
          }
        }
      }
      if (!messages.length) continue
      const seen = new Set()
      const refs = []
      const content = []
      for (const msg of messages) {
        const key = hash(msg.time + msg.role + msg.body).slice(0, 16)
        if (seen.has(key)) continue
        seen.add(key)
        const ids = codes(source === 'Freebuff' ? basename(file) + ' ' + msg.body : msg.body)
        const matches = new Set()
        for (const prefix of new Set(msg.body.match(/\b[a-f0-9]{7,40}\b/g) || [])) {
          const hit = commits.filter((c) => c.startsWith(prefix.slice(0, 12)))
          if (hit.length === 1) matches.add(hit[0])
        }
        const links = [
          ...ids.map((t) => '[[' + directory + '/Aufgaben/' + t + '|' + t + ']]'),
          ...[...matches].map((c) => '[[Git-Verlauf/' + c + ']]'),
        ]
        if (links.length) refs.push({ ids, commits: [...matches], time: msg.time, key })
        content.push(
          '## ' +
            msg.role +
            ' · ' +
            msg.time +
            '\n\nBeitrag ^m' +
            key +
            '\n\n' +
            (links.length ? links.join(' · ') + '\n\n' : '') +
            msg.body
              .split('\n')
              .map((l) => '    ' + l)
              .join('\n'),
        )
      }
      if (content.length < (state.sessions[name]?.count ?? 0)) throw Error('Quelle verkürzt')
      write(
        name,
        '# ' +
          title +
          '\n\n[[NEXUS-Chats/Index|Chatübersicht]] · Zeit in UTC' +
          (source === 'Freebuff' ? ' · Exportdatum' : '') +
          '\n\n' +
          content.join('\n\n') +
          '\n',
      )
      if (errors.includes(name)) continue
      state.sessions[name] = {
        title,
        refs,
        count: content.length,
        first: messages[0].time,
        last: messages.at(-1).time,
      }
      if (!errors.includes(name)) state.sources[id] = revision
    } catch {
      errors.push(name)
    }
  }
  const index = [
    '# NEXUS · Lokale Chatverläufe',
    '',
    '[[Start]] · [[GitHub-Status]] · [[Projektindex]]',
    '',
    'Nur lokale Textnachrichten. Eingebettete Inhalte und Systemereignisse sind ausgenommen. Links kennzeichnen Erwähnungen. Abzweigungen können gemeinsame Nachrichten enthalten.',
    '',
    '## Sitzungen',
    '',
  ]
  const byTask = new Map()
  for (const [name, s] of Object.entries(state.sessions)) {
    index.push(
      '- [[' +
        directory +
        '/' +
        name +
        '|' +
        s.title +
        ']] · ' +
        s.first.slice(0, 10) +
        ' bis ' +
        s.last.slice(0, 10) +
        ' · ' +
        s.count +
        ' Beiträge',
    )
    for (const r of s.refs)
      for (const code of r.ids) {
        if (!byTask.has(code)) byTask.set(code, [])
        byTask
          .get(code)
          .push(
            '- [[' +
              directory +
              '/' +
              name +
              '#^m' +
              r.key +
              '|' +
              s.title +
              ' · ' +
              r.time.slice(0, 16) +
              ']]',
          )
      }
  }
  index.push('', '## Aufgaben', '')
  const commitCodes = new Map(
    commits.map((id) => [id, codes(read(join(root, 'Git-Verlauf', id + '.md')).split('\n')[0])]),
  )
  for (const [code, lines] of [...byTask].sort(([a], [b]) => a.localeCompare(b))) {
    const related = commits.filter((id) => commitCodes.get(id).includes(code))
    write(
      'Aufgaben/' + code,
      '# ' +
        code +
        '\n\n[[NEXUS-Chats/Index|Chatübersicht]]\n\n## Commits mit Kennung im Titel\n\n' +
        related.map((c) => '- [[Git-Verlauf/' + c + ']]').join('\n') +
        '\n\n## Erwähnungen\n\n' +
        lines.join('\n') +
        '\n',
    )
    index.push('[[' + directory + '/Aufgaben/' + code + '|' + code + ']]')
  }
  write('Index', index.join('\n') + '\n')
  replace(statePath, JSON.stringify(state))
  return { sessions: Object.keys(state.sessions).length, tasks: byTask.size, errors }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2]
  const status = join(dir, 'chat-status.txt')
  try {
    const result = archive(homedir(), join(homedir(), 'Documents', 'NEXUS Vault'), dir)
    replace(status, new Date().toISOString() + ' ' + JSON.stringify(result))
    console.log(result)
    if (result.errors.length) process.exitCode = 1
  } catch {
    replace(status, new Date().toISOString() + ' Archivierung prüfen')
    process.exitCode = 1
  }
}
