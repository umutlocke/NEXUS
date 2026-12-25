import type { Fact } from './graph'
import { view, initial } from './views'
export const formats = ['json', 'md', 'csv', 'html'] as const
export type Format = (typeof formats)[number]
export function snapshot(items: Fact[]) {
  return items.map(({ status, ...fact }) => fact).sort((a, b) => a.at - b.at)
}
// Only dated events up to the playhead are visible. No bridge or command executor.
export function replay(tape: Fact[], count: number, messages: boolean) {
  const facts = tape.slice(0, Math.max(0, Math.floor(count)))
  return view({ facts, points: [], links: [] }, { ...initial, messages }).scene
}
const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function csv(s: string) {
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(s) ? "'" + s : s
  return '"' + safe.replaceAll('"', '""') + '"'
}
export function serialize(items: Fact[], format: Format) {
  const rows = items.map((f) => [
    new Date(f.at).toISOString(),
    f.channel ?? '',
    f.from.name,
    f.to.name,
    f.relation,
    f.text,
  ])
  if (format === 'json') return JSON.stringify(items, null, 2)
  if (format === 'csv')
    return (
      '\uFEFF' +
      [['Zeit (UTC)', 'Kontext', 'Von', 'An', 'Beziehung', 'Inhalt'], ...rows]
        .map((row) => row.map(csv).join(','))
        .join('\r\n')
    )
  const body = rows
    .map(([time, channel, from, to, kind, text]) =>
      [time + ' · ' + channel, from + ' → ' + to + ' · ' + kind, text].join('\n'),
    )
    .join('\n\n')
  if (format === 'md')
    return (
      '# NEXUS · Zeitleiste\n\n' +
      body
        .split(/\r\n?|\n/)
        .map((line) => '    ' + line)
        .join('\n')
    )
  return (
    '<!doctype html><html lang="de"><meta charset="utf-8"><title>NEXUS · Zeitleiste</title><h1>NEXUS · Zeitleiste</h1><pre style="white-space:pre-wrap">' +
    escapeText(body) +
    '</pre></html>'
  )
}
