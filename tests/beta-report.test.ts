import { it, expect } from 'vitest'
import { readChecks, checks, countChecks, identify, report, type Results } from '../shared/beta'

const build = { version: '0.9.0-beta.1', platform: 'darwin', arch: 'arm64', packaged: true }
it('trennt Pakete, Versionen und Betriebssysteme', () => {
  expect(identify(build)).toBe('0.9.0-beta.1 · macOS · arm64 · Paket')
  for (const override of [
    { version: '0.8.2' },
    { platform: 'win32' },
    { arch: 'x64' },
    { packaged: false },
  ]) {
    expect(identify({ ...build, ...override })).not.toBe(identify(build))
  }
})
it('liest nur bekannte Prüfungen und bewertet offene und blockierte Punkte getrennt', () => {
  const results = readChecks(
    '{"team":"Blockiert","graph":"Bestanden","private":"vertraulich","chat":"Fehler"}',
  )
  expect(results).toEqual({ team: 'Blockiert', graph: 'Bestanden', chat: 'Fehler' })
  expect(countChecks(results)).toEqual({
    Blockiert: 1,
    Bestanden: 1,
    Fehler: 1,
    Offen: checks.length - 3,
  })
  expect(countChecks(readChecks(null)).Offen).toBe(checks.length)
  expect(new Set(checks.map(([id]) => id)).size).toBe(checks.length)
})
it('erkennt beschädigte lokale Daten', () => {
  for (const raw of ['{', 'null', '[]', '{"start":"Freitext"}'])
    expect(() => readChecks(raw)).toThrow()
})
it('gibt ausschließlich feste Prüftitel und zulässige Werte aus', () => {
  const injected = JSON.parse('{"start":"geheim","team":"Fehler","person":"geheim"}') as Results
  const text = report({ ...build, version: 'geheim', platform: 'geheim', arch: 'geheim' }, injected)
  expect(text).not.toContain('geheim')
  expect(text).toContain('| Profile und Rechte | Fehler |')
  expect(text).toContain('| Start und Anmeldung | Offen |')
})
