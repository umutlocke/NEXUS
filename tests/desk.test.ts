import { describe, expect, it } from 'vitest'
import {
  activate,
  arrange,
  close,
  fits,
  focused,
  groups,
  initial,
  maxGroups,
  maxTabs,
  move,
  open,
  place,
  resize,
  restore,
  split,
  tabs,
  views,
  type Layout,
  type Tab,
} from '../ui/desk-layout'

const agent = (n: number) => ('agent:00000000-0000-4000-8000-' + String(n).padStart(12, '0')) as Tab
const shape = (l: Layout) => groups(l.root).map((g) => g.tabs)
/** Every step must leave a layout that survives a restart. */
const kept = (l: Layout) => {
  expect(restore(JSON.stringify(l))).toEqual(l)
  return l
}

describe('Arbeitsoberfläche', () => {
  it('öffnet jeden Tab nur einmal und holt ihn sonst nach vorn', () => {
    let l = kept(open(open(initial(), 'dash'), 'board'))
    expect(focused(l).active).toBe('board')
    l = kept(open(l, 'dash'))
    expect(shape(l)).toEqual([['dash', 'board']])
    expect(focused(l).active).toBe('dash')
  })
  it('teilt, verschiebt und schließt Bereiche', () => {
    let l = kept(split(open(initial(), 'dash'), 'board', 'row'))
    expect(shape(l)).toEqual([['dash'], ['board']])
    l = kept(split(l, 'chats', 'column'))
    expect(shape(l)).toEqual([['dash'], ['board'], ['chats']])
    const [first, second] = groups(l.root)
    l = kept(move(l, 'chats', first.id, 'dash'))
    expect(shape(l)).toEqual([['chats', 'dash'], ['board']])
    expect(l.focus).toBe(first.id)
    l = kept(move(l, 'chats', first.id))
    expect(shape(l)[0]).toEqual(['dash', 'chats'])
    l = kept(close(activate(l, 'board'), 'board'))
    expect(groups(l.root).some((g) => g.id === second.id)).toBe(false)
    expect(l.focus).toBe(first.id)
    l = kept(close(close(l, 'dash'), 'chats'))
    expect(shape(l)).toEqual([[]])
  })
  it('teilt einen einzelnen Tab nicht von sich selbst ab', () => {
    const l = open(initial(), 'dash')
    expect(split(l, 'dash', 'row')).toBe(l)
  })
  it('hält Grenzen für Bereiche und Tabs ein', () => {
    let l = open(initial(), agent(0))
    for (let i = 1; i < 30; i++) l = split(l, agent(i), i % 2 ? 'row' : 'column')
    expect(groups(l.root)).toHaveLength(maxGroups)
    for (let i = 1; i < 30; i++) l = open(l, agent(i))
    expect(tabs(l.root)).toHaveLength(maxTabs)
    kept(l)
  })
  it('ordnet Vorlagen an, ohne offene Tabs zu verlieren', () => {
    const l = kept(
      arrange(open(open(initial(), 'dash'), 'board'), 'team', [agent(1), agent(2), 'chats']),
    )
    expect(shape(l)).toEqual([[agent(1)], [agent(2)], ['chats', 'dash', 'board']])
    expect(shape(kept(arrange(l, 'focus', ['dash'])))[0]).toHaveLength(5)
    expect(shape(kept(arrange(initial(), 'pair', [])))).toEqual([[]])
  })
  it('berechnet lückenlose Flächen und erkennt zu kleine Fenster', () => {
    let l = arrange(initial(), 'team', [agent(1), agent(2), 'chats'])
    const { boxes, handles } = place(l.root)
    expect(boxes.reduce((n, { box }) => n + box.w * box.h, 0)).toBeCloseTo(1)
    expect(handles).toHaveLength(2)
    expect(fits(l.root, 1280, 700)).toBe(true)
    expect(fits(l.root, 560, 700)).toBe(false)
    expect(fits(l.root, 1280, 380)).toBe(false)
    l = kept(resize(l, handles[0].split.id, 5))
    expect(Math.max(...place(l.root).handles.map((h) => h.split.ratio))).toBe(0.9)
  })
  it('verwirft beschädigte oder widersprüchliche Layouts', () => {
    const good = split(open(initial(), 'dash'), 'board', 'row')
    const broken = (fn: (l: any) => void) => {
      const copy = structuredClone(good)
      fn(copy)
      return restore(JSON.stringify(copy))
    }
    for (const l of [
      restore(null),
      restore('{'),
      restore('[]'),
      broken((l) => (l.root.a.tabs = ['dash', 'dash'])),
      broken((l) => (l.root.b.tabs = ['dash'])),
      broken((l) => (l.root.a.tabs = [])),
      broken((l) => (l.root.a.active = 'chats')),
      broken((l) => (l.root.a.tabs = ['https://example.org'])),
      broken((l) => (l.root.b.id = l.root.a.id)),
      broken((l) => (l.dock.size = 1e9)),
      broken((l) => (l.extra = true)),
    ])
      expect(shape(l)).toEqual([[]])
    expect(broken((l) => (l.focus = 'weg')).focus).toBe(groups(good.root)[0].id)
    expect(views.every((v) => tabs(open(initial(), v).root)[0] === v)).toBe(true)
  })
})
