import { afterEach, expect, it, vi } from 'vitest'
import { cliArgs, codexLocks, failureCause, missingOptions } from '../core/cli-contract'
import { Providers, parse } from '../core/providers'

afterEach(() => {
  vi.unstubAllEnvs()
})

it.each(['codex', 'claude'] as const)('vergleicht alle festen Optionen von %s', (p) => {
  const options = cliArgs(p).filter((arg) => arg.startsWith('--'))
  const help = options.map((option) => '  ' + option + ' <WERT>  Beschreibung').join('\n')
  expect(options.length).toBeGreaterThan(5)
  expect(missingOptions(p, help)).toEqual([])
  expect(missingOptions(p, '')).toEqual(options)
})

it('erkennt fehlende Codex-Optionen und verwechselt keine ähnlichen Namen', () => {
  const help = cliArgs('codex').join('\n').replace('--web-search', '--web-search-mode')
  expect(missingOptions('codex', help)).toEqual(['--web-search'])
})

it('setzt Modell und Denkstufe vor die Eingabe über stdin', () => {
  const args = cliArgs('codex', 'test-model', 'low')
  expect(args.slice(0, 5)).toEqual(['exec', '--effort', 'low', '--model', 'test-model'])
  expect(args.at(-1)).toBe('-')
  expect(cliArgs('codex')).not.toContain('--effort')
})

it('meldet eine CLI ohne die benötigten Optionen nicht als bereit und startet keinen Auftrag', async () => {
  // Node beantwortet --version und --help, kennt aber keine der Claude-Optionen.
  vi.stubEnv('NEXUS_CLAUDE', process.execPath)
  const providers = new Providers(process.cwd())
  expect(await providers.probe('claude')).toMatchObject({
    ready: false,
    label: 'CLI aktualisieren',
    version: process.versions.node,
  })
  await expect(
    providers.invoke('claude', 'Test', new AbortController().signal, vi.fn()),
  ).rejects.toThrow('Claude Code ist nicht bereit: CLI aktualisieren.')
}, 15000)

it.each([
  ["error: unexpected argument '--web-search' found", 'CLI aktualisieren'],
  ["error: unknown option '--safe-mode'", 'CLI aktualisieren'],
  ["You've hit your usage limit. Try again later.", 'Kontingent'],
  ['exceeded retry limit, last status: 429 Too Many Requests', 'begrenzt'],
  ['Not logged in. Run `codex login`', 'neu anmelden'],
  ["There's an issue with the selected model (x).", 'Modell'],
  ['Prompt is too long', 'zu lang'],
  ['Selected model is at capacity. Please try a different model.', 'überlastet'],
  ['Unable to connect to API (ECONNREFUSED)', 'Keine Verbindung'],
])('ordnet „%s“ ein', (message, expected) => {
  expect(failureCause(message)).toContain(expected)
})

it('gibt keine Rohdaten der CLI weiter und bevorzugt die strukturierte Meldung', () => {
  const secret = 'C:\\Users\\privat\\geheim token=abc123'
  expect(failureCause(secret)).toBeUndefined()
  expect(failureCause('401 Unauthorized ' + secret)).not.toMatch(/privat|abc123/)
  expect(failureCause('Prompt is too long', 'connection reset')).toContain('zu lang')
})

it('nennt die Ursache auch bei unvollständigen Antworten', () => {
  const codex = [
    { type: 'error', message: 'Reconnecting: stream disconnected' },
    { type: 'turn.failed', error: { message: "You've hit your usage limit. C:\\privat" } },
  ]
  const run = () => parse('codex', codex.map((row) => JSON.stringify(row)).join('\n'))
  expect(run).toThrow('Kontingent')
  expect(run).not.toThrow('privat')
  const claude = {
    type: 'result',
    subtype: 'success',
    is_error: true,
    result: 'Prompt is too long',
  }
  expect(() => parse('claude', JSON.stringify(claude))).toThrow('zu lang')
})

it('sperrt Dateiwerkzeuge von Codex und schaltet nur bekannte Funktionen ab', () => {
  const row = (name: string, state = 'stable') => name.padEnd(40) + state.padEnd(19) + 'true'
  const list = [row('apps'), row('neu', 'under development'), row('shell_tool')]
  expect(codexLocks(list.join('\n'))).toBeUndefined()
  expect(codexLocks('')).toBeUndefined()
  const locks = codexLocks([...list, row('unified_exec'), row('view_image')].join('\r\n'))
  expect(locks).toEqual(['shell_tool', 'unified_exec', 'view_image', 'apps'])
  const args = cliArgs('codex', '', undefined, locks)
  for (const name of locks!) expect(args[args.indexOf(name) - 1]).toBe('--disable')
  expect(args.join(' ')).toContain('--sandbox read-only')
})

it('sperrt Dateiwerkzeuge auch ohne übergebene Liste', () => {
  const args = cliArgs('codex').join(' ')
  for (const name of ['shell_tool', 'unified_exec', 'view_image'])
    expect(args).toContain('--disable ' + name)
  expect(cliArgs('claude').join(' ')).toContain('--tools  --permission-mode')
})
