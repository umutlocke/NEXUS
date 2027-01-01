import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import {
  chatInput,
  manualInput,
  roomInput,
  type Member,
  type Room,
  type Post,
  type Receipt,
  type Letter,
  type LetterRow,
  type Pinned,
  type RoomPage,
  type RoomWindow,
  windowSide,
} from '../shared/chat'
import type { Agent } from '../shared/api'

// One main process owns the queue. A claim never spans the provider call.
export class MessageBus {
  constructor(private db: DatabaseSync) {
    db.exec(`
   CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,title TEXT NOT NULL,members TEXT NOT NULL,created INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS letters(
    id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id),sender TEXT NOT NULL,name TEXT NOT NULL,
    body TEXT NOT NULL,created INTEGER NOT NULL,kind TEXT NOT NULL,model TEXT NOT NULL,priority TEXT NOT NULL,
    reply TEXT REFERENCES letters(id),task TEXT NOT NULL,project TEXT NOT NULL DEFAULT 'local',
    attachments TEXT NOT NULL DEFAULT '[]');
   CREATE INDEX IF NOT EXISTS chat_room ON letters(room);
   CREATE INDEX IF NOT EXISTS chat_task ON letters(task);
   CREATE INDEX IF NOT EXISTS chat_reply ON letters(reply);
   CREATE TABLE IF NOT EXISTS chat_plans(task TEXT PRIMARY KEY REFERENCES letters(id),plan TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS deliveries(
    message TEXT NOT NULL REFERENCES letters(id),target TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'queued', error TEXT NOT NULL DEFAULT '',PRIMARY KEY(message,target));
   UPDATE deliveries SET state='paused',error='Beim Beenden unterbrochen. Zustellung prüfen.'
    WHERE state IN ('running','queued');
  `)
  }
  private atomic<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      this.db.exec('COMMIT')
      return value
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
  create(title: string, agents: Member[]) {
    const input = roomInput.parse({ title, members: agents.map((a) => a.id) })
    const id = randomUUID()
    const snapshots = agents.map(({ id, name, position, provider }) => ({
      id,
      name,
      position,
      provider,
    }))
    this.db
      .prepare('INSERT INTO rooms VALUES(?,?,?,?)')
      .run(id, input.title, JSON.stringify(snapshots), Date.now())
    return id
  }
  rooms(): Room[] {
    return this.db
      .prepare(
        'SELECT rooms.*, (SELECT id FROM letters WHERE room=rooms.id ORDER BY rowid DESC LIMIT 1) latest FROM rooms ORDER BY rooms.rowid DESC',
      )
      .all()
      .map((row) => ({ ...row, members: JSON.parse(String(row.members)) })) as Room[]
  }
  room(id: string) {
    const room = this.db.prepare('SELECT * FROM rooms WHERE id=?').get(id)
    if (!room) throw Error('Chat nicht gefunden.')
    return { ...room, members: JSON.parse(String(room.members)) } as Room
  }
  quote(room: string, id: string) {
    return this.db
      .prepare('SELECT sender,name,body FROM letters WHERE room=? AND id=?')
      .get(room, id) as Pick<Letter, 'sender' | 'name' | 'body'> | undefined
  }
  /** Profiles that wrote the letter or received it from the user or an approved handover. */
  readers(room: string, id: string) {
    return new Set(
      this.db
        .prepare(
          `SELECT sender id FROM letters WHERE room=:room AND id=:id AND sender<>'user'
           UNION SELECT d.target FROM deliveries d JOIN letters l ON l.id=d.message
            WHERE l.room=:room AND l.id=:id`,
        )
        .all({ ':room': room, ':id': id })
        .map((row) => String(row.id)),
    )
  }
  /** Last pinned first. The text is an excerpt. */
  pinned(room: string): Pinned[] {
    this.room(room)
    return this.db
      .prepare(
        `SELECT l.id,l.name,l.sender,l.created,substr(l.body,1,400) body
         FROM result_bookmarks b JOIN letters l ON l.id=b.item
         WHERE b.kind='Chat' AND l.room=? ORDER BY b.rowid DESC LIMIT 200`,
      )
      .all(room) as Pinned[]
  }
  has(id: string) {
    return !!this.db.prepare('SELECT 1 FROM letters WHERE id=?').get(id)
  }
  private insert(input: Post, task: string, agent?: Agent) {
    const room = this.room(input.room)
    const member = (id: string) => room.members.some((m) => m.id === id)
    if (agent && !member(agent.id)) throw Error('Ungültiger Absender.')
    if (input.targets.some((id) => !member(id))) throw Error('Empfänger gehört nicht zum Chat.')
    if (
      input.reply &&
      !this.db.prepare('SELECT 1 FROM letters WHERE room=? AND id=?').get(input.room, input.reply)
    )
      throw Error('Bezug gehört nicht zum Chat.')
    this.db
      .prepare(
        `INSERT INTO letters(id,room,sender,name,body,created,kind,model,priority,reply,task)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        input.id,
        input.room,
        agent?.id ?? 'user',
        agent?.name ?? 'Du',
        input.body,
        Date.now(),
        agent ? (input.targets.length ? 'handoff' : 'answer') : 'message',
        agent?.model || '',
        input.priority,
        input.reply ?? null,
        task,
      )
    const add = this.db.prepare('INSERT INTO deliveries(message,target) VALUES(?,?)')
    for (const id of input.targets) add.run(input.id, id)
  }
  manual(data: unknown) {
    const input = manualInput.parse(data)
    return this.atomic(() => {
      this.room(input.room)
      const id = randomUUID()
      const reply = input.type === 'response' ? input.request : null
      if (
        reply &&
        !this.db
          .prepare(
            `SELECT 1 FROM letters l WHERE l.room=? AND l.id=? AND l.kind='manual'
        AND NOT EXISTS(SELECT 1 FROM letters WHERE reply=l.id AND kind='external')`,
          )
          .get(input.room, reply)
      )
        throw Error('Kein offener Freebuff-Auftrag in diesem Chat.')
      this.db
        .prepare(
          `INSERT INTO letters(id,room,sender,name,body,created,kind,model,priority,reply,task)
        VALUES(?,?,'user',?,?,?,?,'','normal',?,?)`,
        )
        .run(
          id,
          input.room,
          reply ? 'Freebuff · manuell eingefügt' : 'Du · Freebuff-Auftrag',
          input.body,
          Date.now(),
          reply ? 'external' : 'manual',
          reply,
          reply ?? id,
        )
      return id
    })
  }
  post(data: Post) {
    const input = chatInput.parse(data)
    return this.atomic(() => {
      if (this.has(input.id)) return false
      this.insert(input.chain ? { ...input, targets: input.targets.slice(0, 1) } : input, input.id)
      if (input.chain)
        this.db
          .prepare('INSERT INTO chat_plans VALUES(?,?)')
          .run(input.id, JSON.stringify({ ...input.chain, targets: input.targets }))
      return true
    })
  }
  claim(task: string) {
    return this.db
      .prepare(
        `UPDATE deliveries SET state='running' WHERE rowid=(
    SELECT d.rowid FROM deliveries d JOIN letters l ON l.id=d.message
    WHERE l.task=? AND d.state='queued' ORDER BY l.priority='high' DESC,d.rowid LIMIT 1
  ) RETURNING *`,
      )
      .get(task) as Receipt | undefined
  }
  complete(job: Receipt, agent: Agent, text: string, targets: string[] = []) {
    const body = text.trim()
    if (!body || body.length > 48000) throw Error('Antwort leer oder zu lang.')
    return this.atomic(() => {
      if (
        job.target !== agent.id ||
        !this.db
          .prepare(
            "UPDATE deliveries SET state='done' WHERE message=? AND target=? AND state='running'",
          )
          .run(job.message, agent.id).changes
      )
        throw Error('Zustellung nicht aktiv.')
      const parent = this.db
        .prepare('SELECT room,task,priority FROM letters WHERE id=?')
        .get(job.message) as Pick<Letter, 'room' | 'task' | 'priority'>
      const id = randomUUID()
      this.insert(
        { id, room: parent.room, reply: job.message, priority: parent.priority, body, targets },
        parent.task,
        agent,
      )
      return id
    })
  }
  /** Rebuilds an interrupted order. Answered recipients are not asked again. */
  reopen(task: string) {
    const root = this.db
      .prepare(
        `SELECT l.room,l.body,l.reply,l.priority,p.plan FROM letters l
         LEFT JOIN chat_plans p ON p.task=l.id WHERE l.id=? AND l.kind='message'`,
      )
      .get(task)
    if (!root) throw Error('Nachricht nicht gefunden.')
    const receipts = this.db
      .prepare(
        'SELECT d.* FROM deliveries d JOIN letters l ON l.id=d.message WHERE l.task=? ORDER BY d.rowid',
      )
      .all(task) as unknown as Receipt[]
    const plan = root.plan ? JSON.parse(String(root.plan)) : undefined
    const input = chatInput.parse({
      id: task,
      room: root.room,
      body: root.body,
      priority: root.priority,
      reply: root.reply ?? undefined,
      targets: plan?.targets ?? receipts.map((r) => r.target),
      chain: plan && { maxCalls: plan.maxCalls, seconds: plan.seconds },
    })
    const answers = this.db
      .prepare('SELECT name,body FROM letters WHERE task=? AND id<>? ORDER BY rowid')
      .all(task, task) as Pick<Letter, 'name' | 'body'>[]
    return {
      input,
      done: receipts.filter((r) => r.state === 'done').map((r) => r.target),
      open: receipts.filter((r) => r.state !== 'done').length,
      answers,
    }
  }
  requeue(task: string) {
    this.db
      .prepare(
        `UPDATE deliveries SET state='queued',error='' WHERE state IN ('paused','failed','stopped')
         AND message IN (SELECT id FROM letters WHERE task=?)`,
      )
      .run(task)
  }
  fail(job: Receipt, error: string) {
    this.db
      .prepare(
        "UPDATE deliveries SET state='failed',error=? WHERE message=? AND target=? AND state='running'",
      )
      .run(error, job.message, job.target)
  }
  stop(task: string, error = 'Gestoppt.', state: 'paused' | 'stopped' = 'stopped') {
    this.db
      .prepare(
        `UPDATE deliveries SET state=?,error=? WHERE state IN ('queued','running') AND message IN (SELECT id FROM letters WHERE task=?)`,
      )
      .run(state, error, task)
  }
  private group(receipts: Iterable<Receipt>) {
    const groups = new Map<string, Receipt[]>()
    for (const r of receipts) {
      const list = groups.get(r.message) ?? []
      list.push(r)
      groups.set(r.message, list)
    }
    return groups
  }
  read(room: string): Letter[] {
    const groups = this.group(
      this.db
        .prepare(
          'SELECT d.* FROM deliveries d JOIN letters l ON l.id=d.message WHERE l.room=? ORDER BY d.rowid',
        )
        .iterate(room) as Iterable<Receipt>,
    )
    const letters = this.db
      .prepare(
        'SELECT l.*,p.plan FROM letters l LEFT JOIN chat_plans p ON p.task=l.id WHERE l.room=? ORDER BY l.rowid',
      )
      .iterate(room)
    return Array.from(letters, (row) => ({
      ...row,
      plan: row.plan ? JSON.parse(String(row.plan)) : undefined,
      attachments: JSON.parse(String(row.attachments)),
      receipts: groups.get(String(row.id)) ?? [],
    })) as Letter[]
  }
  /** Reads a bounded part of a room or thread. The cost does not depend on the room's length. */
  window({ room, thread, anchor }: RoomWindow): RoomPage {
    const root = thread && this.root(room, thread)
    const scope = root
      ? `l.id IN (WITH RECURSIVE t(id) AS (SELECT :scope UNION ALL
          SELECT c.id FROM letters c JOIN t ON c.reply=t.id) SELECT id FROM t)`
      : 'l.room=:scope'
    const pivot =
      anchor === 'start'
        ? 0
        : anchor &&
          this.db.prepare('SELECT rowid seq FROM letters WHERE room=? AND id=?').get(room, anchor)
            ?.seq
    const select = (range: string, limit: number) =>
      this.db
        .prepare(
          `SELECT l.*,p.plan,substr(q.body,1,300) quote,q.name quoteName,q.created quoteTime,
            EXISTS(SELECT 1 FROM result_bookmarks WHERE kind='Chat' AND item=l.id) pinned,
            EXISTS(SELECT 1 FROM letters x WHERE x.reply=l.id AND x.kind='external') answered
          FROM letters l LEFT JOIN chat_plans p ON p.task=l.id LEFT JOIN letters q ON q.id=l.reply
          WHERE ${scope} ${range} LIMIT ${limit}`,
        )
        .all({ ':scope': root || room, ...(pivot === undefined ? {} : { ':pivot': pivot }) })
    // One row more than shown tells whether there is anything beyond the window.
    let before: Record<string, unknown>[] = []
    let after: Record<string, unknown>[] = []
    let older = false
    let newer = false
    if (pivot === undefined) before = select('ORDER BY l.rowid DESC', 2 * windowSide + 1)
    else {
      const ahead = anchor === 'start' ? 2 * windowSide : windowSide + 1
      if (anchor !== 'start')
        before = select('AND l.rowid<:pivot ORDER BY l.rowid DESC', windowSide + 1)
      after = select('AND l.rowid>=:pivot ORDER BY l.rowid', ahead + 1)
      newer = after.length > ahead
      if (newer) after.pop()
    }
    older = before.length > (pivot === undefined ? 2 * windowSide : windowSide)
    if (older) before.pop()
    const rows = [...before.reverse(), ...after]
    const receipts = this.group(
      this.db
        .prepare(
          'SELECT * FROM deliveries WHERE message IN (SELECT value FROM json_each(?)) ORDER BY rowid',
        )
        .iterate(JSON.stringify(rows.map((row) => row.id))) as Iterable<Receipt>,
    )
    const letters = rows.map((row) => ({
      ...row,
      plan: row.plan ? JSON.parse(String(row.plan)) : undefined,
      attachments: JSON.parse(String(row.attachments)),
      answered: !!row.answered,
      pinned: !!row.pinned,
      receipts: receipts.get(String(row.id)) ?? [],
    })) as unknown as LetterRow[]
    return { room, letters, older, newer }
  }
  /** First letter of the thread that contains the given letter. */
  private root(room: string, id: string) {
    const row = this.db
      .prepare(
        `WITH RECURSIVE up(id,reply) AS (
          SELECT id,reply FROM letters WHERE room=? AND id=?
          UNION ALL SELECT l.id,l.reply FROM letters l JOIN up ON l.id=up.reply)
        SELECT id FROM up WHERE reply IS NULL`,
      )
      .get(room, id)
    if (!row) throw Error('Nachricht gehört nicht zum Chat.')
    return String(row.id)
  }
}
