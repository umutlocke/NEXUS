import { type Atlas, type Fact, type Point } from './graph'
export type Bundle = { id: string; source: string; target: string; items: Fact[]; weight: number }
export type Scene = {
  points: Point[]
  edges: Bundle[]
  active: Set<string>
  waiting: Set<string>
  errors: Set<string>
}
export function network(data: Atlas): Scene {
  const nodes = new Map<string, Point>(),
    edges = new Map<string, Bundle>()
  const active = new Set<string>(),
    waiting = new Set<string>(),
    errors = new Set<string>()
  const tasks = new Map<string, string>()
  function add(item: Fact) {
    const { from, to, status } = item
    nodes.set(from.id, from)
    nodes.set(to.id, to)
    if (status === 'running') active.add(to.id)
    if (status === 'queued' || status === 'paused') waiting.add(to.id)
    if (status === 'failed') errors.add(to.id)
    if (item.relation === 'Delegation') tasks.set(from.id, to.id)
    if (from.id === to.id) return
    const a = from.id < to.id ? from.id : to.id
    const b = from.id < to.id ? to.id : from.id
    const id = JSON.stringify([a, b])
    let edge = edges.get(id)
    if (!edge) {
      edge = { id, source: a, target: b, items: [], weight: 0 }
      edges.set(id, edge)
    }
    edge.items.push(item)
    edge.weight++
  }
  for (const item of data.links) add(item)
  for (const item of data.facts) add(item)
  for (const p of data.points) nodes.set(p.id, p)
  for (const [id, agent] of tasks) {
    const task = nodes.get(id)
    if (task?.state === 'Wartet auf Agent' || task?.state === 'Im Review') active.add(agent)
  }
  for (const p of nodes.values()) {
    if (p.state === 'Blockiert') errors.add(p.id)
    if (p.state === 'Wartet auf Benutzer') waiting.add(p.id)
  }
  return { points: [...nodes.values()], edges: [...edges.values()], active, waiting, errors }
}
