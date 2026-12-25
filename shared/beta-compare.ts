import { checks, choices, identify, report, type Build, type Check, type Result } from './beta'

export const maxReportBytes = 16 * 1024
export type TestReport = { build: Build; results: Record<Check, Result> }
const invalid = () =>
  Error('Ungültiger Bericht. Bitte die unveränderte Markdown-Datei aus NEXUS auswählen.')

// Only the canonical export is accepted. No Markdown, links or HTML are interpreted.
export function parseReport(raw: string): TestReport {
  if (new TextEncoder().encode(raw).byteLength > maxReportBytes)
    throw Error('Bericht größer als 16 KiB.')
  const text = raw
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n')
    .replace(/\n?$/, '\n')
  const lines = text.split('\n')
  const [version, system, arch, kind] = (lines[2] ?? '').split(' · ')
  if (!version || version === 'unbekannt' || !['arm64', 'x64', 'unbekannt'].includes(arch))
    throw invalid()
  const build: Build = {
    version,
    platform: system === 'Windows' ? 'win32' : system === 'macOS' ? 'darwin' : 'other',
    arch,
    packaged: kind === 'Paket',
  }
  const results = {} as Record<Check, Result>
  for (const [i, [id, title]] of checks.entries()) {
    const value = choices.find((option) => lines[i + 8] === '| ' + title + ' | ' + option + ' |')
    if (!value) throw invalid()
    results[id] = value
  }
  if (text !== report(build, results)) throw invalid()
  return { build, results }
}

export async function readReport(file: Blob) {
  if (file.size > maxReportBytes) throw Error('Bericht größer als 16 KiB.')
  let text: string
  try {
    text = await file.text()
  } catch {
    throw Error('Datei konnte nicht gelesen werden.')
  }
  return parseReport(text)
}

export const order = ['Fehler', 'Blockiert', 'Offen', 'Bestanden'] as const
export function compareReports(a: TestReport, b: TestReport) {
  if (a.build.version !== b.build.version)
    throw Error('Unterschiedliche Versionen. Wähle zwei Berichte derselben NEXUS-Version.')
  if (a.build.packaged !== b.build.packaged)
    throw Error(
      'Unterschiedliche Startarten. Vergleiche zwei Pakete oder zwei Entwicklungsversionen.',
    )
  const rows = checks
    .map(([id, title, help, online]) => {
      const left = a.results[id],
        right = b.results[id]
      const group = order.find((status) => status === left || status === right)!
      return { id, title, help, online: !!online, left, right, group, different: left !== right }
    })
    .sort(
      (x, y) =>
        order.indexOf(x.group) - order.indexOf(y.group) ||
        Number(x.different) - Number(y.different),
    )
  const differences = rows.filter((r) => r.different).length
  return {
    a: identify(a.build),
    b: identify(b.build),
    rows,
    differences,
    identical: !differences && identify(a.build) === identify(b.build),
  }
}
export type Comparison = ReturnType<typeof compareReports>
