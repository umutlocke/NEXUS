import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { address, inline, parse, revealed } from '../ui/markdown'
import { MessageText } from '../ui/message'
import { answer, question } from './message-demo.mjs'

const html = (text: string) => renderToStaticMarkup(createElement(MessageText, { text }))

it('liest Überschriften, Listen, Zitate, Tabellen, Linien und Code', () => {
  expect(parse('# A #\nText\n\n---\n> Zitat\n> - Punkt')).toEqual([
    { type: 'heading', level: 1, text: 'A' },
    { type: 'text', text: 'Text' },
    { type: 'line' },
    {
      type: 'quote',
      blocks: [
        { type: 'text', text: 'Zitat' },
        { type: 'list', items: [{ blocks: [{ type: 'text', text: 'Punkt' }] }] },
      ],
    },
  ])
  expect(parse('```js title=x\nconst a = `1`\n\n# kein Titel\n```\ndanach')).toEqual([
    { type: 'code', lang: 'js', text: 'const a = `1`\n\n# kein Titel' },
    { type: 'text', text: 'danach' },
  ])
  expect(parse('| A \\| B | C |\n|:--|--:|\n| 1 | 2 | 3 |\n| x |\nEnde')).toEqual([
    {
      type: 'table',
      align: ['left', 'right'],
      head: ['A | B', 'C'],
      rows: [['1', '2'], ['x']],
    },
    { type: 'text', text: 'Ende' },
  ])
})
it('liest verschachtelte, nummerierte und abhakbare Listen', () => {
  const [list, after] = parse(
    '3. Drei\n   ```\n   code\n   ```\n4. Vier\n  - [x] fertig\n  - [ ] offen\n\n\n5. Fünf\nDanke',
  )
  expect(list).toMatchObject({
    type: 'list',
    start: 3,
    items: [
      { blocks: [{ text: 'Drei' }, { type: 'code', text: 'code' }] },
      { blocks: [{ text: 'Vier' }, { type: 'list', items: [{ done: true }, { done: false }] }] },
      { blocks: [{ text: 'Fünf' }] },
    ],
  })
  expect(after).toEqual({ type: 'text', text: 'Danke' })
  expect(parse('Seit\n2026. gilt das')).toHaveLength(1)
  expect(parse('- a\n* b')).toHaveLength(2)
})
it('lässt gewöhnlichen Text unverändert', () => {
  for (const text of [
    '2*3*4 und 2 * 3',
    'datei_name_neu und __init__.py_',
    'a < b && c > d',
    'C:\\x.txt',
    'Preis: 5 ** 2',
    '[offen] (x) ![',
    'Zeile 1\n  eingerückt',
    '#hashtag',
    'a **** b',
    '5 | 6',
    'https://',
  ])
    expect(html(text), text).toContain(
      '<p>' +
        text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') +
        '</p>',
    )
})
it('liest Hervorhebungen und Code im Text', () => {
  expect(html('**a *b* c** ~~d~~ _f_ ***g***')).toContain(
    '<strong>a <em>b</em> c</strong> <del>d</del> <em>f</em> <strong><em>g</em></strong>',
  )
  expect(inline('`` a`b `` \\*x\\*')).toEqual([{ type: 'code', text: 'a`b' }, ' *x*'])
  expect(inline('**offen und `auch')).toEqual(['**', 'offen und `auch'])
  expect(html('|A|\n|-|\n|x<br>y<b>|')).toContain('x<br/>y&lt;b&gt;')
})
it('zeigt Adressen vollständig, aber nie als Verweis', () => {
  const page = html(
    '[Bank](https://bank.test@böse.test/a_(b)) https://a.test/x). ![Foto](https://a.test/p.png "t")',
  )
  expect(page).not.toMatch(/<(a|img)[ >]/)
  expect(page).toContain('https://bank.test@xn--bse-sna.test/a_(b)')
  expect(page).toContain('<span>https://a.test/x</span>')
  expect(page).toContain('Bild nicht geladen · Foto')
  expect(address('https://a.test/\u202egnp.exe')).not.toContain('\u202e')
  for (const bad of [
    'javascript:alert(1)',
    'JaVaScript:x',
    'data:text/html,x',
    'file:///c:/x',
    'x',
  ])
    expect(html(`[Klick](${bad})`), bad).toContain(`<p>[Klick](${bad})</p>`)
})
it('übernimmt kein HTML und zeigt versteckte Zeichen im Code', () => {
  const evil =
    '<img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:x">y</a><iframe src="https://a.test"></iframe>'
  for (const text of [
    evil,
    `# ${evil}`,
    `- ${evil}`,
    `> ${evil}`,
    `|${evil}|\n|-|\n|${evil}|`,
    `\`\`\`${evil}\n${evil}`,
    `**${evil}**`,
    `[${evil}](https://a.test)`,
  ]) {
    const page = html(text)
    expect(page, text).not.toMatch(/<(img|script|a|iframe|form|style|object)[ >]/i)
    expect(page.replace(/<[^>]*>/g, ''), text).toContain('onerror')
  }
  expect(revealed('a\u202eb\u200bc')).toBe('a⟨U+202E⟩b⟨U+200B⟩c')
})
it('verliert beim Anwachsen einer Antwort keinen Text', () => {
  const words = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '')
  for (const text of [question, answer])
    for (let end = 1; end <= text.length; end += 7) {
      const part = text.slice(0, end)
      const shown = words(
        html(part)
          .replace(/<svg.*?<\/svg>/g, '')
          .replace(/<[^>]*>/g, ''),
      )
      // List numbers and the language of a code block are shown in another form.
      const last = words(
        part
          .split('\n')
          .at(-1)!
          .replace(/^(\s*\d+\.?|\s*- \[[x ]?\]?|```.*)/, ''),
      ).slice(0, 8)
      expect(shown, 'bis ' + end).toContain(last)
    }
  expect(parse('```py\nprint(1)')).toEqual([{ type: 'code', lang: 'py', text: 'print(1)' }])
})
it('bleibt bei feindlichen Eingaben mit 48.000 Zeichen schnell', () => {
  const fill = (s: string) => s.repeat(Math.ceil(48000 / s.length)).slice(0, 48000)
  const inputs = [
    ...['*', '**a ', '*a **b ', 'a* ', '_a ', '~~a', '`', '` ``', '`a', '[', '![', '[a](', '[[a]'],
    ...[
      '>',
      '> ',
      '- ',
      '  - a\n',
      '|',
      '|\n',
      '#',
      '# ',
      '\\',
      '<br>',
      'https://a',
      'https://a.b/(',
      '\n',
    ],
    ...['```\n', '~~~', '1. a\n', ' ', '-', '- - ', '[a](https://a.b/(c) ', '**a **b c** '],
  ].map(fill)
  // Wide head with many short rows, and deep nesting.
  inputs.push('|a'.repeat(8000) + '\n' + '|-'.repeat(8000) + '\n' + '|\n'.repeat(8000))
  inputs.push(Array.from({ length: 300 }, (_, i) => ' '.repeat(i * 2) + '- a').join('\n'))
  inputs.push('# ' + ' '.repeat(40000) + 'x' + ' #'.repeat(2000))
  for (const text of inputs) {
    const start = performance.now()
    const count = (blocks: ReturnType<typeof parse>): number =>
      blocks.reduce((sum, b) => {
        if (b.type === 'text' || b.type === 'heading') return sum + inline(b.text).length
        if (b.type === 'quote') return sum + count(b.blocks)
        if (b.type === 'list') return sum + b.items.reduce((n, x) => n + 1 + count(x.blocks), 0)
        if (b.type === 'table') return sum + [b.head, ...b.rows].flat().length
        return sum + 1
      }, 0)
    expect(count(parse(text))).toBeLessThanOrEqual(50000)
    expect(performance.now() - start, JSON.stringify(text.slice(0, 20))).toBeLessThan(1000)
  }
})
