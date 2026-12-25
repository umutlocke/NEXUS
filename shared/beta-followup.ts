import type { Comparison } from './beta-compare'
import type { Check, Result } from './beta'
type Row = Comparison['rows'][number]

function where(row: Row, state: Result) {
  return row.left === state && row.right === state
    ? 'Auf beiden Rechnern'
    : row.left === state
      ? 'Auf Rechner A'
      : 'Auf Rechner B'
}
export function nextStep(row: Row) {
  const steps: string[] = []
  if (row.group === 'Bestanden') return 'Auf beiden Rechnern bestanden.'
  if (row.left === 'Fehler' || row.right === 'Fehler')
    steps.push(
      where(row, 'Fehler') + ' die genauen Schritte und die beobachtete Abweichung festhalten.',
    )
  if (row.left === 'Blockiert' || row.right === 'Blockiert')
    steps.push(
      where(row, 'Blockiert') + ' die fehlende Voraussetzung klären und danach erneut prüfen.',
    )
  if (row.left === 'Offen' || row.right === 'Offen')
    steps.push(where(row, 'Offen') + ' die Prüfung nachholen.')
  if (row.group === 'Fehler' && (row.left === 'Bestanden' || row.right === 'Bestanden'))
    steps.push(
      where(row, 'Bestanden') + ' dieselben Schritte mit denselben Beispieldaten wiederholen.',
    )
  if (row.online) steps.push('Eine Wiederholung kann Modellkontingent verbrauchen.')
  return steps.join(' ')
}

function sources(c: Comparison) {
  return [
    '- A · ' + c.a,
    '- B · ' + c.b,
    ...(c.identical
      ? ['', 'Gleiche Berichte. Vor einer gemeinsamen Bewertung die Herkunft prüfen.']
      : []),
  ]
}
export function summary(c: Comparison) {
  const todo = c.rows.filter((r) => r.group !== 'Bestanden')
  return [
    '# NEXUS · Vergleich der Beta-Tests',
    '',
    ...sources(c),
    '',
    c.rows.length -
      todo.length +
      ' von ' +
      c.rows.length +
      ' gemeinsam bestanden · ' +
      c.differences +
      ' abweichend',
    '',
    '| Prüfung | A | B |',
    '|---|---|---|',
    ...c.rows.map((r) => '| ' + r.title + ' | ' + r.left + ' | ' + r.right + ' |'),
    '',
    '## Nächste Schritte',
    '',
    ...todo.map((r) => '- **' + r.title + '** · ' + nextStep(r)),
    ...(todo.length ? [] : ['Keine weiteren Prüfpunkte in diesen beiden Berichten.']),
    '',
  ].join('\n')
}

export function issueDraft(c: Comparison, id: Check) {
  const row = c.rows.find((row) => row.id === id)
  if (!row || !['Fehler', 'Blockiert'].includes(row.group))
    throw Error('Kein Fehler und keine Blockade für diesen Prüfpunkt.')
  return [
    '# [Beta] ' + row.title + ' · ' + row.group,
    '',
    '## Testumgebung',
    '',
    ...sources(c),
    '',
    '## Schritte zum Nachstellen',
    '',
    row.help,
    '',
    '1. [Ausgangslage mit Beispieldaten ergänzen]',
    '2. [Genauen Ablauf ergänzen]',
    '',
    '## Erwartetes Verhalten',
    '',
    '[Erwartetes Ergebnis ergänzen]',
    '',
    '## Tatsächliches Verhalten',
    '',
    '- A · ' + row.left,
    '- B · ' + row.right,
    '',
    '[Beobachtung ohne private Inhalte ergänzen]',
    '',
    '## Auswirkung und Häufigkeit',
    '',
    '[Auswirkung und Häufigkeit ergänzen]',
    '',
    '## Gegenprobe auf dem zweiten Rechner',
    '',
    nextStep(row),
    '',
  ].join('\n')
}
