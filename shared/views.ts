import { type Atlas, type Fact, type Point, point } from './graph'
import { network, type Scene } from './network'
export const modes = [
  'Global',
  'Agenten',
  'Organisation',
  'Aufgaben',
  'Wissen',
  'Live',
  'Lokal',
] as const
export type Mode = (typeof modes)[number]
export const initial = {
  mode: 'Global' as Mode,
  agent: '',
  project: '',
  tag: '',
  kind: '',
  start: '',
  end: '',
  strength: 1,
  messages: false,
  focus: [] as string[],
}
export type Filters = typeof initial
export function dated(data: Atlas, start: string, end: string) {
  const min = start ? new Date(start + 'T00:00:00').getTime() : -Infinity
  const max = end ? new Date(end + 'T23:59:59.999').getTime() : Infinity
  return data.facts.filter((f) => f.at >= min && f.at <= max).map(({ status, ...fact }) => fact)
}
const touches = (f: Fact, id: string) => f.from.id === id || f.to.id === id
export function view(data: Atlas, q: Filters, now = Date.now()) {
  const { mode, agent, tag, kind, focus } = q
  const range = !!(q.start || q.end)
  const temporal = range || mode === 'Live'
  const links = temporal ? [] : data.links
  let facts: Fact[] = range ? dated(data, q.start, q.end) : data.facts
  if (mode === 'Live')
    facts = facts.filter(
      (f) => f.at >= now - 300000 || f.status === 'running' || f.status === 'queued',
    )
  const includes = (p: Point) =>
    mode === 'Agenten'
      ? ['Benutzer', 'Agent'].includes(p.kind)
      : mode === 'Organisation'
        ? ['Abteilung', 'Position', 'Agent'].includes(p.kind)
        : mode === 'Wissen'
          ? ['Dokument', 'Tag', 'Aufgabe', 'Wissen'].includes(p.kind)
          : mode === 'Aufgaben'
            ? p.kind === 'Aufgabe'
            : true
  const match = (f: Fact) => {
    if (q.project && q.project !== (f.project ?? 'local')) return false
    if (agent && !touches(f, agent)) return false
    if (mode === 'Organisation') return !f.at && includes(f.from) && includes(f.to)
    if (mode === 'Aufgaben') return includes(f.from) || includes(f.to)
    if (mode === 'Wissen') return !f.at && includes(f.from) && includes(f.to)
    return includes(f.from) && includes(f.to)
  }
  const unrestricted = mode === 'Global' && !agent && !q.project
  if (!unrestricted) facts = facts.filter(match)
  const selectedLinks = unrestricted ? links : links.filter(match)
  const extras: Fact[] = []
  const origin: string[] = []
  const expanded = new Set<string>()
  for (const f of facts) {
    if ((q.messages && f.message) || f.relation === 'Entscheidung') {
      const mid = f.message
        ? point('Nachricht', f.message, f.text.slice(0, 40))
        : point('Entscheidung', f.id, f.text.split(' · ')[1] || 'Entscheidung')
      expanded.add(f.id)
      extras.push({ ...f, id: f.id + '-a', to: mid }, { ...f, id: f.id + '-b', from: mid })
      origin.push(f.id, f.id)
    }
  }
  const points =
    temporal || agent
      ? []
      : q.project
        ? data.points.filter((p) => p.kind === 'Projekt' && p.id === 'Projekt:' + q.project)
        : mode === 'Wissen'
          ? data.points.filter((p) => p.kind === 'Wissen')
          : unrestricted
            ? data.points
            : data.points.filter(includes)
  const scene = network({
    points,
    links: selectedLinks,
    facts: expanded.size ? facts.filter((f) => !expanded.has(f.id)).concat(extras) : facts,
  })
  let edges = q.strength <= 1 ? scene.edges : scene.edges.filter((b) => b.weight >= q.strength)
  const keep = new Set<string>()
  if (tag) {
    const area = new Set([tag])
    for (const e of edges)
      if ([e.source, e.target].includes(tag)) {
        area.add(e.source)
        area.add(e.target)
      }
    edges = edges.filter((e) => area.has(e.source) && area.has(e.target))
  }
  if (mode === 'Lokal' || focus.length) {
    const roots = new Set(focus)
    edges = edges.filter((e) => roots.has(e.source) || roots.has(e.target))
    for (const id of roots) keep.add(id)
  }
  if (kind) {
    const ids = new Set(scene.points.filter((p) => p.kind === kind).map((p) => p.id))
    edges = edges.filter((e) => ids.has(e.source) || ids.has(e.target))
    if (!tag && !focus.length && q.strength === 1 && mode !== 'Lokal')
      for (const id of ids) keep.add(id)
  }
  if (kind || tag || focus.length || mode === 'Lokal' || q.strength > 1) {
    for (const e of edges) {
      keep.add(e.source)
      keep.add(e.target)
    }
    scene.points = scene.points.filter((p) => keep.has(p.id))
  }
  scene.edges = edges
  const visible = new Set<string>()
  for (const edge of edges) for (const f of edge.items) visible.add(f.id)
  // Expanded events stay in the event list once, although the graph shows their split parts.
  for (let i = 0; i < extras.length; i++) if (visible.has(extras[i].id)) visible.add(origin[i])
  return { scene, facts: facts.filter((f) => visible.has(f.id)) }
}
// Retain the full index for lookup. Only materialize a bounded neighbourhood in WebGL.
export function display(scene: Scene, priorities: string[], max = 500): Scene {
  if (scene.points.length <= max && scene.edges.length <= 3000) return scene
  const keep = new Set(priorities.slice(0, max))
  const high = new Set(keep)
  const priority = (e: Scene['edges'][number]) => Number(high.has(e.source) || high.has(e.target))
  const ranked = scene.edges
    .slice()
    .sort((a, b) => (high.size && priority(b) - priority(a)) || b.weight - a.weight)
  const edges = [] as Scene['edges']
  for (const edge of ranked) {
    if (edges.length >= 3000) break
    if (keep.size + Number(!keep.has(edge.source)) + Number(!keep.has(edge.target)) > max) continue
    keep.add(edge.source)
    keep.add(edge.target)
    edges.push(edge)
  }
  for (const p of scene.points) {
    if (keep.size >= max) break
    keep.add(p.id)
  }
  return { ...scene, points: scene.points.filter((p) => keep.has(p.id)), edges }
}
