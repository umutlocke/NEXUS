import { labels } from '../shared/models'
import type { DatabaseSync } from 'node:sqlite'
import { point, user, workspace, system, type Fact, type Point, type Atlas } from '../shared/graph'
import type { Index } from '../shared/memory'
import type { History } from './history'
import type { Cast, Message, Provider, Run } from '../shared/api'
import { other } from '../shared/api'
import type { Letter } from '../shared/chat'
import type { Scope } from '../shared/project-scope'

// Current relationships are deliberately separate from dated evidence.
export function collect(db: DatabaseSync, h: History, project?: Scope): Atlas {
  const points = [user, workspace],
    links: Fact[] = [],
    facts: Fact[] = []
  const projectId = typeof project === 'string' ? project : 'local'
  const add = (p: Point) => {
    points.push(p)
    return p
  }
  const link = (from: Point, to: Point, relation: string) =>
    links.push({ id: 's' + links.length, at: 0, from, to, relation, text: '' })
  let team = h.team.list()
  if (typeof project === 'string' && h.scope) {
    const allowed = new Set(h.scope.members(project).map((m) => m.agent))
    const agentsScoped = team.agents.filter((a) => allowed.has(a.id))
    const positionsScoped = team.positions.filter((r) =>
      agentsScoped.some((a) => a.position === r.id),
    )
    const unitsScoped = team.units.filter((u) => positionsScoped.some((r) => r.unit === u.id))
    team = { ...team, agents: agentsScoped, positions: positionsScoped, units: unitsScoped }
  }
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
  const rooms = new Map(h.bus.rooms(project).map((r) => [r.id, r]))
  for (const r of rooms.values()) {
    const chat = add(point('Chat', r.id, r.title))
    for (const a of r.members)
      link(agents.get(a.id) ?? point('Agent', a.id, a.name), chat, 'Mitglied')
  }
  // The primary key starts with message. Read just this letter's recipients in delivery order.
  const deliveries = db.prepare(
    'SELECT target,state FROM deliveries WHERE message=? ORDER BY rowid',
  )
  const letters = db
    .prepare(
      `SELECT id,room,name,sender,kind,created,body,project FROM letters
       WHERE kind IN ('message','handoff','answer') ORDER BY rowid`,
    )
    .iterate() as Iterable<
    Pick<Letter, 'id' | 'room' | 'name' | 'sender' | 'kind' | 'created' | 'body' | 'project'>
  >
  for (const l of letters) {
    const r = rooms.get(l.room)
    if (!r) continue
    const from = l.sender === 'user' ? user : point('Agent', l.sender, l.name)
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
        project: typeof project === 'string' ? project : project === null ? 'local' : l.project,
        status,
      })
    if (l.kind === 'answer') send(user)
    for (const d of deliveries.iterate(l.id))
      send(
        point(
          'Agent',
          String(d.target),
          r.members.find((a) => a.id === d.target)?.name ?? 'Profil',
        ),
        String(d.state),
      )
  }
  type RunMessage = Message &
    Pick<Run, 'id' | 'title' | 'mode' | 'author' | 'state'> & {
      profiles: string | null
      reviewAt: number | null
      reviewed: number
    }
  const runFilter = h.scope ? h.scope.match('Auftrag', 'r.id', project) : { sql: '1=1', args: [] }
  const messages = db
    .prepare(
      `SELECT m.sender,m.created,m.body,r.id,r.title,r.mode,r.author,r.state,
         a.profiles,s.at reviewAt,
         EXISTS(SELECT 1 FROM messages x WHERE x.run_id=r.id AND x.sender NOT IN ('user',r.author)) reviewed
       FROM messages m JOIN runs r ON r.id=m.run_id
       LEFT JOIN run_agents a ON a.run=r.id LEFT JOIN review_starts s ON s.run=r.id
       WHERE ${runFilter.sql} ORDER BY m.rowid`,
    )
    .iterate(...runFilter.args) as Iterable<RunMessage>
  for (const m of messages) {
    const cast: Cast | undefined = m.profiles ? JSON.parse(m.profiles) : undefined
    const profile = (p: Provider) => {
      const a = cast?.[p]
      return a ? point('Agent', a.id, a.name) : point('Agent', 'default-' + p, labels[p])
    }
    const from = m.sender === 'user' ? user : profile(m.sender)
    const to = m.sender === 'user' ? profile(m.author) : user
    const base = {
      at: m.created,
      channel: m.title,
      text: m.body,
      project: projectId,
      message: 'run:' + m.id + ':' + m.sender,
    }
    facts.push({
      ...base,
      id: base.message,
      from,
      to,
      status:
        m.sender === 'user' && m.state === 'failed' && m.reviewAt === null
          ? 'failed'
          : m.sender === 'user' && m.state === 'running' && m.reviewAt === null
            ? 'running'
            : undefined,
      relation: m.sender === 'user' ? 'Auftrag' : m.sender === m.author ? 'Entwurf' : 'Review',
    })
    if (m.sender === m.author && m.mode === 'review' && (m.reviewAt !== null || m.reviewed))
      facts.push({
        ...base,
        id: base.message + ':review',
        at: m.reviewAt ?? m.created,
        from,
        to: profile(other(m.author)),
        status: m.state === 'running' ? 'running' : m.state === 'failed' ? 'failed' : undefined,
        relation: 'Zur Prüfung',
      })
  }
  const notes = new Map<string, Point>()
  const noteFilter = h.scope ? h.scope.noteMatch('n', project) : { sql: '1=1', args: [] }
  const visible = `FROM notes n WHERE n.archived=0 AND json_extract(n.meta,'$.visible')=1 AND ${noteFilter.sql}
    ORDER BY n.updated DESC,n.rowid DESC`
  for (const { id } of db.prepare('SELECT n.id ' + visible).iterate(...noteFilter.args))
    notes.set(String(id), add(point('Wissen', String(id), '')))
  for (const row of db.prepare('SELECT n.meta ' + visible).iterate(...noteFilter.args)) {
    const n: Index = JSON.parse(String(row.meta))
    const doc = notes.get(n.id)!
    doc.name = n.title
    for (const id of n.links) if (notes.has(id)) link(doc, notes.get(id)!, 'Verweist auf')
    for (const tag of n.tags)
      link(doc, point('Tag', tag.toLowerCase(), '#' + tag.toLowerCase()), 'Markiert')
    if (n.scope === 'Projekt') link(doc, workspace, 'Gehört zu')
  }
  // Resolve forward dependencies without keeping results, plans and events for all cards.
  const cards = new Map<string, Point>()
  const taskFilter = h.scope ? h.scope.match('Aufgabe', 't.id', project) : { sql: '1=1', args: [] }
  for (const { id } of db
    .prepare(`SELECT t.id FROM tasks t WHERE ${taskFilter.sql} ORDER BY t.rowid DESC`)
    .iterate(...taskFilter.args))
    cards.set(String(id), add(point('Aufgabe', String(id), '')))
  for (const t of h.tasks.entries(project)) {
    const card = cards.get(t.id)!
    card.name = t.title
    card.state = t.state
    card.info = t.progress + ' % · ' + t.priority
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
        project: projectId,
      })
    }
  }
  facts.sort((a, b) => a.at - b.at)
  return { points, links, facts }
}
