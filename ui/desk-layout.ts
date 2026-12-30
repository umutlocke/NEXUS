import { z } from 'zod'

/** Existing pages that can be opened as a tab. */
export const views = ['dash', 'board', 'chats', 'graph', 'library', 'results'] as const
export type View = (typeof views)[number]
export const viewNames: Record<View, string> = {
  dash: 'Leitstand',
  board: 'Aufgaben',
  chats: 'Chats',
  graph: 'Graph',
  library: 'Wissen',
  results: 'Ergebnisse',
}
export const docks = ['terminal', 'errors', 'processes', 'events', 'links', 'data'] as const
export type Dock = (typeof docks)[number]

/** A tab is its own key: a page, or "agent:", "room:" or "project:" with an id. */
const tab = z.union([z.enum(views), z.string().regex(/^(agent|room|project):[0-9a-f-]{36}$/)])
export type Tab = View | `${'agent' | 'room' | 'project'}:${string}`
export type Group = { type: 'group'; id: string; tabs: Tab[]; active: Tab | '' }
export type Split = {
  type: 'split'
  id: string
  dir: 'row' | 'column'
  ratio: number
  a: Node
  b: Node
}
export type Node = Group | Split
export type Layout = {
  root: Node
  focus: string
  /** Shows only the focused area without giving up the others. */
  single: boolean
  nav: { open: boolean; size: number }
  side: { open: boolean; size: number }
  dock: { open: boolean; size: number; tab: Dock }
  project: string
  /** Problems up to this time were acknowledged. */
  seen: number
}
export const maxGroups = 6
export const maxTabs = 16
const share = z.number().min(0.1).max(0.9)
const group = z.strictObject({
  type: z.literal('group'),
  id: z.string().min(1).max(40),
  tabs: z.array(tab).max(maxTabs),
  active: z.union([z.literal(''), tab]),
})
const node: z.ZodType<Node> = z.lazy(() =>
  z.union([
    group as unknown as z.ZodType<Group>,
    z.strictObject({
      type: z.literal('split'),
      id: z.string().min(1).max(40),
      dir: z.enum(['row', 'column']),
      ratio: share,
      a: node,
      b: node,
    }),
  ]),
)
const limits = { nav: [170, 420], side: [240, 560], dock: [120, 700] } as const
const size = (key: keyof typeof limits) => z.number().min(limits[key][0]).max(limits[key][1])
const layout = z.strictObject({
  root: node,
  focus: z.string().max(40),
  single: z.boolean(),
  nav: z.strictObject({ open: z.boolean(), size: size('nav') }),
  side: z.strictObject({ open: z.boolean(), size: size('side') }),
  dock: z.strictObject({ open: z.boolean(), size: size('dock'), tab: z.enum(docks) }),
  project: z.string().max(40),
  seen: z.number().min(0),
})
export const clamp = (key: keyof typeof limits, value: number) =>
  Math.round(Math.min(limits[key][1], Math.max(limits[key][0], value)))
export const range = (key: keyof typeof limits) => limits[key]

const key = () => crypto.randomUUID()
const area = (tabs: Tab[] = []): Group => ({
  type: 'group',
  id: key(),
  tabs,
  active: tabs[0] ?? '',
})
export function initial(): Layout {
  const root = area()
  return {
    root,
    focus: root.id,
    single: false,
    nav: { open: true, size: 220 },
    side: { open: true, size: 320 },
    dock: { open: false, size: 240, tab: 'terminal' },
    project: '',
    seen: Date.now(),
  }
}
export const groups = (n: Node): Group[] =>
  n.type === 'group' ? [n] : [...groups(n.a), ...groups(n.b)]
const splits = (n: Node): Split[] => (n.type === 'group' ? [] : [n, ...splits(n.a), ...splits(n.b)])
export const tabs = (n: Node) => groups(n).flatMap((g) => g.tabs)
export const holder = (n: Node, t: Tab) => groups(n).find((g) => g.tabs.includes(t))
export const focused = (l: Layout) => groups(l.root).find((g) => g.id === l.focus)!

/** Anything unknown, damaged or too large falls back to the default layout. */
export function restore(text: string | null): Layout {
  try {
    const l = layout.parse(JSON.parse(text ?? '')) as Layout
    const all = groups(l.root)
    const open = tabs(l.root)
    const ids = [...all, ...splits(l.root)].map((n) => n.id)
    if (
      all.length > maxGroups ||
      open.length > maxTabs ||
      new Set(open).size !== open.length ||
      new Set(ids).size !== ids.length ||
      all.some((g) => (g.active ? !g.tabs.includes(g.active) : !!g.tabs.length)) ||
      (all.length > 1 && all.some((g) => !g.tabs.length))
    )
      return initial()
    return all.some((g) => g.id === l.focus) ? l : { ...l, focus: all[0].id }
  } catch {
    return initial()
  }
}

/** Replaces one node. Returning undefined removes it, its neighbour takes the space. */
function change(n: Node, id: string, fn: (n: Node) => Node | undefined): Node | undefined {
  if (n.id === id) return fn(n)
  if (n.type === 'group') return n
  const a = change(n.a, id, fn),
    b = change(n.b, id, fn)
  if (!a || !b) return a ?? b
  return a === n.a && b === n.b ? n : { ...n, a, b }
}
const edit = (n: Node, id: string, fn: (g: Group) => Group) =>
  change(n, id, (g) => (g.type === 'group' ? fn(g) : g))!

export function activate(l: Layout, t: Tab): Layout {
  const g = holder(l.root, t)
  if (!g || (g.active === t && l.focus === g.id)) return l
  return { ...l, focus: g.id, root: edit(l.root, g.id, (x) => ({ ...x, active: t })) }
}
/** Opens a tab once. An open tab is brought to the front instead of doubled. */
export function open(l: Layout, t: Tab): Layout {
  if (holder(l.root, t)) return activate(l, t)
  if (tabs(l.root).length >= maxTabs) return l
  return {
    ...l,
    root: edit(l.root, l.focus, (g) => ({ ...g, tabs: [...g.tabs, t], active: t })),
  }
}
function settle(l: Layout, root: Node): Layout {
  const all = groups(root)
  return {
    ...l,
    root,
    focus: all.some((g) => g.id === l.focus) ? l.focus : all[0].id,
    single: l.single && all.length > 1,
  }
}
function without(n: Node, t: Tab): Node {
  const g = holder(n, t)
  if (!g) return n
  const at = g.tabs.indexOf(t)
  const rest = g.tabs.filter((x) => x !== t)
  if (!rest.length && n.type === 'split') return change(n, g.id, () => undefined)!
  return edit(n, g.id, (x) => ({
    ...x,
    tabs: rest,
    active: x.active === t ? (rest[Math.min(at, rest.length - 1)] ?? '') : x.active,
  }))
}
export const close = (l: Layout, t: Tab) => settle(l, without(l.root, t))

/** Moves a tab into another area, or within its own when `before` names a neighbour. */
export function move(l: Layout, t: Tab, target: string, before?: Tab): Layout {
  const from = holder(l.root, t)
  if (!from || before === t || !groups(l.root).some((g) => g.id === target)) return l
  if (from.id === target && !before && from.tabs.at(-1) === t) return activate(l, t)
  const put = (list: Tab[]) => {
    const rest = list.filter((x) => x !== t)
    const at = before ? rest.indexOf(before) : -1
    return at < 0 ? [...rest, t] : [...rest.slice(0, at), t, ...rest.slice(at)]
  }
  const base = from.id === target ? l.root : without(l.root, t)
  const root = edit(base, target, (g) => ({ ...g, tabs: put(g.tabs), active: t }))
  return settle({ ...l, focus: target }, root)
}
/** Puts a tab into a new area to the right of or below `target`. */
export function split(l: Layout, t: Tab, dir: Split['dir'], target = l.focus): Layout {
  const from = holder(l.root, t)
  const goal = groups(l.root).find((g) => g.id === target)
  if (!goal || (from?.id === target && from.tabs.length < 2)) return from ? activate(l, t) : l
  if (!from && tabs(l.root).length >= maxTabs) return l
  // A tab that leaves its last place frees that area again.
  if (groups(l.root).length - (from?.tabs.length === 1 ? 1 : 0) >= maxGroups) return l
  if (!goal.tabs.length) return open({ ...l, focus: target }, t)
  const b = area([t])
  const root = change(without(l.root, t), target, (a) => ({
    type: 'split',
    id: key(),
    dir,
    ratio: 0.5,
    a,
    b,
  }))!
  return { ...settle(l, root), focus: b.id, single: false }
}
export function resize(l: Layout, id: string, ratio: number): Layout {
  const value = Math.min(0.9, Math.max(0.1, ratio))
  return { ...l, root: change(l.root, id, (n) => ({ ...n, ratio: value }) as Node)! }
}

/** Arranges tabs anew. Tabs that are open already stay open in the last area. */
export function arrange(l: Layout, shape: 'focus' | 'pair' | 'team', wanted: Tab[]): Layout {
  const open = tabs(l.root)
  const list = [...new Set([...wanted, ...open])].slice(0, maxTabs)
  const count = Math.min({ focus: 1, pair: 2, team: 3 }[shape], Math.max(1, list.length))
  const areas = Array.from({ length: count }, (_, i) => area([list[i]].filter(Boolean)))
  areas[count - 1].tabs.push(...list.slice(count))
  const row = (): Node =>
    count === 1
      ? areas[0]
      : { type: 'split', id: key(), dir: 'row', ratio: 0.5, a: areas[0], b: areas[1] }
  const root: Node =
    count < 3
      ? row()
      : { type: 'split', id: key(), dir: 'column', ratio: 0.5, a: row(), b: areas[2] }
  return { ...l, root, focus: areas[count - 1].id, single: false }
}

export type Box = { x: number; y: number; w: number; h: number }
export type Handle = Box & { split: Split; area: Box }
/** Flat rectangles in parts of the whole. Moving an area this way never recreates its content. */
export function place(n: Node, box: Box = { x: 0, y: 0, w: 1, h: 1 }) {
  const boxes: { group: Group; box: Box }[] = []
  const handles: Handle[] = []
  function walk(n: Node, box: Box) {
    if (n.type === 'group') return void boxes.push({ group: n, box })
    const { x, y, w, h } = box
    if (n.dir === 'row') {
      const cut = w * n.ratio
      walk(n.a, { x, y, w: cut, h })
      handles.push({ split: n, area: box, x: x + cut, y, w: 0, h })
      walk(n.b, { x: x + cut, y, w: w - cut, h })
    } else {
      const cut = h * n.ratio
      walk(n.a, { x, y, w, h: cut })
      handles.push({ split: n, area: box, x, y: y + cut, w, h: 0 })
      walk(n.b, { x, y: y + cut, w, h: h - cut })
    }
  }
  walk(n, box)
  return { boxes, handles }
}
/** The smallest area in which a chat is still usable. */
export const least = { w: 300, h: 240 }
export const fits = (n: Node, width: number, height: number) =>
  place(n).boxes.every(({ box }) => box.w * width >= least.w && box.h * height >= least.h)
