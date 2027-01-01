/** Every shortcut of NEXUS. The handlers, the overview and the conflict test read this list. */
export const mac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)
export type Combo = { code: string; mod?: true; shift?: true }
export type Shortcut = {
  id: string
  label: string
  /** 'desk' works only in the workspace, 'main' is handled by the main process or the menu. */
  scope: 'all' | 'desk' | 'main'
  keys: Combo[]
  /** Works while the terminal has the focus. Every other key belongs to the shell. */
  terminal?: true
}
const mod = (code: string): Combo => ({ code, mod: true })
const both = (code: string): Combo => ({ code, mod: true, shift: true })
export const shortcuts = [
  { id: 'find', label: 'Suchen und öffnen', scope: 'all', keys: [mod('KeyK')] },
  { id: 'help', label: 'Hilfe und Tastenkombinationen', scope: 'all', keys: [{ code: 'F1' }] },
  { id: 'settings', label: 'Einstellungen', scope: 'all', keys: [mod('Comma')] },
  { id: 'new', label: 'Neuer Auftrag', scope: 'all', keys: [mod('KeyN')] },
  { id: 'desk', label: 'Arbeitsoberfläche', scope: 'all', keys: [both('KeyD')] },
  { id: 'dash', label: 'Leitstand', scope: 'all', keys: [both('KeyL')] },
  { id: 'board', label: 'Aufgaben', scope: 'all', keys: [both('KeyA')] },
  { id: 'chats', label: 'Chats', scope: 'all', keys: [both('KeyC')] },
  { id: 'results', label: 'Ergebnisse', scope: 'all', keys: [both('KeyF')] },
  { id: 'library', label: 'Wissen', scope: 'all', keys: [both('KeyB')] },
  { id: 'projects', label: 'Projekte', scope: 'all', keys: [both('KeyP')] },
  { id: 'nav', label: 'Navigation ein- oder ausblenden', scope: 'all', keys: [mod('KeyB')] },
  { id: 'dock', label: 'Unteren Bereich ein- oder ausblenden', scope: 'all', keys: [mod('KeyJ')] },
  {
    id: 'region',
    label: 'Zum nächsten Bereich, mit Umschalt zurück',
    scope: 'desk',
    keys: [{ code: 'F6' }, { code: 'F6', shift: true }],
    terminal: true,
  },
  { id: 'next', label: 'Nächster Tab', scope: 'desk', keys: [mod('PageDown')] },
  { id: 'previous', label: 'Vorheriger Tab', scope: 'desk', keys: [mod('PageUp')] },
  { id: 'close', label: 'Tab schließen', scope: 'desk', keys: [both('KeyW')] },
  { id: 'beside', label: 'Tab nach rechts teilen', scope: 'desk', keys: [both('KeyS')] },
  { id: 'decisions', label: 'Entscheidungen zeigen', scope: 'desk', keys: [both('KeyE')] },
  {
    id: 'area',
    label: 'Bereich 1 bis 6 wählen',
    scope: 'desk',
    keys: [1, 2, 3, 4, 5, 6].map((n) => mod('Digit' + n)),
  },
  { id: 'halt', label: 'Notstopp', scope: 'main', keys: [both('KeyX')], terminal: true },
] as const satisfies readonly Shortcut[]
export type ShortcutId = (typeof shortcuts)[number]['id']

/** Taken by the menu of Electron, by text fields or by the operating system. */
export const reserved: Combo[] = [
  ...['KeyA', 'KeyC', 'KeyV', 'KeyX', 'KeyY', 'KeyZ', 'KeyR', 'KeyW', 'KeyM', 'KeyQ', 'KeyH'].map(
    mod,
  ),
  ...['Digit0', 'Minus', 'Equal', 'BracketRight', 'Slash'].map(mod),
  // Reload, developer tools, paste as text, redo, sign out and screenshots of macOS.
  ...['KeyR', 'KeyI', 'KeyV', 'KeyZ', 'KeyQ', 'Digit3', 'Digit4', 'Digit5'].map(both),
  { code: 'F11' },
  // Save, find, replace and change of tab in the editor of the project window.
  ...['KeyS', 'KeyF', 'Tab'].map(mod),
  both('Tab'),
]
export const signature = (c: Combo) => (c.mod ? 'M' : '') + (c.shift ? 'S' : '') + c.code
/** Pairs that share a key. All scopes count, because the workspace also hears the global keys. */
export function conflicts(list: readonly Shortcut[] = shortcuts) {
  const owners = new Map(reserved.map((c) => [signature(c), 'System']))
  const found: string[] = []
  for (const s of list)
    for (const c of s.keys) {
      const key = signature(c)
      if (owners.has(key)) found.push(owners.get(key) + ' / ' + s.id)
      owners.set(key, s.id)
    }
  return found
}

type Key = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>
export function match(e: Key, scope: Shortcut['scope'], onMac = mac): ShortcutId | undefined {
  // AltGr reports Ctrl and Alt together and types characters such as @.
  if (e.altKey || (onMac ? e.ctrlKey : e.metaKey)) return
  const pressed = signature({
    code: e.code,
    ...((onMac ? e.metaKey : e.ctrlKey) && { mod: true }),
    ...(e.shiftKey && { shift: true }),
  })
  return shortcuts.find((s) => s.scope === scope && s.keys.some((c) => signature(c) === pressed))
    ?.id
}

const names: Record<string, string> = {
  Comma: ',',
  PageDown: 'Bild ab',
  PageUp: 'Bild auf',
}
export function show(id: ShortcutId, onMac = mac) {
  const s: Shortcut = shortcuts.find((x) => x.id === id)!
  const [first] = s.keys
  const last = s.keys.at(-1)!
  const key = names[first.code] ?? first.code.replace(/^(Key|Digit)/, '')
  const parts = [
    ...(first.mod ? [onMac ? 'Cmd' : 'Strg'] : []),
    ...(first.shift ? ['Umschalt'] : []),
    id === 'area' ? key + ' bis ' + last.code.replace('Digit', '') : key,
  ]
  return parts.join('+')
}
