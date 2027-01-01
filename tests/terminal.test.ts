import { describe, expect, it, vi } from 'vitest'
import type { IPty } from 'node-pty'
import { randomUUID } from 'node:crypto'
import { terminalAction, type TerminalEvent } from '../shared/api'
import { MAX_TERMINAL_SESSIONS } from '../shared/terminal'
import { detectShells, Terminals, type TerminalDeps } from '../core/terminals'
import {
  changeFontSize,
  cleanSessionName,
  DEFAULT_FONT_SIZE,
  emptyTerminalState,
  findTextMatches,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  terminalReducer,
  type TerminalStateAction,
} from '../ui/terminal-state'

const id = randomUUID()
const second = randomUUID()
const project = randomUUID()

function fakePty() {
  let data: (chunk: string) => void = () => {}
  let exit: (event: { exitCode: number }) => void = () => {}
  const writes: string[] = []
  const sizes: Array<[number, number]> = []
  let kills = 0
  const pty = {
    write: (chunk: string) => writes.push(chunk),
    resize: (cols: number, rows: number) => sizes.push([cols, rows]),
    kill: () => {
      kills += 1
    },
    onData: (fn: (chunk: string) => void) => {
      data = fn
      return { dispose() {} }
    },
    onExit: (fn: (event: { exitCode: number }) => void) => {
      exit = fn
      return { dispose() {} }
    },
  }
  return {
    pty: pty as unknown as IPty,
    emitData: (chunk: string) => data(chunk),
    emitExit: (exitCode: number) => exit({ exitCode }),
    writes,
    sizes,
    kills: () => kills,
  }
}

function setup(overrides: Partial<TerminalDeps> = {}, shells = new Set(['/bin/bash'])) {
  const spawned: ReturnType<typeof fakePty>[] = []
  const calls: Array<{ file: string; args: string[]; options: { cwd: string } }> = []
  const events: TerminalEvent[] = []
  const terminals = new Terminals('/safe/base', (event) => events.push(event), {
    platform: 'linux',
    env: {},
    exists: (file) => shells.has(file),
    spawn: (file, args, options) => {
      const fake = fakePty()
      spawned.push(fake)
      calls.push({ file, args, options })
      return fake.pty
    },
    ...overrides,
  })
  return { terminals, spawned, calls, events }
}

describe('Shell-Erkennung', () => {
  it('erkennt PowerShell, Windows PowerShell, CMD, Git Bash und WSL unter Windows', async () => {
    const env = {
      SystemRoot: 'C:\\Windows',
      ProgramFiles: 'C:\\Program Files',
      LOCALAPPDATA: 'C:\\Users\\test\\AppData\\Local',
    }
    const files = new Set([
      'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
      'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      'C:\\Windows\\System32\\cmd.exe',
      'C:\\Users\\test\\AppData\\Local\\Programs\\Git\\bin\\bash.exe',
      'C:\\Windows\\System32\\wsl.exe',
    ])
    let answer: (usable: boolean) => void = () => {}
    const wsl = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)))
    const probe = { platform: 'win32' as const, env, exists: (file: string) => files.has(file) }
    const shells = detectShells(probe)
    const { terminals, calls } = setup({
      ...probe,
      wsl,
      resolveProject: () => 'C:\\Projekte\\Demo',
    })
    // The slow question starts with the terminal page, not with the program, and only once.
    expect(wsl).not.toHaveBeenCalled()
    const options = [terminals.options(), terminals.options()]
    answer(true)
    const [found, again] = await Promise.all(options)
    expect(again).toEqual(found)
    expect(wsl).toHaveBeenCalledTimes(1)
    expect(found!.shells.map((s) => [s.name, s.kind])).toEqual([
      ['PowerShell', 'powershell'],
      ['Windows PowerShell', 'windows-powershell'],
      ['CMD', 'cmd'],
      ['Git Bash', 'git-bash'],
      ['WSL', 'wsl'],
    ])
    expect(shells[0]).toMatchObject({
      file: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
      args: ['-NoLogo', '-NoProfile'],
    })
    expect(shells[3]).toMatchObject({
      file: 'C:\\Users\\test\\AppData\\Local\\Programs\\Git\\bin\\bash.exe',
      args: ['--noprofile', '--norc', '-i'],
    })
    expect(wsl).toHaveBeenCalledWith('C:\\Windows\\System32\\wsl.exe')
    terminals.dispatch({ type: 'open', id, shell: 'WSL', project })
    expect(calls[0]).toMatchObject({
      file: 'C:\\Windows\\System32\\wsl.exe',
      args: ['--cd', 'C:\\Projekte\\Demo'],
    })
  })

  it('lässt fehlende Windows-Shells und WSL ohne Distribution aus', async () => {
    const { terminals } = setup({
      platform: 'win32',
      env: { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files' },
      exists: (file) => file.endsWith('cmd.exe') || file.endsWith('wsl.exe'),
      wsl: () => Promise.resolve(false),
    })
    expect((await terminals.options()).names).toEqual(['CMD'])
    const withoutWsl = detectShells({
      platform: 'win32',
      env: { SystemRoot: 'C:\\Windows' },
      exists: (file) => file.endsWith('cmd.exe'),
    })
    expect(withoutWsl.map((s) => s.name)).toEqual(['CMD'])
  })

  it('erkennt verfügbare macOS-Shells mit sicheren Startargumenten', () => {
    const shells = detectShells({
      platform: 'darwin',
      env: {},
      exists: (file) => ['/bin/zsh', '/bin/bash', '/opt/homebrew/bin/fish'].includes(file),
    })
    expect(shells.map((s) => [s.name, s.file, s.args])).toEqual([
      ['Zsh', '/bin/zsh', ['-f']],
      ['Bash', '/bin/bash', ['--noprofile', '--norc', '-i']],
      ['Fish', '/opt/homebrew/bin/fish', ['--no-config', '-i']],
    ])
    const partial = detectShells({
      platform: 'darwin',
      env: {},
      exists: (file) => file === '/opt/homebrew/bin/fish',
    })
    expect(partial.map((s) => s.name)).toEqual(['Fish'])
  })
})

describe('Sitzungsverwaltung im Hauptprozess', () => {
  it('akzeptiert keine Dateipfade, Startargumente oder ungeprüften Projektpfade', () => {
    const { terminals, calls } = setup()
    expect(() => terminals.dispatch({ type: 'open', id, shell: '../user.exe' })).toThrow('Shell')
    expect(() => terminals.dispatch({ type: 'open', id, shell: 'Bash', project })).toThrow(
      'Projektordner',
    )
    expect(() =>
      terminalAction.parse({ type: 'open', id, shell: 'CMD', args: ['/c', 'echo'] }),
    ).toThrow()
    expect(() =>
      terminalAction.parse({ type: 'open', id, shell: 'Bash', cwd: '/extern' }),
    ).toThrow()
    expect(() =>
      terminalAction.parse({ type: 'open', id, shell: 'Bash', project: 'kein-projekt' }),
    ).toThrow()
    expect(terminalAction.parse({ type: 'open', id, shell: 'Bash', project })).toMatchObject({
      project,
    })
    expect(calls).toHaveLength(0)
  })

  it('prüft die Projektkennung über den freigegebenen Projektstamm', () => {
    const { terminals, calls } = setup({
      resolveProject: (value) => {
        if (value !== project) throw Error('Projekt entfernt oder ersetzt.')
        return '/projekte/demo'
      },
    })
    terminals.dispatch({ type: 'open', id, shell: 'Bash', project })
    expect(calls[0]?.options.cwd).toBe('/projekte/demo')
    expect(calls[0]?.args).toEqual(['--noprofile', '--norc', '-i'])
    expect(() =>
      terminals.dispatch({ type: 'open', id: second, shell: 'Bash', project: randomUUID() }),
    ).toThrow('Projekt entfernt')
    expect(calls).toHaveLength(1)
  })

  it('öffnet mehrere unabhängige Sitzungen und trennt Eingabe, Größe und Ausgabe', async () => {
    const { terminals, spawned, events } = setup()
    terminals.dispatch({ type: 'open', id, shell: 'Bash' })
    terminals.dispatch({ type: 'open', id: second, shell: 'Bash' })
    expect(terminals.open).toBe(2)
    expect((await terminals.options()).names).toEqual(['Bash'])
    terminals.dispatch({ type: 'write', id, data: 'a' })
    terminals.dispatch({ type: 'resize', id: second, cols: 120, rows: 40 })
    expect(spawned[0]!.writes).toEqual(['a'])
    expect(spawned[1]!.writes).toEqual([])
    expect(spawned[0]!.sizes).toEqual([])
    expect(spawned[1]!.sizes).toEqual([[120, 40]])
    spawned[1]!.emitData('zweite Sitzung')
    spawned[0]!.emitExit(7)
    expect(events).toEqual([
      { id: second, data: 'zweite Sitzung' },
      { id, exitCode: 7 },
    ])
    expect(terminals.open).toBe(1)
    expect(() => terminals.dispatch({ type: 'write', id, data: 'x' })).toThrow('Sitzung')
    terminals.dispatch({ type: 'close', id })
    expect(spawned[0]!.kills()).toBe(0)
    terminals.dispatch({ type: 'close', id })
    expect(terminals.open).toBe(1)
    terminals.dispatch({ type: 'close', id: second })
    expect(spawned[1]!.kills()).toBe(1)
    expect(terminals.open).toBe(0)
  })

  it('begrenzt Tabs und startet beim Öffnen keine Projektbefehle', () => {
    const { terminals, spawned, calls } = setup()
    terminals.dispatch({ type: 'open', id, shell: 'Bash' })
    expect(spawned[0]!.writes).toEqual([])
    expect(calls[0]?.file).toBe('/bin/bash')
    expect(calls[0]?.args).toEqual(['--noprofile', '--norc', '-i'])
    for (let i = 1; i < MAX_TERMINAL_SESSIONS; i++)
      terminals.dispatch({ type: 'open', id: randomUUID(), shell: 'Bash' })
    expect(terminals.open).toBe(MAX_TERMINAL_SESSIONS)
    expect(() => terminals.dispatch({ type: 'open', id: randomUUID(), shell: 'Bash' })).toThrow(
      'Tab-Limit',
    )
    expect(() => terminals.dispatch({ type: 'open', id, shell: 'Bash' })).toThrow('Tab-Limit')
    terminals.dispose()
    expect(terminals.open).toBe(0)
    expect(spawned.every((item) => item.kills() === 1)).toBe(true)
  })

  it('übernimmt Fehler beim Start ohne hängende Sitzung', () => {
    const events: TerminalEvent[] = []
    const terminals = new Terminals('/safe/base', (event) => events.push(event), {
      platform: 'linux',
      env: {},
      exists: (file) => file === '/bin/bash',
      spawn: () => {
        throw Error('Start fehlgeschlagen')
      },
    })
    expect(() => terminals.dispatch({ type: 'open', id, shell: 'Bash' })).toThrow(
      'Terminal konnte nicht gestartet werden',
    )
    expect(terminals.open).toBe(0)
    expect(events).toEqual([])
  })
})

describe('Sitzungszustand und Umbenennen', () => {
  function reduce(actions: TerminalStateAction[]) {
    return actions.reduce(terminalReducer, emptyTerminalState)
  }
  const open = (sessionId: string, split?: 'columns' | 'rows'): TerminalStateAction => ({
    type: 'open',
    id: sessionId,
    shell: 'Bash',
    cwd: '/projekte/demo',
    ...(split ? { split } : {}),
  })

  it('vergibt fortlaufende Nummern und hält Sitzungen getrennt', () => {
    const state = reduce([open(id), open(second)])
    expect(state.tabs.map((t) => [t.serial, t.name, t.shell])).toEqual([
      [1, 'Bash', 'Bash'],
      [2, 'Bash', 'Bash'],
    ])
    expect(state.activeId).toBe(second)
    const selected = terminalReducer(state, { type: 'select', id })
    expect(selected.activeId).toBe(id)
    const closed = terminalReducer(selected, { type: 'close', id })
    expect(closed.tabs.map((t) => t.id)).toEqual([second])
    expect(closed.activeId).toBe(second)
    const closedInactive = terminalReducer(closed, { type: 'close', id: randomUUID() })
    expect(closedInactive).toBe(closed)
  })

  it('benennt Sitzungen um und weist unsichere Namen ab', () => {
    const state = terminalReducer(reduce([open(id), open(second)]), {
      type: 'rename',
      id,
      name: '  Build & Test  ',
    })
    expect(state.tabs[0]?.name).toBe('Build & Test')
    expect(state.tabs[1]?.name).toBe('Bash')
    expect(cleanSessionName('')).toBeNull()
    expect(cleanSessionName('x'.repeat(41))).toBeNull()
    expect(cleanSessionName('Zeile\nZwei')).toBeNull()
    expect(cleanSessionName('Text\u202eRichtung')).toBeNull()
    expect(cleanSessionName('  lokal  ')).toBe('lokal')
    const unchanged = terminalReducer(state, { type: 'rename', id, name: 'x'.repeat(41) })
    expect(unchanged).toBe(state)
  })

  it('kennzeichnet beendete Sitzungen und lässt sie bis zum Schließen sichtbar', () => {
    const state = reduce([open(id), open(second)])
    const ended = terminalReducer(state, { type: 'exit', id, exitCode: 37 })
    expect(ended.tabs.find((t) => t.id === id)?.exit).toBe(37)
    expect(ended.tabs.find((t) => t.id === second)?.exit).toBeUndefined()
    expect(ended.activeId).toBe(second)
    const selected = terminalReducer(ended, { type: 'select', id })
    expect(selected.activeId).toBe(id)
    const closed = terminalReducer(selected, { type: 'close', id })
    expect(closed.tabs.map((t) => t.id)).toEqual([second])
    expect(closed.activeId).toBe(second)
  })

  it('teilt die Ansicht horizontal und vertikal und schließt gezielt', () => {
    const third = randomUUID()
    let state = terminalReducer(reduce([open(id), open(second)]), open(third, 'columns'))
    expect(state.layout).toBe('columns')
    expect(state.panes).toEqual([second, third])
    expect(state.activeId).toBe(third)
    expect(terminalReducer(state, { type: 'layout', layout: 'rows' }).layout).toBe('rows')
    const replaced = terminalReducer(state, { type: 'select', id })
    expect(replaced.panes).toEqual([second, id])
    expect(replaced.activeId).toBe(id)
    const toggledBack = terminalReducer(replaced, { type: 'select', id: second })
    expect(toggledBack.activeId).toBe(second)
    expect(toggledBack.panes).toEqual([second, id])
    const collapsed = terminalReducer(toggledBack, { type: 'close', id: second })
    expect(collapsed.layout).toBe('single')
    expect(collapsed.panes).toEqual([id])
    expect(collapsed.activeId).toBe(id)
    expect(collapsed.tabs).toHaveLength(2)
    const single = terminalReducer(state, { type: 'layout', layout: 'single' })
    expect(single.panes).toEqual([third])
    expect(single.layout).toBe('single')
    expect(terminalReducer(single, { type: 'layout', layout: 'columns' })).toBe(single)
    const hiddenClosed = terminalReducer(toggledBack, { type: 'close', id: third })
    expect(hiddenClosed.layout).toBe('columns')
    expect(hiddenClosed.panes).toEqual([second, id])
  })

  it('begrenzt die Zahl der Sitzungen auch im Zustand', () => {
    let state = emptyTerminalState
    for (let i = 0; i < MAX_TERMINAL_SESSIONS + 2; i++)
      state = terminalReducer(state, open(randomUUID()))
    expect(state.tabs).toHaveLength(MAX_TERMINAL_SESSIONS)
  })

  it('öffnet ohne bestehende Sitzung auch mit Teilungswunsch einzeln', () => {
    const state = terminalReducer(emptyTerminalState, open(id, 'columns'))
    expect(state.layout).toBe('single')
    expect(state.panes).toEqual([id])
  })
})

describe('Schriftgröße im Terminal', () => {
  it('ändert die Schriftgröße schrittweise und hält die Grenzen ein', () => {
    expect(DEFAULT_FONT_SIZE).toBe(14)
    expect(changeFontSize(DEFAULT_FONT_SIZE, 1)).toBe(15)
    expect(changeFontSize(DEFAULT_FONT_SIZE, -1)).toBe(13)
    expect(changeFontSize(MIN_FONT_SIZE, -1)).toBe(MIN_FONT_SIZE)
    expect(changeFontSize(MAX_FONT_SIZE, 1)).toBe(MAX_FONT_SIZE)
    expect(changeFontSize(23, 5)).toBe(MAX_FONT_SIZE)
  })
})

describe('Suche im Terminalverlauf', () => {
  it('findet Treffer unabhängig von Groß- und Kleinschreibung', () => {
    const matches = findTextMatches(['Alpha beta alpha', 'gamma', 'ALPHA!'], 'alpha')
    expect(matches).toEqual([
      { line: 0, column: 0, length: 5 },
      { line: 0, column: 11, length: 5 },
      { line: 2, column: 0, length: 5 },
    ])
    expect(findTextMatches(['eins', 'zwei'], 'Alpha')).toEqual([])
    expect(findTextMatches(['eins'], '')).toEqual([])
  })

  it('begrenzt die Trefferzahl für lange Scrollback-Puffer', () => {
    const matches = findTextMatches(
      Array.from({ length: 2000 }, () => 'x'.repeat(20)),
      'x',
    )
    expect(matches).toHaveLength(1000)
  })
})
it.runIf(process.platform === 'win32')(
  'gibt nach dem Ende einer Shell alle Pipes und Threads frei',
  async () => {
    const ended = new Set<string>()
    const sessions = new Terminals(process.cwd(), (e) => {
      if ('exitCode' in e) ended.add(e.id)
    })
    const held = () =>
      process.getActiveResourcesInfo().filter((x) => /^(PipeWrap|MessagePort)$/.test(x)).length
    const before = held()
    const ids = Array.from({ length: 4 }, () => randomUUID())
    for (const id of ids) sessions.dispatch({ type: 'open', id, shell: 'CMD' })
    await vi.waitFor(() => expect(held()).toBeGreaterThan(before))
    // Two shells end themselves, two are closed.
    for (const id of ids.slice(0, 2)) sessions.dispatch({ type: 'write', id, data: 'exit\r' })
    for (const id of ids.slice(2)) sessions.dispatch({ type: 'close', id })
    await vi.waitFor(() => expect(ended.size).toBeGreaterThanOrEqual(2), { timeout: 15000 })
    await vi.waitFor(() => expect(held()).toBeLessThanOrEqual(before), { timeout: 15000 })
  },
  // Starting and draining real shells takes seconds on Windows.
  40000,
)
