import { expect, it } from 'vitest'
import {
  autoIndent,
  detectEol,
  detectLanguage,
  findMatches,
  indentSelection,
  lineColumnAt,
  lineCount,
  normalizeNewlines,
  offsetAt,
  replaceAll,
  replaceRange,
  restoreLineEndings,
  tokenize,
  type Language,
} from '../shared/editor-text'

it('erkennt Sprache, Zeilenenden und normalisiert ohne Informationsverlust', () => {
  expect(detectLanguage('src/app.tsx')).toBe('ts')
  expect(detectLanguage('README.md')).toBe('md')
  expect(detectLanguage('unbekannt.xyz')).toBe('text')
  expect(detectEol('a\r\nb\r\n')).toBe('crlf')
  expect(detectEol('a\nb\n')).toBe('lf')
  expect(detectEol('a\r\nb\nc\r\n')).toBe('mixed')
  expect(detectEol('ohne')).toBe('none')
  expect(normalizeNewlines('a\r\nb\rc\n')).toBe('a\nb\nc\n')
})

it('erhält Kodierung, BOM und gemischte Zeilenenden beim Zurückschreiben', () => {
  const original = '\uFEFFa\r\nb\nc\r\nd'
  expect(restoreLineEndings(normalizeNewlines(original), original)).toBe(original)
  const changed = normalizeNewlines(original).replace('b', 'B')
  expect(restoreLineEndings(changed, original)).toBe('\uFEFFa\r\nB\nc\r\nd')
  // Adding a line keeps existing endings and uses an original ending for the new line.
  expect(restoreLineEndings('a\nb\nneu\nc', original)).toBe('a\r\nb\nneu\r\nc')
  expect(restoreLineEndings('x\ny', 'x\r\ny\r\n')).toBe('x\r\ny')
  expect(restoreLineEndings('x\ny', '')).toBe('x\ny')
})

it('liefert Token, die den gesamten Text exakt ergeben', () => {
  const samples: [Language, string][] = [
    [
      'ts',
      '// Kommentar\nconst x: number = 42\nconst s = "Text \\" quot" + `vor${x}`\n/* block */\nif (x >= 1) return true',
    ],
    ['json', '{\n  "a": true,\n  "b": [1, 2.5, null]\n}'],
    ['css', '/* a */ .x { color: #fff; content: "y"; }'],
    ['html', '<!-- c --><div class="x">Text</div>'],
    ['md', '# Titel\n\n`code` und Text'],
    ['py', 'def f(x):\n    # hinweis\n    return x + 1'],
    ['sh', '#!/bin/sh\nexport A="b"'],
    ['yaml', 'a: true\n# c\nb: "x"'],
    ['sql', 'SELECT * FROM t -- hinweis\nWHERE x = 1'],
    ['text', 'einfach nur text'],
  ]
  for (const [language, text] of samples) {
    const tokens = tokenize(text, language)
    expect(tokens.map((token) => token.text).join('')).toBe(text)
    if (language !== 'text')
      expect(
        tokens.some(
          (token) =>
            token.type === 'keyword' || token.type === 'comment' || token.type === 'string',
        ),
      ).toBe(true)
  }
  const ts = tokenize('const a = "x" // c', 'ts')
  expect(ts.filter((t) => t.type === 'keyword').map((t) => t.text)).toEqual(['const'])
  expect(ts.find((t) => t.type === 'string')?.text).toBe('"x"')
  expect(ts.at(-1)).toMatchObject({ type: 'comment', text: '// c' })
  expect(tokenize('a\nb', 'text')).toEqual([{ type: 'plain', text: 'a\nb' }])
})

it('rechnet zwischen Offset und Zeile/Spalte um', () => {
  const text = 'eins\nzwei\n\nvier'
  expect(lineCount(text)).toBe(4)
  expect(lineColumnAt(text, 0)).toEqual({ line: 1, column: 1, offset: 0 })
  expect(lineColumnAt(text, 7)).toEqual({ line: 2, column: 3, offset: 7 })
  expect(lineColumnAt(text, 10)).toEqual({ line: 3, column: 1, offset: 10 })
  expect(lineColumnAt(text, 999)).toEqual({ line: 4, column: 5, offset: 15 })
  expect(offsetAt(text, 2, 3)).toBe(7)
  expect(offsetAt(text, 9, 1)).toBe(11)
  expect(offsetAt(text, 3, 99)).toBe(10)
})

it('findet, ersetzt einzeln und alle Treffer mit Optionen', () => {
  const text = 'Wort wort Wörter WORT'
  expect(findMatches(text, 'wort')).toHaveLength(3)
  expect(findMatches(text, 'wort', { caseSensitive: true })).toEqual([{ start: 5, end: 9 }])
  expect(findMatches(text, 'wort', { wholeWord: true })).toEqual([
    { start: 0, end: 4 },
    { start: 5, end: 9 },
    { start: 17, end: 21 },
  ])
  expect(findMatches(text, '')).toEqual([])
  const all = replaceAll(text, 'wort', 'W', { wholeWord: true })
  expect(all.count).toBe(3)
  expect(all.text).toBe('W W Wörter W')
  expect(replaceRange('abcdef', 1, 3, 'XY')).toBe('aXYdef')
  expect(replaceAll(text, 'fehlt', 'x').text).toBe(text)
})

it('rückt automatisch ein und aus', () => {
  const once = autoIndent('  if (x) {', 10, 10, 'ts')
  expect(once.text).toBe('  if (x) {\n    ')
  expect(once.start).toBe(15)
  const plain = autoIndent('    text', 8, 8, 'py')
  expect(plain.text).toBe('    text\n    ')
  const block = autoIndent('f(\n}', 2, 2, 'ts')
  expect(block.text).toBe('f(\n  \n}')
  expect(block.start).toBe(5)
  const tab = indentSelection('abc', 1, 1, false)
  expect(tab).toMatchObject({ text: 'a  bc', start: 3, end: 3 })
  const multi = indentSelection('a\nb\nc', 0, 3, false)
  expect(multi.text).toBe('  a\n  b\nc')
  const out = indentSelection('  a\n    b\nc', 0, 10, true)
  expect(out.text).toBe('a\n  b\nc')
  const singleOut = indentSelection('  abc', 4, 4, true)
  expect(singleOut).toMatchObject({ text: 'abc', start: 2, end: 2 })
  expect(indentSelection('abc', 0, 0, true).text).toBe('abc')
})
