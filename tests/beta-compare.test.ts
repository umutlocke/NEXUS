import { expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { checks, choices, report, type Results } from '../shared/beta'
import { parseReport, readReport, compareReports, maxReportBytes } from '../shared/beta-compare'
const win = { version: '0.9.0-beta.1', platform: 'win32', arch: 'x64', packaged: true }
const mac = { ...win, platform: 'darwin', arch: 'arm64' }
const sample = (results: Results = {}, build = win) => parseReport(report(build, results))

it('vergleicht zwei feste Beispielberichte aus dem Format der ersten Beta', () => {
  const load = (side: string) =>
    parseReport(
      readFileSync(new URL('./fixtures/beta/Beispiel-' + side + '.md', import.meta.url), 'utf8'),
    )
  const { rows, differences } = compareReports(load('A'), load('B'))
  expect(differences).toBe(1)
  expect(rows.filter((r) => r.group === 'Bestanden')).toHaveLength(5)
  expect(rows.filter((r) => r.group === 'Offen')).toHaveLength(4)
  expect(rows[0]).toMatchObject({ id: 'notes', left: 'Fehler', right: 'Bestanden' })
  expect(rows[1]).toMatchObject({ id: 'board', left: 'Blockiert', right: 'Blockiert' })
})
it('liest bisherige Exporte mit BOM, Windows-Zeilen und fehlendem letzten Umbruch', () => {
  const text = report(mac, { board: 'Fehler', graph: 'Blockiert' })
  const read = parseReport('\uFEFF' + text.trimEnd().replaceAll('\n', '\r\n'))
  expect(read.build).toEqual(mac)
  expect(report(read.build, read.results)).toEqual(text)
  expect(Object.keys(read.results)).toHaveLength(checks.length)
})
it('verwirft fremde Felder, doppelte Zeilen, fehlende Prüfungen und aktive Inhalte', () => {
  const source = report(win, {})
  for (const text of [
    source + '[Link](https://example.com)',
    source.replace('Windows', '<img>'),
    source.replace('Aufgaben', 'Graph'),
    source.replace('Offen', 'offen'),
    source.replace('0.9.0-beta.1', 'unbekannt'),
    source.replace('| Review | Offen |\n', ''),
    source + '\n',
    '',
  ]) {
    expect(() => parseReport(text)).toThrow('Ungültiger Bericht')
  }
})
it('begrenzt die Dateigröße vor dem Lesen und gibt keine Pfade aus', async () => {
  const text = vi.fn()
  await expect(readReport({ size: maxReportBytes + 1, text } as unknown as Blob)).rejects.toThrow(
    '16 KiB',
  )
  expect(text).not.toHaveBeenCalled()
  await expect(
    readReport({
      size: 1,
      text: async () => {
        throw Error('privat')
      },
    } as Blob),
  ).rejects.toThrow('Datei konnte nicht gelesen werden.')
  await expect(readReport(new Blob([report(win, {})]))).resolves.toEqual(sample())
})
it('sperrt den Vergleich bei Versions- und Startartwechseln', () => {
  expect(() => compareReports(sample(), sample({}, { ...win, version: '0.9.0-beta.2' }))).toThrow(
    'Versionen',
  )
  expect(() => compareReports(sample(), sample({}, { ...mac, packaged: false }))).toThrow(
    'Startarten',
  )
})
it('wertet alle 16 Kombinationen symmetrisch aus und zählt nur zwei Erfolge als bestanden', () => {
  for (const left of choices)
    for (const right of choices) {
      const c = compareReports(sample({ start: left }), sample({ start: right }, mac))
      const row = c.rows.find((r) => r.id === 'start')!
      expect(row.different).toBe(left !== right)
      expect(row.group).toBe(
        [left, right].includes('Fehler')
          ? 'Fehler'
          : [left, right].includes('Blockiert')
            ? 'Blockiert'
            : [left, right].includes('Offen')
              ? 'Offen'
              : 'Bestanden',
      )
      expect(c.differences).toBe(Number(left !== right))
      expect(c.identical).toBe(false)
    }
})
it('priorisiert gemeinsame Fehler und warnt bei identischen Berichten', () => {
  const a = sample({ start: 'Bestanden', notes: 'Fehler', chat: 'Fehler', board: 'Blockiert' })
  const b = sample({ start: 'Bestanden', chat: 'Fehler' }, mac)
  expect(
    compareReports(a, b)
      .rows.slice(0, 3)
      .map((r) => r.id),
  ).toEqual(['chat', 'notes', 'board'])
  expect(compareReports(a, b).rows.at(-1)?.id).toBe('start')
  expect(compareReports(a, a).identical).toBe(true)
})
