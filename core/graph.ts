import { labels } from '../shared/models'
import type { DatabaseSync } from 'node:sqlite'
import {
  point,
  user,
  workspace,
  system,
  preview,
  type Fact,
  type Point,
  type Atlas,
  type Texts,
} from '../shared/graph'
import type { Task } from '../shared/tasks'
import type { Index } from '../shared/memory'
import type { History } from './history'
import type { Cast, Message, Provider, Run } from '../shared/api'
import { reviewer } from '../shared/api'

// Chats, runs and cards can hold megabytes of text. The view gets the beginning only.
const shorten = (text: string) =>
  text.length > preview ? { text: text.slice(0, preview), cut: true as const } : { text }
const report = (e: Task['events'][number]) =>
  [
    e.text,
    e.kind === 'Entscheidung' ? '' : e.body,
    e.meter
      ? [
          e.meter.calls + ' Aufrufe',
          e.meter.ms + ' ms',
          (e.meter.tokens ?? '?') + ' Token',
          (e.meter.usd ?? '?') + ' USD',
        ].join(' · ')
      : '',
  ]
    .filter(Boolean)
    .join('\n')

/** Full texts for facts of the graph. Unknown or meanwhile removed entries are left out. */
export function texts(db: DatabaseSync, ids: string[]): Texts {
  const letter = db.prepare(
    "SELECT body FROM letters WHERE id=? AND kind IN ('message','handoff','answer')",
  )
  const message = db.prepare('SELECT body FROM messages WHERE run_id=? AND sender=?')
  const event = db.prepare(
    "SELECT json_extract(data,'$.events['||?||']') event FROM tasks WHERE id=?",
  )
  const result: Texts = {}
  for (const id of ids) {
    const [a, b, c] = id.split(':')
    if (a === 'run') {
      const row = message.get(b, c ?? '')
      if (row) result[id] = String(row.body)
    } else if (/^\d{1,9}$/.test(b)) {
      const row = event.get(b, a)
      if (row?.event) result[id] = report(JSON.parse(String(row.event)))
    } else {
      const row = letter.get(a)
      if (row) result[id] = String(row.body)
    }
  }
  return result
}

// Current relationships are deliberately separate from dated evidence.
export function collect(db: DatabaseSync, h: History): Atlas {
  const points = [user, workspace],
    links: Fact[] = [],
    facts: Fact[] = []
  // The same profile appears in thousands of facts. Sharing it keeps the transfer small.
  const people = new Map<string, Point>()
  const person = (id: string, name: string) => {
    const key = id + ':' + name
    let p = people.get(key)
    if (!p) people.set(key, (p = point('Agent', id, name)))
    return p
  }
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
  // Rows as arrays, and one pass over all deliveries instead of one query per letter.
  const rows = (sql: string) => {
    const query = db.prepare(sql)
    query.setReturnArrays(true)
    return query.iterate() as Iterable<unknown>
  }
  const receipts = new Map<string, string[]>()
  for (const row of rows('SELECT message,target,state FROM deliveries ORDER BY rowid')) {
    const [message, target, state] = row as string[]
    const list = receipts.get(message)
    if (list) list.push(target, state)
    else receipts.set(message, [target, state])
  }
  const members = new Map(
    [...rooms].map(([id, r]) => [id, new Map(r.members.map((a) => [a.id, a.name]))]),
  )
  for (const row of rows(
    `SELECT id,room,name,sender,kind,created,substr(body,1,${preview + 1}),project
     FROM letters WHERE kind IN ('message','handoff','answer') ORDER BY rowid`,
  )) {
    const [id, room, name, sender, kind, created, text, project] = row as [
      ...[string, string, string, string, string],
      number,
      string,
      string,
    ]
    const l = { id, room, name, sender, kind, created, body: text, project }
    const r = rooms.get(l.room)!
    const from = l.sender === 'user' ? user : person(l.sender, l.name)
    const body = shorten(l.body)
    const send = (to: Point, status?: string) =>
      facts.push({
        id: l.id + ':' + to.id,
        at: l.created,
        from,
        to,
        relation: l.kind === 'handoff' ? 'Übergabe' : l.kind === 'answer' ? 'Antwort' : 'Nachricht',
        ...body,
        channel: r.title,
        message: l.id,
        project: l.project,
        status,
      })
    if (l.kind === 'answer') send(user)
    const known = members.get(l.room)!
    const list = receipts.get(l.id) ?? []
    for (let i = 0; i < list.length; i += 2)
      send(person(list[i], known.get(list[i]) ?? 'Profil'), list[i + 1])
  }
  type RunMessage = Message &
    Pick<Run, 'id' | 'title' | 'mode' | 'author' | 'state'> & {
      profiles: string | null
      reviewAt: number | null
      reviewed: number
    }
  const messages = db
    .prepare(
      `SELECT m.sender,m.created,substr(m.body,1,${preview + 1}) body,r.id,r.title,r.mode,r.author,r.state,
         a.profiles,s.at reviewAt,
         EXISTS(SELECT 1 FROM messages x WHERE x.run_id=r.id AND x.sender NOT IN ('user',r.author)) reviewed
       FROM messages m JOIN runs r ON r.id=m.run_id
       LEFT JOIN run_agents a ON a.run=r.id LEFT JOIN review_starts s ON s.run=r.id
       ORDER BY m.rowid`,
    )
    .iterate() as Iterable<RunMessage>
  for (const m of messages) {
    const cast: Cast | undefined = m.profiles ? JSON.parse(m.profiles) : undefined
    const profile = (p: Provider) => {
      const a = cast?.[p]
      return a ? person(a.id, a.name) : person('default-' + p, labels[p])
    }
    const from = m.sender === 'user' ? user : profile(m.sender)
    const to = m.sender === 'user' ? profile(m.author) : user
    const base = {
      at: m.created,
      channel: m.title,
      ...shorten(m.body),
      project: 'local',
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
        to: profile(reviewer(m.author, cast)),
        status: m.state === 'running' ? 'running' : m.state === 'failed' ? 'failed' : undefined,
        relation: 'Zur Prüfung',
      })
  }
  const notes = new Map<string, Point>()
  const visible = `FROM notes WHERE archived=0 AND json_extract(meta,'$.visible')=1
    ORDER BY updated DESC,rowid DESC`
  for (const { id } of db.prepare('SELECT id ' + visible).iterate())
    notes.set(String(id), add(point('Wissen', String(id), '')))
  for (const row of db.prepare('SELECT meta ' + visible).iterate()) {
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
  for (const { id } of db.prepare('SELECT id FROM tasks ORDER BY rowid DESC').iterate())
    cards.set(String(id), add(point('Aufgabe', String(id), '')))
  // Defaults for cards of older versions. The full check of every card took as long as reading it.
  const blank = { description: '', artifacts: '', owner: '', reviewer: '', room: '', depends: [] }
  const current = { state: 'Backlog', progress: 0, priority: 'Normal', events: [] }
  // Most cards have no tag at all, so the costly search runs only after a quick look.
  const tags = (text: string) =>
    text.includes('#')
      ? new Set(
          Array.from(text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]{1,60})(?=\s|$|[.,!])/gu), (m) =>
            m[1].toLowerCase(),
          ),
        )
      : []
  const tag = (s: string) => point('Tag', s, '#' + s)
  for (const row of db.prepare('SELECT data FROM tasks ORDER BY rowid DESC').iterate()) {
    const t: Task = { ...blank, ...current, ...JSON.parse(String(row.data)) }
    const card = cards.get(t.id)!
    card.name = t.title
    card.state = t.state
    card.info = t.progress + ' % · ' + t.priority
    link(card, workspace, 'Gehört zu')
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
    let target: Point | undefined
    for (const [i, e] of t.events.entries()) {
      const id = t.id + ':' + i
      const name = e.title ?? 'Aufgabe ' + t.id.slice(0, 6)
      if (target?.name !== name || target.state !== e.state)
        target = { ...point('Aufgabe', t.id, name), state: e.state }
      const actor = e.actor
        ? person(e.actor.id, e.actor.name)
        : e.kind === 'Benutzer' || e.kind === 'Entscheidung'
          ? user
          : system
      facts.push({
        id,
        at: e.time,
        from: e.kind === 'Delegation' ? target : actor,
        to: e.kind === 'Delegation' ? actor : target,
        relation: e.kind ?? 'Status',
        ...shorten(report(e)),
        channel: target.name,
        project: 'local',
      })
    }
  }
  facts.sort((a, b) => a.at - b.at)
  return { points, links, facts }
}
