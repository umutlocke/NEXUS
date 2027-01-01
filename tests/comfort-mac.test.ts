import { describe, expect, it } from 'vitest'
import { conflicts, match, shortcuts, show } from '../ui/shortcuts'

// L11 · Mac-Bedienung. Prüft die Anzeige und die Wirkung der Kürzel mit Command
// statt Control. Die Plattform wird über den Parameter gewählt, nicht über das System.
const key = (code: string, held = '') => ({
  code,
  ctrlKey: held.includes('c'),
  metaKey: held.includes('m'),
  altKey: held.includes('a'),
  shiftKey: held.includes('s'),
})

describe('shortcuts on macOS', () => {
  it('shows Cmd instead of Strg for every entry', () => {
    for (const s of shortcuts) {
      const text = show(s.id, true)
      expect(text, s.id).not.toMatch(/Strg/)
      if (s.keys[0].mod) expect(text, s.id).toMatch(/^Cmd\b/)
      else expect(text, s.id).not.toMatch(/^(Cmd|Strg|Umschalt)/)
    }
    const withMod = shortcuts.filter((s) => s.keys[0].mod).length
    expect(shortcuts.filter((s) => show(s.id, true).startsWith('Cmd')).length).toBe(withMod)
  })

  it('names the combinations of macOS completely', () => {
    expect(show('find', true)).toBe('Cmd+K')
    expect(show('settings', true)).toBe('Cmd+,')
    expect(show('new', true)).toBe('Cmd+N')
    expect(show('nav', true)).toBe('Cmd+B')
    expect(show('dock', true)).toBe('Cmd+J')
    expect(show('desk', true)).toBe('Cmd+Umschalt+D')
    expect(show('library', true)).toBe('Cmd+Umschalt+B')
    expect(show('halt', true)).toBe('Cmd+Umschalt+X')
    expect(show('area', true)).toBe('Cmd+1 bis 6')
    expect(show('next', true)).toBe('Cmd+Bild ab')
    expect(show('previous', true)).toBe('Cmd+Bild auf')
    expect(show('help', true)).toBe('F1')
    expect(show('region', true)).toBe('F6')
  })

  it('keeps the names of Windows free of Cmd', () => {
    for (const s of shortcuts) {
      const text = show(s.id, false)
      expect(text, s.id).not.toMatch(/Cmd/)
      if (s.keys[0].mod) expect(text, s.id).toMatch(/^Strg\b/)
    }
    expect(show('halt', false)).toBe('Strg+Umschalt+X')
    expect(show('area', false)).toBe('Strg+1 bis 6')
  })

  it('reacts to Command and ignores Control on macOS', () => {
    for (const s of shortcuts)
      for (const c of s.keys) {
        const held = (c.mod ? 'm' : '') + (c.shift ? 's' : '')
        expect(match(key(c.code, held), s.scope, true), s.id).toBe(s.id)
        // Other scopes do not answer, except 'all' which also works in the workspace.
        if (s.scope !== 'all') expect(match(key(c.code, held), 'all', true), s.id).not.toBe(s.id)
        // The Windows modifier has no effect on macOS.
        if (c.mod)
          expect(
            match(key(c.code, held.replace('m', 'c')), s.scope, true),
            s.id + ' ctrl',
          ).toBeUndefined()
      }
    expect(match(key('KeyK', 'm'), 'all', true)).toBe('find')
    expect(match(key('KeyB', 'm'), 'all', true)).toBe('nav')
    expect(match(key('KeyB', 'ms'), 'all', true)).toBe('library')
    expect(match(key('KeyB', 'c'), 'all', true)).toBeUndefined()
    expect(match(key('KeyK', 'cm'), 'all', true)).toBeUndefined()
    expect(match(key('KeyK', 'ma'), 'all', true)).toBeUndefined()
    // Notstopp belongs to the main process and is not a view change of the page.
    expect(match(key('KeyX', 'ms'), 'main', true)).toBe('halt')
    expect(match(key('KeyX', 'ms'), 'all', true)).toBeUndefined()
    expect(match(key('KeyX', 'cs'), 'all', true)).toBeUndefined()
  })

  it('leaves the keys of the macOS menu and system untouched', () => {
    expect(conflicts()).toEqual([])
    // Command with these letters belongs to the macOS menu or its shortcuts.
    for (const code of ['KeyQ', 'KeyH', 'KeyM', 'KeyW', 'KeyR', 'KeyI', 'KeyV', 'KeyZ', 'KeyS', 'KeyF', 'KeyA', 'KeyC', 'KeyX', 'KeyY'])
      for (const s of shortcuts)
        for (const c of s.keys)
          if (c.code === code && c.mod && !c.shift)
            throw Error('macOS menu key used: Cmd+' + code + ' in ' + s.id)
    // Screenshot keys of macOS never appear in the list.
    for (const s of shortcuts)
      for (const c of s.keys)
        expect(['Digit3', 'Digit4', 'Digit5']).not.toContain(c.mod && c.shift ? c.code : '')
  })
})
