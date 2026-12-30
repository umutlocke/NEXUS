import { labels } from '../shared/models'
import type { Agent, Provider } from '../shared/api'
import { chats } from '../ui/desk-data'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { conflicts, match, reserved, show, shortcuts, type Shortcut } from '../ui/shortcuts'
import { readPlace, readPrefs, standard } from '../ui/prefs'
import { plain } from '../ui/errors'
import { limits, listFiles, pickFiles } from '../ui/file-index'
import { clock, ended } from '../ui/activity'
import { alertKind, alertPause, alertTexts, limiter } from '../shared/alerts'
import type { Job } from '../shared/queue'

const store = (values: Record<string, string>) => ({ getItem: (k: string) => values[k] ?? null })
const key = (code: string, held = '') => ({
  code,
  ctrlKey: held.includes('c'),
  metaKey: held.includes('m'),
  altKey: held.includes('a'),
  shiftKey: held.includes('s'),
})

describe('shortcuts', () => {
  it('uses no key twice and none of the system', () => {
    expect(conflicts()).toEqual([])
    const twice: Shortcut[] = [
      ...shortcuts,
      { id: 'x', label: '', scope: 'desk', keys: [{ code: 'KeyK', mod: true }] },
      { id: 'y', label: '', scope: 'all', keys: [reserved[0]] },
    ]
    expect(conflicts(twice)).toEqual(['find / x', 'System / y'])
  })
  it('separates Windows, macOS and AltGr', () => {
    expect(match(key('KeyK', 'c'), 'all', false)).toBe('find')
    expect(match(key('KeyK', 'm'), 'all', true)).toBe('find')
    expect(match(key('KeyK', 'c'), 'all', true)).toBeUndefined()
    expect(match(key('KeyK', 'm'), 'all', false)).toBeUndefined()
    expect(match(key('KeyK', 'ca'), 'all', false)).toBeUndefined()
    expect(match(key('KeyB', 'c'), 'all', false)).toBe('nav')
    expect(match(key('KeyB', 'cs'), 'all', false)).toBe('library')
    expect(match(key('KeyE', 'cs'), 'all', false)).toBeUndefined()
    expect(match(key('Digit4', 'c'), 'desk', false)).toBe('area')
  })
  it('names the keys of both systems', () => {
    expect(show('halt', false)).toBe('Strg+Umschalt+X')
    expect(show('settings', true)).toBe('Cmd+,')
    expect(show('area', false)).toBe('Strg+1 bis 6')
    expect(show('help', true)).toBe('F1')
  })
})

describe('preferences', () => {
  it('replaces every damaged value on its own', () => {
    expect(readPrefs(store({}))).toEqual(standard)
    expect(readPrefs(store({ prefs: '{', theme: 'light' }))).toEqual({
      ...standard,
      theme: 'light',
    })
    const prefs = JSON.stringify({ text: 9000, motion: 'less', resume: 'x', notify: 1 })
    expect(readPrefs(store({ prefs, theme: 'toString' }))).toEqual({ ...standard, motion: 'less' })
    expect(readPrefs(store({ prefs: 'null' }))).toEqual(standard)
  })
  it('restores only known pages', () => {
    const none = { page: 'home', run: '', sidebar: true, prompt: '' }
    expect(readPlace(store({}), ['home'])).toEqual(none)
    expect(readPlace(store({ place: '[' }), ['home'])).toEqual(none)
    expect(readPlace(store({ place: '{"page":"weg","run":7,"prompt":[]}' }), ['home'])).toEqual(
      none,
    )
    const place = { page: 'board', run: 'a', sidebar: false, prompt: 'Text' }
    expect(readPlace(store({ place: JSON.stringify(place) }), ['home', 'board'])).toEqual(place)
  })
})

it('explains system codes and keeps the texts of NEXUS', () => {
  const wrap = "Error: Error invoking remote method 'x': Error: "
  expect(plain(wrap + 'Notstopp aktiv.')).toBe('Notstopp aktiv.')
  expect(plain(wrap + 'EPERM: operation not permitted')).toMatch(/^Zugriff verweigert.*\(EPERM\)$/)
  expect(plain(wrap + 'Ungültige Eingabe · title')).toMatch(/Pflichtfelder.*\(Feld title\)$/)
  expect(plain(Error(''))).toMatch(/^Unbekannter Fehler/)
})

describe('file names', () => {
  const tree: Record<string, { name: string; folder: boolean }[]> = {
    '': [
      { name: 'src', folder: true },
      { name: 'node_modules', folder: true },
      { name: 'zu', folder: true },
      { name: '.env.local', folder: false },
      { name: 'server.pem', folder: false },
      { name: 'app.ts', folder: false },
    ],
    src: [{ name: 'app-test.ts', folder: false }],
  }
  const asked: string[] = []
  const entries = async ({ id, path }: { id: string; path: string }) => {
    asked.push(id + ':' + path)
    if (path === 'zu') throw Error('gesperrt')
    return tree[path]
  }
  const project = { id: 'p', root: 'C:/p', writable: false }
  it('asks only for the given projects and skips secrets', async () => {
    const { files, partial } = await listFiles([project], entries, () => false)
    expect(files.map((f) => f.path)).toEqual(['app.ts', 'src/app-test.ts'])
    expect(partial).toBe(true)
    expect(asked).toEqual(['p:', 'p:src', 'p:zu'])
    expect(pickFiles(files, ['app'], 5).map((f) => f.path)).toEqual(['app.ts', 'src/app-test.ts'])
    expect(pickFiles(files, ['src', 'test'], 5)).toHaveLength(1)
    expect(pickFiles(files, [], 5)).toEqual([])
  })
  it('stops at its limit and when the search closes', async () => {
    let calls = 0
    const endless = async () => (calls++, [{ name: 'a', folder: true }])
    expect((await listFiles([project], endless, () => false)).partial).toBe(true)
    expect(calls).toBe(limits.folders)
    calls = 0
    await listFiles([project], endless, () => true)
    expect(calls).toBe(0)
  })
})

describe('activity', () => {
  const job = (id: string, state: Job['state'], kind: Job['kind'] = 'Auftrag'): Job => ({
    id,
    kind,
    item: 'i' + id,
    title: 'geheim',
    state,
    reason: '',
    created: 0,
    attempts: 1,
  })
  const now = (jobs: Job[], state: 'done' | 'stopped' | 'failed' = 'done') =>
    ({
      queue: { held: false, settings: {}, jobs },
      runs: [{ id: 'i1', state }],
    }) as unknown as Parameters<typeof ended>[1]
  it('reports what ended, but nothing the user stopped', () => {
    const before = [job('1', 'läuft'), job('2', 'wartet')]
    expect(ended(before, now([]))).toMatchObject([{ kind: 'done' }])
    expect(ended(before, now([], 'failed'))).toMatchObject([{ kind: 'failed' }])
    expect(ended(before, now([], 'stopped'))).toEqual([])
    expect(ended(before, now([job('1', 'läuft')]))).toEqual([])
    expect(ended(before, now([job('1', 'pausiert')]))).toEqual([])
    expect(ended([job('3', 'läuft', 'Chat')], now([job('3', 'Fehler', 'Chat')]))).toMatchObject([
      { kind: 'failed' },
    ])
  })
  it('limits how often each occasion reaches the system', () => {
    let time = 0
    const allowed = limiter(() => time)
    expect([allowed('done'), allowed('done'), allowed('failed')]).toEqual([true, false, true])
    time = alertPause - 1
    expect(allowed('done')).toBe(false)
    time = alertPause
    expect([allowed('done'), allowed('done')]).toEqual([true, false])
  })
  it('sends no content to the system', () => {
    expect(alertKind.safeParse('geheim').success).toBe(false)
    expect(Object.keys(alertTexts)).toEqual(alertKind.options)
    expect(clock(61_000)).toBe('1:01')
  })
})

it('keeps readable contrast in both themes', () => {
  const css = readFileSync('ui/workbench.css', 'utf8')
  const part = (from: string) => {
    const start = css.indexOf(from)
    return Object.fromEntries(
      [...css.slice(start, css.indexOf('}', start)).matchAll(/--(\w+): (#\w{6})/g)].map((m) => [
        m[1],
        m[2],
      ]),
    )
  }
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: string, b: string) => {
    const [x, y] = [light(a), light(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }
  for (const theme of [part('.shell {'), part('.shell.light {')])
    for (const text of ['ink', 'muted', 'steel', 'clay', 'green', 'warn', 'danger'])
      for (const back of ['bg', 'side', 'panel'])
        expect(ratio(theme[text], theme[back]), text + ' ' + back).toBeGreaterThanOrEqual(4.5)
})

it('offers chats only for providers that accept them', () => {
  const open = (Object.keys(labels) as Provider[]).filter((provider) =>
    chats({ provider } as Agent),
  )
  expect(open).toEqual(['codex', 'claude', 'ollama', 'studio'])
})
