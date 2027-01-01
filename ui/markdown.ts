/**
 * Small Markdown reader for messages. It returns plain data and never HTML, so nothing from a
 * model can become active. Unknown or unfinished syntax stays visible as text.
 */
export type Inline =
  | string
  | { type: 'code'; text: string }
  | { type: 'strong' | 'em' | 'del'; children: Inline[] }
  | { type: 'link' | 'image'; label: string; href: string }
  | { type: 'break' }
export type Align = 'left' | 'center' | 'right' | undefined
export type Block =
  | { type: 'text'; text: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'code'; lang: string; text: string }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'list'; start?: number; items: { done?: boolean; blocks: Block[] }[] }
  | { type: 'table'; align: Align[]; head: string[]; rows: string[][] }
  | { type: 'line' }

/** Deeper nesting stays text. Otherwise a hostile message could exhaust the call stack. */
const deepest = 8

/** Shows the address that would really be used: Punycode for lookalikes, no hidden characters. */
export function address(raw: string) {
  try {
    const url = new URL(raw)
    if (['http:', 'https:', 'mailto:'].includes(url.protocol)) return url.href
  } catch {
    // Incomplete addresses stay text.
  }
}
/** Characters that change the visible order of code or hide in it. */
export const revealed = (code: string) =>
  code.replace(
    /[\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,
    (c) => '⟨U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '⟩',
  )

const fence = /^ {0,3}(`{3,}|~{3,})([^`]*)$/
const title = /^ {0,3}(#{1,6})(?:[ \t]+|$)/
const bullet = /^( *)([-*+]|\d{1,9}[.)])( +|$)/
const quoted = /^ {0,3}> ?/
const indent = (line: string) => line.length - line.trimStart().length
function rule(line: string) {
  const marks = line.replaceAll(' ', '')
  return indent(line) < 4 && /^(-{3,}|\*{3,}|_{3,})$/.test(marks)
}
function cells(line: string) {
  const list = ['']
  const row = line.trim()
  for (let i = row.startsWith('|') ? 1 : 0; i < row.length; i++) {
    if (row[i] === '\\' && row[i + 1] === '|') {
      list[list.length - 1] += '|'
      i++
    } else if (row[i] === '|') {
      if (i < row.length - 1) list.push('')
    } else list[list.length - 1] += row[i]
  }
  return list.map((c) => c.trim())
}
function columns(line: string, next: string | undefined): Align[] | undefined {
  if (!line.includes('|') || !next?.includes('-')) return
  const marks = cells(next)
  if (!marks.every((m) => /^:?-+:?$/.test(m)) || marks.length !== cells(line).length) return
  return marks.map((m) =>
    m.endsWith(':')
      ? m.startsWith(':')
        ? 'center'
        : 'right'
      : m.startsWith(':')
        ? 'left'
        : undefined,
  )
}

export function parse(text: string) {
  return blocks(
    text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(/^[ \t]+/, (space) => space.replaceAll('\t', '    '))),
    0,
  )
}
function blocks(lines: string[], depth: number): Block[] {
  if (depth > deepest) return [{ type: 'text', text: lines.join('\n') }]
  const found: Block[] = []
  let open: string[] = []
  const close = () => {
    if (open.length) found.push({ type: 'text', text: open.join('\n') })
    open = []
  }
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    if (!line.trim()) {
      close()
      i++
      continue
    }
    const code = fence.exec(line)
    if (code) {
      close()
      const [, mark, info] = code
      const shift = indent(line)
      const body: string[] = []
      // A missing end is normal while an answer is still arriving.
      for (i++; i < lines.length; i++) {
        const end = lines[i].trim()
        if (end.length >= mark.length && end === mark[0].repeat(end.length)) break
        body.push(lines[i].slice(Math.min(shift, indent(lines[i]))))
      }
      i++
      found.push({ type: 'code', lang: info.trim().split(/\s/)[0], text: body.join('\n') })
      continue
    }
    const head = title.exec(line)
    if (head) {
      close()
      const label = line.slice(head[0].length).trim()
      let end = label.length
      while (label[end - 1] === '#') end--
      found.push({
        type: 'heading',
        level: head[1].length,
        text: !end || label[end - 1] === ' ' ? label.slice(0, end).trim() : label,
      })
      i++
      continue
    }
    if (rule(line)) {
      close()
      found.push({ type: 'line' })
      i++
      continue
    }
    if (quoted.test(line)) {
      close()
      const inner: string[] = []
      for (; i < lines.length && quoted.test(lines[i]); i++)
        inner.push(lines[i].replace(quoted, ''))
      found.push({ type: 'quote', blocks: blocks(inner, depth + 1) })
      continue
    }
    const mark = bullet.exec(line)
    // Inside a paragraph only 1 starts a numbered list. "Seit\n2026. …" stays a sentence.
    if (mark && (!open.length || !/^\d/.test(mark[2]) || parseInt(mark[2]) === 1)) {
      close()
      const base = mark[1].length
      const kind = mark[2].at(-1)
      const list: Extract<Block, { type: 'list' }> = { type: 'list', items: [] }
      if (/^\d/.test(mark[2])) list.start = parseInt(mark[2])
      while (i < lines.length) {
        const item = bullet.exec(lines[i])
        if (!item || indent(lines[i]) > base + 1 || item[2].at(-1) !== kind || rule(lines[i])) break
        const inner = [lines[i].slice(item[0].length)]
        const width = item[1].length + item[2].length + 1
        for (i++; i < lines.length; i++) {
          if (!lines[i].trim()) {
            // An empty line belongs to the item only if something indented follows.
            let next = i
            while (next < lines.length && !lines[next].trim()) next++
            if (next === lines.length || indent(lines[next]) <= base + 1) {
              if (next < lines.length && bullet.test(lines[next])) i = next
              break
            }
            for (; i < next; i++) inner.push('')
          }
          if (indent(lines[i]) <= base + 1) break
          inner.push(lines[i].slice(Math.min(width, indent(lines[i]))))
        }
        const check = /^\[([ xX])\] /.exec(inner[0])
        if (check) inner[0] = inner[0].slice(4)
        list.items.push({
          ...(check && { done: check[1] !== ' ' }),
          blocks: blocks(inner, depth + 1),
        })
      }
      found.push(list)
      continue
    }
    const align = columns(line, lines[i + 1])
    if (align) {
      close()
      const rows: string[][] = []
      const first = cells(line)
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++)
        // Missing cells stay missing. Filling them would let a short text become a huge table.
        rows.push(cells(lines[i]).slice(0, first.length))
      found.push({ type: 'table', align, head: first, rows })
      continue
    }
    open.push(line)
    i++
  }
  close()
  return found
}

const special = /[\\`!\[<*_~]|https?:\/\//gi
const reference =
  /(!?)\[((?:[^\[\]\\]|\\.){0,300})\]\( {0,3}<?([^\s<>()]{1,2000}(?:\([^\s<>()]{0,200}\)[^\s<>()]{0,200}){0,5})>?(?: {1,3}"[^"\n]{0,200}")? {0,3}\)/y
const bare = /https?:\/\/[^\s<>"`]+/iy
const word = /[\p{L}\p{N}]/u
const escapable = /[!-/:-@[-`{-~]/

/** Trailing punctuation belongs to the sentence, a closing bracket only without an opening one. */
function trimmed(url: string) {
  let end = url.length
  let balance = 0
  for (const c of url) balance += c === '(' ? 1 : c === ')' ? -1 : 0
  for (; end; end--) {
    const c = url[end - 1]
    if (c === ')' && balance < 0) balance++
    else if (!/[.,;:!?'*_~\]]/.test(c)) break
  }
  return url.slice(0, end)
}
const height = (nodes: Inline[]) =>
  nodes.reduce((most, n) => {
    const own = typeof n === 'object' && 'children' in n ? (heights.get(n) ?? 1) : 0
    return Math.max(most, own)
  }, 0)
const heights = new WeakMap<object, number>()

export function inline(text: string, inCell = false): Inline[] {
  const out: Inline[] = []
  const marks: { char: string; size: number; at: number }[] = []
  const waiting: Record<string, number> = { '*': 0, _: 0, '~': 0 }
  const ticks = new Map<number, { list: number[]; next: number }>()
  for (const run of text.matchAll(/`+/g)) {
    const same = ticks.get(run[0].length)
    if (same) same.list.push(run.index)
    else ticks.set(run[0].length, { list: [run.index], next: 0 })
  }
  const add = (s: string) => {
    // Only text may be joined, and never across the place where emphasis might begin.
    if (typeof out.at(-1) === 'string' && marks.at(-1)?.at !== out.length - 1)
      out[out.length - 1] += s
    else out.push(s)
  }
  let i = 0
  while (i < text.length) {
    special.lastIndex = i
    const hit = special.exec(text)
    if (!hit) {
      add(text.slice(i))
      break
    }
    if (hit.index > i) add(text.slice(i, hit.index))
    i = hit.index
    const c = text[i]
    if (c === '\\') {
      const next = text[i + 1]
      if (next && escapable.test(next)) {
        add(next)
        i += 2
      } else {
        add(c)
        i++
      }
    } else if (c === '`') {
      let size = 1
      while (text[i + size] === '`') size++
      const same = ticks.get(size)!
      while (same.list[same.next] <= i) same.next++
      const end = same.list[same.next]
      if (end !== undefined) {
        const body = text.slice(i + size, end).replaceAll('\n', ' ')
        const padded = body.length > 2 && body.startsWith(' ') && body.endsWith(' ') && body.trim()
        out.push({ type: 'code', text: padded ? body.slice(1, -1) : body })
        i = end + size
      } else {
        add('`'.repeat(size))
        i += size
      }
    } else if (c === '[' || c === '!') {
      reference.lastIndex = i
      const found = reference.exec(text)
      const href = found && address(found[3])
      if (href) {
        const label = found[2].replace(/\\([!-/:-@[-`{-~])/g, '$1').replace(/[*`]/g, '')
        out.push({ type: found[1] ? 'image' : 'link', label: label.trim(), href })
        i += found[0].length
      } else {
        add(c)
        i++
      }
    } else if (c === '<') {
      const line = inCell && /^<br ?\/?>/i.exec(text.slice(i, i + 6))
      if (line) out.push({ type: 'break' })
      else add(c)
      i += line ? line[0].length : 1
    } else if (c === 'h' || c === 'H') {
      bare.lastIndex = i
      const raw = trimmed(bare.exec(text)?.[0] ?? '')
      const href = !(i && word.test(text[i - 1])) && address(raw)
      if (href) out.push({ type: 'link', label: '', href })
      else add(raw || c)
      i += raw.length || 1
    } else {
      let size = 1
      while (text[i + size] === c) size++
      const before = text[i - 1] ?? ' '
      const after = text[i + size] ?? ' '
      i += size
      // Two underscores stay text, because names like __init__.py are common in answers.
      if (size > 3 || (c === '~' && size !== 2) || (c === '_' && size > 1)) {
        add(c.repeat(size))
        continue
      }
      let left = size
      // 2*3*4 and datei_name_neu are not emphasis.
      const ends =
        /\S/.test(before) && (size > 1 || !word.test(after)) && !(c === '_' && word.test(after))
      while (ends && left && waiting[c]) {
        let at = marks.length - 1
        while (marks[at].char !== c) at--
        const { size: wide, at: from } = marks[at]
        const children = out.slice(from + 1)
        const tall = height(children) + 1
        if (wide > left || !children.length || tall > deepest) break
        for (const m of marks.splice(at)) waiting[m.char]--
        out.length = from
        const node = { type: c === '~' ? 'del' : wide === 2 ? 'strong' : 'em', children } as const
        heights.set(node, tall)
        out.push(node)
        left -= wide
      }
      if (!left) continue
      const begins = /\S/.test(after) && !(word.test(before) && (left === 1 || c === '_'))
      for (const part of begins && left === 3 ? [2, 1] : [left]) {
        out.push(c.repeat(part))
        if (begins) {
          marks.push({ char: c, size: part, at: out.length - 1 })
          waiting[c]++
        }
      }
    }
  }
  return out
}

/** One line of plain words for a quote or a list, without the marks of Markdown. */
export function excerpt(text: string, max = 160) {
  const words = (list: Inline[]): string =>
    list
      .map((n) => {
        if (typeof n === 'string') return n
        if (n.type === 'code') return revealed(n.text)
        if (n.type === 'break') return ' '
        return 'children' in n ? words(n.children) : n.label || n.href
      })
      .join('')
  const plain = (blocks: Block[]): string =>
    blocks
      .map((b) => {
        switch (b.type) {
          case 'text':
          case 'heading':
            return words(inline(b.text))
          case 'code':
            return revealed(b.text)
          case 'quote':
            return plain(b.blocks)
          case 'list':
            return b.items.map((item) => plain(item.blocks)).join(' ')
          case 'table':
            return [b.head, ...b.rows]
              .map((row) => row.map((c) => words(inline(c))).join(' '))
              .join(' ')
          case 'line':
            return ''
        }
      })
      .join(' ')
  // The source may be cut in the middle of a mark, so single leftovers go as well.
  const line = plain(parse(text.slice(0, 4 * max)))
    .replace(/\*\*|~~|`+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return line.length > max ? line.slice(0, max).trimEnd() + ' …' : line
}
