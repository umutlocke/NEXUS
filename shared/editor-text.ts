export type Language =
  'ts' | 'js' | 'json' | 'css' | 'html' | 'md' | 'py' | 'sh' | 'yaml' | 'sql' | 'text'

export type TokenType = 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'operator' | 'punct'

export type Token = { type: TokenType; text: string }

const configs: Record<
  Language,
  { keywords: string; line: string[]; block: [string, string][]; quotes: string[] }
> = {
  ts: {
    keywords:
      'abstract as async await break case catch class const continue debugger default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null of private protected public readonly return satisfies set static super switch this throw true try type typeof undefined var void while with yield',
    line: ['//'],
    block: [['/*', '*/']],
    quotes: ["'", '"', '`'],
  },
  js: {
    keywords:
      'async await break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while with yield',
    line: ['//'],
    block: [['/*', '*/']],
    quotes: ["'", '"', '`'],
  },
  json: {
    keywords: 'true false null',
    line: [],
    block: [],
    quotes: ['"'],
  },
  css: {
    keywords: 'important media supports keyframes import charset',
    line: [],
    block: [['/*', '*/']],
    quotes: ["'", '"'],
  },
  html: {
    keywords: 'script style div span template if else',
    line: [],
    block: [['<!--', '-->']],
    quotes: ["'", '"'],
  },
  md: { keywords: '', line: [], block: [], quotes: [] },
  py: {
    keywords:
      'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield',
    line: ['#'],
    block: [],
    quotes: ["'", '"'],
  },
  sh: {
    keywords:
      'case do done elif else esac export fi for function if in local readonly return set shift then until while',
    line: ['#'],
    block: [],
    quotes: ["'", '"'],
  },
  yaml: { keywords: 'true false null yes no', line: ['#'], block: [], quotes: ["'", '"'] },
  sql: {
    keywords:
      'select from where insert into values update set delete create table alter drop index join left right inner outer on group by order having limit offset as and or not null is in exists primary key foreign references default unique distinct union all case when then else end',
    line: ['--'],
    block: [['/*', '*/']],
    quotes: ["'", '"'],
  },
  text: { keywords: '', line: [], block: [], quotes: [] },
}

const extension = (path: string) => {
  const name = path.split('/').pop()?.toLowerCase() ?? ''
  if (/\.(?:ts|tsx|mts|cts)$/.test(name)) return 'ts'
  if (/\.(?:js|jsx|mjs|cjs)$/.test(name)) return 'js'
  if (/\.(?:json|jsonc)$/.test(name)) return 'json'
  if (/\.(?:css|scss|less)$/.test(name)) return 'css'
  if (/\.(?:html|htm|xml|svg|vue|svelte)$/.test(name)) return 'html'
  if (/\.(?:md|mdx|markdown)$/.test(name)) return 'md'
  if (/\.(?:py|pyi)$/.test(name)) return 'py'
  if (/\.(?:sh|bash|zsh|fish)$/.test(name) || /^(?:Dockerfile|Makefile)$/i.test(name)) return 'sh'
  if (/\.(?:yml|yaml)$/.test(name)) return 'yaml'
  if (/\.sql$/i.test(name)) return 'sql'
  return 'text'
}

export const detectLanguage = (path: string): Language => extension(path) as Language

export const languageLabels: Record<Language, string> = {
  ts: 'TypeScript',
  js: 'JavaScript',
  json: 'JSON',
  css: 'CSS',
  html: 'HTML/XML',
  md: 'Markdown',
  py: 'Python',
  sh: 'Shell',
  yaml: 'YAML',
  sql: 'SQL',
  text: 'Text',
}

export function normalizeNewlines(text: string) {
  return text.replace(/\r\n|\r/g, '\n')
}

export function detectEol(text: string): 'lf' | 'crlf' | 'mixed' | 'none' {
  const crlf = (text.match(/\r\n/g) ?? []).length
  const lf = (text.match(/(?<!\r)\n/g) ?? []).length
  if (!crlf && !lf) return 'none'
  if (crlf && lf) return 'mixed'
  return crlf ? 'crlf' : 'lf'
}

const endingsOf = (text: string) => {
  const endings: string[] = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\r' && text[i + 1] === '\n') {
      endings.push('\r\n')
      i++
    } else if (text[i] === '\n') endings.push('\n')
    else if (text[i] === '\r') endings.push('\n')
  }
  return endings
}

/** Applies the original line endings per line to LF-normalized editor text. */
export function restoreLineEndings(normalized: string, original: string) {
  if (!original) return normalized
  const lines = normalizeNewlines(normalized).split('\n')
  if (lines.length === 1) return lines[0]
  const endings = endingsOf(original)
  const fallback = endings[0] ?? (detectEol(original) === 'crlf' ? '\r\n' : '\n')
  let output = ''
  for (let i = 0; i < lines.length; i++) {
    output += lines[i]
    if (i < lines.length - 1) output += endings[i] ?? fallback
  }
  return output
}

export function lineColumnAt(text: string, offset: number) {
  const safe = Math.max(0, Math.min(offset, text.length))
  let line = 1
  let lineStart = 0
  for (let i = 0; i < safe; i++) {
    if (text.charCodeAt(i) === 10) {
      line++
      lineStart = i + 1
    }
  }
  return { line, column: safe - lineStart + 1, offset: safe }
}

export function offsetAt(text: string, line: number, column: number) {
  const target = Math.max(1, line)
  let current = 1
  let start = 0
  for (let i = 0; i < text.length && current < target; i++) {
    if (text.charCodeAt(i) === 10) {
      current++
      start = i + 1
    }
  }
  let end = text.indexOf('\n', start)
  if (end < 0) end = text.length
  const clamped = Math.max(0, column - 1)
  return Math.min(start + clamped, end)
}

export const lineCount = (text: string) => text.split('\n').length

const word = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_]/u.test(ch)

function scanQuoted(text: string, start: number, quote: string) {
  let i = start + quote.length
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2
      continue
    }
    if (text.startsWith(quote, i)) return i + quote.length
    i++
  }
  return text.length
}

export function tokenize(text: string, language: Language): Token[] {
  const config = configs[language]
  const keywords = new Set(config.keywords.split(/\s+/).filter(Boolean))
  const tokens: Token[] = []
  const push = (type: TokenType, part: string) => {
    if (!part) return
    const last = tokens[tokens.length - 1]
    if (last && last.type === type && type === 'plain') last.text += part
    else tokens.push({ type, text: part })
  }
  const lower = language === 'sql'
  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    const line = config.line.find((prefix) => rest.startsWith(prefix))
    if (line) {
      const end = text.indexOf('\n', i)
      const stop = end < 0 ? text.length : end
      push('comment', text.slice(i, stop))
      i = stop
      continue
    }
    const block = config.block.find(([open]) => rest.startsWith(open))
    if (block) {
      const end = text.indexOf(block[1], i + block[0].length)
      const stop = end < 0 ? text.length : end + block[1].length
      push('comment', text.slice(i, stop))
      i = stop
      continue
    }
    if (language === 'md') {
      const lineEnd = text.indexOf('\n', i)
      const stop = lineEnd < 0 ? text.length : lineEnd
      const lineText = text.slice(i, stop)
      if (/^\s{0,3}#{1,6}\s/.test(lineText) || /^\s{0,3}(?:```|~~~)/.test(lineText)) {
        push('keyword', lineText)
        i = stop
        continue
      }
    }
    const ch = text[i]
    const quote = config.quotes.find((q) => text.startsWith(q, i))
    if (quote) {
      const end = scanQuoted(text, i, quote)
      push('string', text.slice(i, end))
      i = end
      continue
    }
    if (/[0-9]/.test(ch) && !word(text[i - 1])) {
      const match =
        /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(
          rest,
        )
      if (match) {
        push('number', match[0])
        i += match[0].length
        continue
      }
    }
    if (/[\p{L}_$]/u.test(ch)) {
      let end = i + 1
      while (end < text.length && /[\p{L}\p{N}_$]/u.test(text[end])) end++
      const value = text.slice(i, end)
      push(keywords.has(lower ? value.toLowerCase() : value) ? 'keyword' : 'plain', value)
      i = end
      continue
    }
    if (/[{}()[\];,.:]/.test(ch)) {
      push('punct', ch)
      i++
      continue
    }
    if (/[+\-*/%=<>!&|?~^@]/.test(ch)) {
      let end = i + 1
      while (end < text.length && /[+\-*/%=<>!&|?~^@]/.test(text[end])) end++
      push('operator', text.slice(i, end))
      i = end
      continue
    }
    push('plain', ch)
    i++
  }
  return tokens
}

export function findMatches(
  text: string,
  query: string,
  options: { caseSensitive?: boolean; wholeWord?: boolean } = {},
) {
  const matches: { start: number; end: number }[] = []
  if (!query) return matches
  const haystack = options.caseSensitive ? text : text.toLowerCase()
  const needle = options.caseSensitive ? query : query.toLowerCase()
  let from = 0
  while (from <= haystack.length - needle.length) {
    const found = haystack.indexOf(needle, from)
    if (found < 0) break
    const end = found + needle.length
    if (!options.wholeWord || (!word(text[found - 1]) && !word(text[end])))
      matches.push({ start: found, end })
    from = found + Math.max(1, needle.length)
  }
  return matches
}

export function replaceAll(
  text: string,
  query: string,
  replacement: string,
  options: { caseSensitive?: boolean; wholeWord?: boolean } = {},
) {
  const matches = findMatches(text, query, options)
  if (!matches.length) return { text, count: 0 }
  let output = ''
  let last = 0
  for (const match of matches) {
    output += text.slice(last, match.start) + replacement
    last = match.end
  }
  output += text.slice(last)
  return { text: output, count: matches.length }
}

export function replaceRange(text: string, start: number, end: number, replacement: string) {
  return text.slice(0, start) + replacement + text.slice(end)
}

const lineStart = (text: string, offset: number) => text.lastIndexOf('\n', offset - 1) + 1

export function leadingWhitespace(line: string) {
  return /^[ \t]*/.exec(line)?.[0] ?? ''
}

export function autoIndent(
  text: string,
  start: number,
  end: number,
  language: Language,
  unit = '  ',
) {
  const begin = lineStart(text, start)
  const before = text.slice(begin, start)
  const indent = leadingWhitespace(before)
  const trimmed = before.trimEnd()
  const opens = /[{([]$/.test(trimmed) || (language === 'py' && /:$/.test(trimmed))
  const extra = opens ? unit : ''
  const insertion = '\n' + indent + extra
  const caret = start + 1 + indent.length + extra.length
  return {
    text: text.slice(0, start) + insertion + text.slice(end),
    start: caret,
    end: caret,
  }
}

export function indentSelection(
  text: string,
  start: number,
  end: number,
  outdent: boolean,
  unit = '  ',
) {
  if (start === end && !outdent) {
    return {
      text: text.slice(0, start) + unit + text.slice(end),
      start: start + unit.length,
      end: start + unit.length,
    }
  }
  if (start === end && outdent) {
    const begin = lineStart(text, start)
    const cut = text.slice(begin).match(/^(?: {1,2}|\t)/)?.[0].length ?? 0
    if (!cut) return { text, start, end }
    return {
      text: text.slice(0, begin) + text.slice(begin + cut),
      start: Math.max(begin, start - cut),
      end: Math.max(begin, end - cut),
    }
  }
  const from = lineStart(text, start)
  let to = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end)
  if (to < 0) to = text.length
  const block = text.slice(from, to)
  const lines = block.split('\n')
  let removedFirst = 0
  let removedTotal = 0
  const next = lines
    .map((line, index) => {
      if (outdent) {
        const cut = outdent ? (line.match(/^ {1,2}|\t/)?.[0].length ?? 0) : 0
        if (index === 0) removedFirst = cut
        removedTotal += cut
        return line.slice(cut)
      }
      return unit + line
    })
    .join('\n')
  return {
    text: text.slice(0, from) + next + text.slice(to),
    start: outdent ? Math.max(from, start - removedFirst) : start + unit.length,
    end: outdent ? Math.max(from, end - removedTotal) : end + unit.length * lines.length,
  }
}
