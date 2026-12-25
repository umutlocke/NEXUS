import { it, expect } from 'vitest'
import { checks, report, type Results } from '../shared/beta'
import { parseReport, compareReports } from '../shared/beta-compare'
import { summary, issueDraft, nextStep } from '../shared/beta-followup'
const build = { version: '0.9.0-beta.1', platform: 'win32', arch: 'x64', packaged: true }
const pair = (a: Results, b: Results) =>
  compareReports(parseReport(report(build, a)), parseReport(report(build, b)))
it('liefert für die Gegenprobe Hinweise für die richtige Seite', () => {
  const comparison = pair(
    { start: 'Bestanden', board: 'Blockiert', team: 'Fehler' },
    { start: 'Fehler', board: 'Fehler', team: 'Fehler' },
  )
  const steps = (id: string) => nextStep(comparison.rows.find((r) => r.id === id)!)
  expect(steps('start')).toMatch(/Rechner B.*Rechner A/)
  expect(steps('board')).toMatch(/Rechner B.*Rechner A.*Voraussetzung/)
  expect(steps('team')).toContain('beiden Rechnern')
  expect(steps('review')).toContain('Modellkontingent')
  expect(steps('board')).not.toContain('Modellkontingent')
})
it('begrenzt den Entwurf auf ein einzelnes Problem', () => {
  const comparison = pair(
    { notes: 'Fehler', chat: 'Blockiert', team: 'Bestanden' },
    { stop: 'Fehler', team: 'Bestanden' },
  )
  const text = issueDraft(comparison, 'notes')
  expect(text).toContain('Wissen und Suche')
  expect(text).toContain('0.9.0-beta.1')
  expect(text).not.toMatch(/Abbruch|Gruppenchat|Blockiert/)
  expect(issueDraft(comparison, 'chat')).toContain('fehlende Voraussetzung')
  expect(() => issueDraft(comparison, 'team')).toThrow()
  expect(() => issueDraft(comparison, 'board')).toThrow()
})
it('verwechselt gemeinsame Fehler nicht mit erfolgreichen Prüfungen', () => {
  const comparison = pair({ stop: 'Fehler' }, { stop: 'Fehler' })
  expect(summary(comparison)).toContain('0 von 11 gemeinsam bestanden · 0 abweichend')
  expect(summary(comparison)).toContain('Herkunft prüfen')
  expect(issueDraft(comparison, 'stop')).toContain('Herkunft prüfen')
  expect(summary(comparison)).toContain('**Abbruch**')
  expect(() => parseReport(summary(comparison))).toThrow()
})
it('zeigt bei vollständig positiven Berichten keine weiteren Aufgaben', () => {
  const all = Object.fromEntries(checks.map(([id]) => [id, 'Bestanden']))
  expect(summary(pair(all, all))).toContain('Keine weiteren Prüfpunkte')
})
