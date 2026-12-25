import { z } from 'zod'

export const checks = [
  [
    'start',
    'Start und Anmeldung',
    'App öffnen und „Verbindungen prüfen“ wählen. Beide CLI-Status müssen sichtbar sein.',
  ],
  [
    'team',
    'Profile und Rechte',
    'Eine Testposition mit gesperrtem Onlinezugriff anlegen. Ein zugeordnetes Profil darf keinen Auftrag senden.',
  ],
  [
    'notes',
    'Wissen und Suche',
    'Eine Testnotiz ändern, per Wortanfang suchen und die frühere Fassung öffnen.',
  ],
  [
    'board',
    'Aufgaben',
    'Eine Karte anlegen und bearbeiten. Änderungen müssen nach erneutem Öffnen sichtbar sein.',
  ],
  [
    'graph',
    'Graph',
    'Eine Testnotiz im Graphen freigeben. Titel prüfen, Freigabe zurücknehmen und Ansicht erneut öffnen.',
  ],
  [
    'terminal',
    'Terminal',
    'In einem neuen Terminal „echo NEXUS“ eingeben. Ausgabe prüfen und Tab schließen.',
  ],
  [
    'restart',
    'Neustart',
    'App schließen, neu starten und Testnotiz sowie Aufgabenkarte wiederfinden.',
  ],
  [
    'direct',
    'Direktauftrag',
    'Eine Rechenfrage senden. Eine passende Antwort und den Status „Abgeschlossen“ prüfen.',
    true,
  ],
  [
    'review',
    'Review',
    'Beide Anbieter wählen und eine Testfrage prüfen lassen. Entwurf und getrennte Prüfung müssen erscheinen.',
    true,
  ],
  [
    'stop',
    'Abbruch',
    'Während einer längeren Antwort stoppen. Der Status muss „Gestoppt“ anzeigen. Die Vorschau darf nicht im Verlauf bleiben.',
    true,
  ],
  [
    'chat',
    'Gruppenchat',
    'Zwei Testprofile ansprechen. Beide Zustellungen und den zugehörigen Thread prüfen.',
    true,
  ],
] as const
const result = z.enum(['Offen', 'Bestanden', 'Fehler', 'Blockiert'])
export const choices = result.options
export type Result = z.infer<typeof result>
export type Check = (typeof checks)[number][0]
export type Results = Partial<Record<Check, Result>>
export type Build = {
  version: string
  platform: string
  arch: string
  packaged: boolean
}
export function identify(build: Build) {
  const version = /^\d{1,5}\.\d{1,5}\.\d{1,5}(?:-beta\.\d{1,5})?$/.test(build.version)
    ? build.version
    : 'unbekannt'
  const system =
    build.platform === 'win32' ? 'Windows' : build.platform === 'darwin' ? 'macOS' : 'Sonstiges'
  const arch = build.arch === 'x64' || build.arch === 'arm64' ? build.arch : 'unbekannt'
  return [version, system, arch, build.packaged ? 'Paket' : 'Entwicklung'].join(' · ')
}

export function readChecks(raw: string | null): Results {
  const saved: Results = {}
  if (!raw) return saved
  const obj = JSON.parse(raw)
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error('Ungültige Testliste')
  for (const [id] of checks) {
    if (Object.hasOwn(obj, id)) saved[id] = result.parse(obj[id])
  }
  return saved
}

export function countChecks(saved: Results) {
  const counts = { Offen: 0, Bestanden: 0, Fehler: 0, Blockiert: 0 }
  for (const [id] of checks) counts[saved[id] ?? 'Offen']++
  return counts
}

export function report(build: Build, saved: Results) {
  const rows = checks.map(([id, title]) => {
    const value = result.safeParse(saved[id])
    return '| ' + title + ' | ' + (value.success ? value.data : 'Offen') + ' |'
  })
  return [
    '# NEXUS · Beta-Test',
    '',
    identify(build),
    '',
    'Manuelle Bewertung auf einem Rechner.',
    '',
    '| Test | Ergebnis |',
    '|---|---|',
    ...rows,
    '',
  ].join('\n')
}
