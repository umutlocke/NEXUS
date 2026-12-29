import { it, expect, afterEach } from 'vitest'
import { History } from '../core/history'
import { Harness, type Invoke } from '../core/harness'
import { command, parse } from '../core/providers'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const review = { prompt: 'Testauftrag', author: 'codex', mode: 'review' } as const
const ready = () => true
let store: History
afterEach(() => store?.close())

function setup(invoke: Invoke) {
  store = new History(':memory:')
  let finish: () => void
  const completed = new Promise<void>((resolve) => {
    finish = resolve
  })
  const harness = new Harness(
    store,
    invoke,
    () => {
      if (!harness.active) finish()
    },
    () => true,
  )
  return { harness, completed }
}

it('leitet den gespeicherten Entwurf einmal zur Prüfung weiter', async () => {
  const calls: string[][] = []
  const { harness, completed } = setup(async (p, text) => {
    calls.push([p, text])
    return p === 'codex' ? 'TEST-ENTWURF' : 'TEST-KRITIK'
  })
  const id = harness.start(review, ready)
  expect(() => harness.start(review, ready)).toThrow('läuft')
  await completed
  expect(store.usage.recent().map((r) => r.source)).toEqual(['Prüfung', 'Entwurf'])
  expect(calls.map((c) => c[0])).toEqual(['codex', 'claude'])
  expect(calls[1][1]).toContain('TEST-ENTWURF')
  expect(calls[1][1]).toContain('Testauftrag')
  expect(store.messages(id).map((m) => m.body)).toEqual([
    'Testauftrag',
    'TEST-ENTWURF',
    'TEST-KRITIK',
  ])
  expect(store.runs()[0].state).toBe('done')
})
it('verwirft eine Vorschau bei Abbruch ohne Eintrag in der Historie', async () => {
  const { harness, completed } = setup(async (_p, _prompt, signal, publish) => {
    publish('halb')
    return new Promise<string>((resolve) =>
      signal.addEventListener('abort', () => resolve('abgebrochen')),
    )
  })
  const id = harness.start(review, ready)
  expect(harness.preview).toBe('halb')
  expect(store.messages(id)).toHaveLength(1)
  harness.stop()
  await completed
  expect(harness.preview).toBe('')
  expect(store.messages(id)).toHaveLength(1)
})
it('tauscht Rollen', async () => {
  const { harness, completed } = setup(async (p) => p)
  const id = harness.start({ ...review, author: 'claude' }, ready)
  await completed
  expect(store.messages(id).map((m) => m.sender)).toEqual(['user', 'claude', 'codex'])
})
it('Direktmodus benötigt nur einen Anbieter', async () => {
  const { harness, completed } = setup(async (p) => p)
  const id = harness.start({ ...review, mode: 'direct' }, (p) => p === 'codex')
  await completed
  expect(store.messages(id)).toHaveLength(2)
  expect(store.usage.recent()[0].source).toBe('Direkt')
})
it('weist ungültige Daten und fehlende Anmeldungen vor dem Speichern ab', () => {
  const { harness } = setup(async () => '?')
  for (const prompt of ['  ', 'x'.repeat(12001), null])
    expect(() => harness.start({ ...review, prompt }, ready)).toThrow()
  expect(() => harness.start({ ...review, shell: true }, ready)).toThrow()
  expect(() => harness.start(review, (p) => p === 'codex')).toThrow()
  expect(store.runs()).toEqual([])
})
it('Stopp verwirft verspätete Antworten und verhindert den zweiten Aufruf', async () => {
  const { harness, completed } = setup(async () => 'zu spät')
  const id = harness.start(review, ready)
  harness.stop()
  await completed
  expect(store.runs()[0].state).toBe('stopped')
  expect(store.messages(id)).toHaveLength(1)
})
it('behält den Entwurf bei Prüfungsfehlern', async () => {
  const { harness, completed } = setup(async (p) => {
    if (p === 'claude') throw Error('Testfehler')
    return 'Entwurf'
  })
  const id = harness.start(review, ready)
  await completed
  expect(store.messages(id)).toHaveLength(2)
  expect(store.usage.recent()[0]).toMatchObject({ source: 'Prüfung', state: 'Fehler' })
  expect(store.runs()[0]).toMatchObject({ state: 'failed', error: 'Testfehler' })
})
it('weist leere und zu große Antworten ab', async () => {
  for (const value of ['   ', 'x'.repeat(48001)]) {
    const { harness, completed } = setup(async () => value)
    harness.start(review, ready)
    await completed
    expect(store.runs()[0].state).toBe('failed')
    store.close()
  }
  store = new History(':memory:')
})
it('stellt die SQLite-Historie nach Neustart ohne erneute Ausführung wieder her', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'nexus-db-')), 'db.sqlite')
  store = new History(path)
  const done = store.begin(review, () => true)
  store.finish(done, 'done')
  const interrupted = store.begin(review, () => true)
  store.close()
  store = new History(path)
  expect(store.runs().map((r) => [r.id, r.state])).toEqual([
    [interrupted, 'stopped'],
    [done, 'done'],
  ])
  expect(store.messages(done)[0].body).toBe('Testauftrag')
})
it('liest nur vollständige Codex-Turns', () => {
  const entry = JSON.stringify({
    type: 'item.completed',
    item: { type: 'agent_message', text: 'Antwort' },
  })
  expect(parse('codex', entry + '\n{"type":"turn.completed"}')).toBe('Antwort')
  expect(() => parse('codex', entry)).toThrow()
  expect(() => parse('codex', entry + '\n{"type":"turn.failed"}')).toThrow()
})
it('prüft Claude JSON', () => {
  const result = { type: 'result', subtype: 'success', result: 'Antwort' }
  expect(parse('claude', JSON.stringify(result))).toBe('Antwort')
  expect(() => parse('claude', JSON.stringify({ ...result, is_error: true }))).toThrow()
  expect(() => parse('claude', 'invalid')).toThrow()
})
it('transportiert Text über stdin ohne Shell-Auswertung', async () => {
  const text = 'ä; "Hallo" $PATH & |'
  const result = await command(
    process.execPath,
    ['-e', 'process.stdin.pipe(process.stdout)'],
    process.cwd(),
    text,
  )
  expect(result.out).toBe(text)
})
it('beendet einen laufenden Testprozess bei Timeout', async () => {
  await expect(
    command(
      process.execPath,
      ['-e', 'setInterval(()=>{},1000)'],
      process.cwd(),
      '',
      undefined,
      200,
    ),
  ).rejects.toThrow('Zeitlimit')
}, 8000)
it('beendet einen laufenden Testprozess auf Stopp', async () => {
  const controller = new AbortController()
  const run = command(
    process.execPath,
    ['-e', 'setInterval(()=>{},1000)'],
    process.cwd(),
    '',
    controller.signal,
  )
  setTimeout(() => controller.abort(), 150)
  await expect(run).rejects.toThrow('Abgebrochen')
}, 8000)
