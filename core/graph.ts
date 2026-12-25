import type { DatabaseSync } from 'node:sqlite'
import { point, user, workspace, system, type Fact, type Point, type Atlas } from '../shared/graph'
import type { History } from './history'
import type { Message, Provider } from '../shared/api'
import { other } from '../shared/api'
import type { Letter, Receipt } from '../shared/chat'

// Current relationships are deliberately separate from dated evidence.
export function collect(db: DatabaseSync, h: History): Atlas {
  const points = [user, workspace],
    links: Fact[] = [],
    facts: Fact[] = []
  const add = (p: Point) => {
    points.push(p)
    return p
  }
  const link = (from: Point, to: Point, relation: string) =>
    links.push({ id: 's' + links.length, at: 0, from, to, relation, text: '' })
  const team = h.team.list()
  const agents = new Map(
    team.agents.map((a) => [
      a.id,
      add({
        ...point('Agent', a.id, a.name),
        state: a.state,
        info: [a.provider, a.model].filter(Boolean).join(' · '),
      }),
    ]),
  )
  const units = new Map(team.units.map((u) => [u.id, add(point('Abteilung', u.id, u.name))]))
  const roles = new Map(team.positions.map((r) => [r.id, add(point('Position', r.id, r.name))]))
  for (const u of team.units)
    if (u.parent) link(units.get(u.id)!, units.get(u.parent)!, 'Unterstellt')
  for (const r of team.positions)
    if (r.unit) link(roles.get(r.id)!, units.get(r.unit)!, 'Gehört zu')
  for (const a of team.agents)
    if (a.position) link(agents.get(a.id)!, roles.get(a.position)!, 'Besetzt')
  const rooms = new Map(h.bus.rooms().map((r) => [r.id, r]))
  for (const r of rooms.values()) {
    const chat = add(point('Chat', r.id, r.title))
    for (const a of r.members)
      link(agents.get(a.id) ?? point('Agent', a.id, a.name), chat, 'Mitglied')
  }
  const deliveries = new Map<string, Receipt[]>()
  for (const d of db.prepare('SELECT * FROM deliveries ORDER BY rowid').all() as Receipt[]) {
    const group = deliveries.get(d.message) ?? []
    group.push(d)
    deliveries.set(d.message, group)
  }
  for (const l of db.prepare('SELECT * FROM letters ORDER BY rowid').all() as Pick<
    Letter,
    'id' | 'room' | 'name' | 'sender' | 'kind' | 'created' | 'body' | 'project'
  >[]) {
    const r = rooms.get(l.room)!
    const from = l.sender === 'user' ? user : point('Agent', l.sender, l.name)
    const targets = deliveries.get(l.id) ?? []
    const send = (to: Point, status?: string) =>
      facts.push({
        id: l.id + ':' + to.id,
        at: l.created,
        from,
        to,
        relation: l.kind === 'handoff' ? 'Übergabe' : l.kind === 'answer' ? 'Antwort' : 'Nachricht',
        text: l.body,
        channel: r.title,
        message: l.id,
        project: l.project,
        status,
      })
    if (l.kind === 'answer') send(user)
    for (const d of targets)
      send(
        point('Agent', d.target, r.members.find((a) => a.id === d.target)?.name ?? 'Profil'),
        d.state,
      )
  }
  const runs = new Map(h.runs().map((r) => [r.id, r]))
  const reviews = new Map(
    db
      .prepare('SELECT * FROM review_starts')
      .all()
      .map((row) => [String(row.run), Number(row.at)]),
  )
  const messages = db.prepare('SELECT * FROM messages ORDER BY rowid').all() as (Message & {
    run_id: string
  })[]
  const reviewed = new Set(
    messages
      .filter((m) => m.sender !== 'user' && m.sender !== runs.get(m.run_id)?.author)
      .map((m) => m.run_id),
  )
  for (const m of messages) {
    const r = runs.get(m.run_id)!
    const profile = (p: Provider) => {
      const a = r.cast?.[p]
      return a
        ? point('Agent', a.id, a.name)
        : point('Agent', 'default-' + p, p === 'codex' ? 'Codex' : 'Claude Code')
    }
    const from = m.sender === 'user' ? user : profile(m.sender)
    const to = m.sender === 'user' ? profile(r.author) : user
    const base = {
      at: m.created,
      channel: r.title,
      text: m.body,
      project: 'local',
      message: 'run:' + r.id + ':' + m.sender,
    }
    facts.push({
      ...base,
      id: base.message,
      from,
      to,
      status:
        m.sender === 'user' && r.state === 'failed' && !reviews.has(r.id)
          ? 'failed'
          : m.sender === 'user' && r.state === 'running' && !reviews.has(r.id)
            ? 'running'
            : undefined,
      relation: m.sender === 'user' ? 'Auftrag' : m.sender === r.author ? 'Entwurf' : 'Review',
    })
    if (m.sender === r.author && r.mode === 'review' && (reviews.has(r.id) || reviewed.has(r.id)))
      facts.push({
        ...base,
        id: base.message + ':review',
        at: reviews.get(r.id) ?? m.created,
        from,
        to: profile(other(r.author)),
        status: r.state === 'running' ? 'running' : r.state === 'failed' ? 'failed' : undefined,
        relation: 'Zur Prüfung',
      })
  }
  const shared = h.memory.list().filter((n) => n.visible)
  const notes = new Map(shared.map((n) => [n.id, add(point('Wissen', n.id, n.title))]))
  for (const n of shared) {
    const doc = notes.get(n.id)!
    for (const id of n.links) if (notes.has(id)) link(doc, notes.get(id)!, 'Verweist auf')
    for (const tag of n.tags)
      link(doc, point('Tag', tag.toLowerCase(), '#' + tag.toLowerCase()), 'Markiert')
    if (n.scope === 'Projekt') link(doc, workspace, 'Gehört zu')
  }
  const tasks = h.tasks.list()
  const cards = new Map(
    tasks.map((t) => [
      t.id,
      add({
        ...point('Aufgabe', t.id, t.title),
        state: t.state,
        info: t.progress + ' % · ' + t.priority,
      }),
    ]),
  )
  for (const t of tasks) {
    const card = cards.get(t.id)!
    link(card, workspace, 'Gehört zu')
    const tags = (text: string) => [
      ...new Set(
        Array.from(text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]{1,60})(?=\s|$|[.,!])/gu), (m) =>
          m[1].toLowerCase(),
        ),
      ),
    ]
    const tag = (s: string) => point('Tag', s, '#' + s)
    for (const s of tags(t.title + ' ' + t.description + ' ' + t.artifacts))
      link(card, tag(s), 'Markiert')
    for (const line of new Set(
      t.artifacts
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    )) {
      const ref = line.replace(/(?:^|\s)#[\p{L}\p{N}_-]+(?=\s|$)/gu, '').trim()
      if (!ref) continue
      const doc = point('Dokument', ref, ref)
      link(card, doc, 'Referenziert')
      for (const s of tags(line)) link(doc, tag(s), 'Markiert')
    }
    if (t.owner && agents.has(t.owner)) link(agents.get(t.owner)!, card, 'Verantwortlich')
    if (t.reviewer && agents.has(t.reviewer)) link(agents.get(t.reviewer)!, card, 'Prüfprofil')
    if (t.room && rooms.has(t.room))
      link(card, point('Chat', t.room, rooms.get(t.room)!.title), 'Diskussion')
    for (const id of t.depends) if (cards.has(id)) link(card, cards.get(id)!, 'Abhängig von')
    for (const [i, e] of t.events.entries()) {
      const id = t.id + ':' + i
      const target = {
        ...point('Aufgabe', t.id, e.title ?? 'Aufgabe ' + t.id.slice(0, 6)),
        state: e.state,
      }
      const actor = e.actor
        ? point('Agent', e.actor.id, e.actor.name)
        : e.kind === 'Benutzer' || e.kind === 'Entscheidung'
          ? user
          : system
      const detail = e.meter
        ? [
            e.meter.calls + ' Aufrufe',
            e.meter.ms + ' ms',
            (e.meter.tokens ?? '?') + ' Token',
            (e.meter.usd ?? '?') + ' USD',
          ].join(' · ')
        : ''
      facts.push({
        id,
        at: e.time,
        from: e.kind === 'Delegation' ? target : actor,
        to: e.kind === 'Delegation' ? actor : target,
        relation: e.kind ?? 'Status',
        text: [e.text, e.kind === 'Entscheidung' ? '' : e.body, detail].filter(Boolean).join('\n'),
        channel: target.name,
        project: 'local',
      })
    }
  }
  facts.sort((a, b) => a.at - b.at)
  return { points, links, facts }
}
