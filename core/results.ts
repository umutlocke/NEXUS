import type { DatabaseSync } from 'node:sqlite'
import type { Assignment, Hit, Search, Matches } from '../shared/results'
import { labels } from '../shared/models'

const tables = { Auftrag: 'runs', Chat: 'letters', Aufgabe: 'tasks', Wissen: 'notes' }
export function setupResults(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS result_bookmarks(kind TEXT NOT NULL,item TEXT NOT NULL,PRIMARY KEY(kind,item));
 CREATE TRIGGER IF NOT EXISTS remove_note_bookmark AFTER DELETE ON notes
 BEGIN DELETE FROM result_bookmarks WHERE kind='Wissen' AND item=OLD.id; END;
 CREATE TABLE IF NOT EXISTS result_projects(
 kind TEXT NOT NULL, item TEXT NOT NULL, project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 PRIMARY KEY(kind,item));
 CREATE TRIGGER IF NOT EXISTS remove_note_project AFTER DELETE ON notes
 BEGIN DELETE FROM result_projects WHERE kind='Wissen' AND item=OLD.id; END;`)
}
export function mark(db: DatabaseSync, { kind, id, saved }: import('../shared/results').Bookmark) {
  if (!db.prepare('SELECT 1 FROM ' + tables[kind] + ' WHERE id=?').get(id))
    throw Error('Quelle fehlt.')
  db.prepare(
    saved
      ? 'INSERT OR IGNORE INTO result_bookmarks VALUES(?,?)'
      : 'DELETE FROM result_bookmarks WHERE kind=? AND item=?',
  ).run(kind, id)
}
export function assign(db: DatabaseSync, { kind, id, project }: Assignment) {
  if (!db.prepare('SELECT 1 FROM ' + tables[kind] + ' WHERE id=?').get(id))
    throw Error('Quelle fehlt.')
  if (project)
    db.prepare('INSERT OR REPLACE INTO result_projects VALUES(?,?,?)').run(kind, id, project)
  else db.prepare('DELETE FROM result_projects WHERE kind=? AND item=?').run(kind, id)
}
const sources = {
  Auftrag: `SELECT r.rowid seq,r.id,r.created time,r.title,r.author,r.mode,a.profiles FROM runs r LEFT JOIN run_agents a ON a.run=r.id`,
  Chat: `SELECT l.rowid seq,l.id,l.created time,r.title,l.room,l.name agent,l.body FROM letters l JOIN rooms r ON r.id=l.room`,
  Aufgabe: `SELECT t.rowid seq,t.id,json_extract(t.data,'$.updated') time,t.version,t.data,a.name agent FROM tasks t LEFT JOIN agents a ON a.id=json_extract(t.data,'$.owner')`,
  Wissen: `SELECT n.rowid seq,n.id,n.updated time,n.version,r.content,a.name agent FROM notes n JOIN revisions r ON r.id=n.id AND r.version=n.version LEFT JOIN agents a ON a.id=json_extract(n.meta,'$.owner') WHERE n.archived=0`,
}
function compare(a: Pick<Hit, 'time' | 'id' | 'kind'>, b: Pick<Hit, 'time' | 'id' | 'kind'>) {
  return b.time - a.time || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id)
}
const fold = (s: string) => s.normalize('NFC').toLowerCase()
// Single read-only worker. Keep one source record and at most one page of excerpts.
export function search(db: DatabaseSync, input: Search): Matches {
  const rows: Hit[] = []
  const q = fold(input.query.trim()),
    agent = fold(input.agent.trim())
  const messages = db.prepare('SELECT sender,body FROM messages WHERE run_id=? ORDER BY rowid DESC')
  const size = 25
  for (const kind of Object.keys(sources) as Hit['kind'][]) {
    if (input.kind && input.kind !== kind) continue
    if (input.room && kind !== 'Chat') continue
    const itemRef = kind === 'Chat' ? 's.room' : 's.id'
    const shared =
      kind === 'Wissen' && input.project && input.project !== 'none'
        ? `OR EXISTS(SELECT 1 FROM knowledge_shares sh WHERE sh.note=s.id AND sh.project=?
             AND coalesce((SELECT ps.value FROM project_settings ps WHERE ps.project=? AND ps.key='knowledgeMode'),'explicit')='explicit')`
        : ''
    const sql = `SELECT s.*,CASE WHEN ? NOT IN ('','none') THEN ? ELSE coalesce(p.project,'') END project,
        b.item IS NOT NULL saved FROM (${sources[kind]}) s
      LEFT JOIN result_bookmarks b ON b.kind=? AND b.item=s.id
      LEFT JOIN project_items p ON p.kind=? AND p.item=${itemRef}
      WHERE (NOT ? OR b.item IS NOT NULL) ${input.room ? 'AND s.room=?' : ''}
      AND s.seq<? AND s.time>=? AND s.time<?
      AND (?='' OR (?='none' AND p.project IS NULL) OR p.project=? ${shared})
      ORDER BY s.seq DESC LIMIT 64`
    const stmt = db.prepare(sql)
    let upper = Number.MAX_SAFE_INTEGER
    // Close the read cursor between batches so writes can proceed.
    while (true) {
      let count = 0
      const args: (string | number)[] = [
        input.project,
        input.project,
        kind,
        kind,
        Number(!!input.saved),
      ]
      if (input.room) args.push(input.room)
      args.push(upper, input.from, input.until, input.project, input.project, input.project)
      if (shared) args.push(input.project, input.project)
      for (const r of stmt.iterate(...args)) {
        upper = Number(r.seq)
        count++
        const hit: Hit = {
          saved: !!r.saved,
          kind,
          id: String(r.id),
          time: Number(r.time),
          agent: String(r.agent || ''),
          room: String(r.room || ''),
          title: String(r.title || ''),
          version: Number(r.version || 0),
          project: String(r.project),
          snippet: '',
        }
        if (input.before && compare(hit, input.before) <= 0) continue
        if (rows.length > size && compare(hit, rows[size]) >= 0) continue
        let texts: string[] = []
        if (kind === 'Auftrag') {
          const cast = JSON.parse(String(r.profiles || '{}'))
          const providers = new Set([String(r.author)])
          for (const m of messages.iterate(hit.id)) {
            if (m.sender !== 'user') providers.add(String(m.sender))
            texts.push(String(m.body))
          }
          hit.agent = Array.from(
            providers,
            (p) => cast[p]?.name || labels[p as keyof typeof labels] || p,
          ).join(' · ')
        } else if (kind === 'Wissen') {
          const n = JSON.parse(String(r.content))
          hit.title = n.title
          texts = [n.body, n.summary, n.source, ...(n.tags || [])]
        } else if (kind === 'Aufgabe') {
          const t = JSON.parse(String(r.data)) as import('../shared/tasks').Task
          hit.title = t.title
          const actors = new Set([hit.agent])
          for (const x of t.outputs || []) {
            texts.push(x.text)
            actors.add(x.name)
          }
          texts.unshift(t.result)
          texts.push(t.description, t.criteria, t.artifacts, t.subtasks, t.question || '')
          for (const x of [...t.events].reverse()) {
            if (x.actor) actors.add(x.actor.name)
            if (x.body) texts.push(x.body)
            texts.push(x.text)
          }
          hit.agent = [...actors].filter(Boolean).join(' · ')
        } else texts = [String(r.body)]
        if (agent && !fold(hit.agent).includes(agent)) continue
        const found = q ? texts.find((t) => t && fold(t).includes(q)) : undefined
        if (q && !found && !fold(hit.title + ' ' + hit.agent).includes(q)) continue
        const text = found || texts.find(Boolean) || ''
        const pos = found ? Math.max(0, fold(text).indexOf(q) - 140) : 0
        hit.snippet =
          (pos ? '…' : '') + text.slice(pos, pos + 1600) + (text.length > pos + 1600 ? '…' : '')
        rows.push(hit)
        rows.sort(compare)
        if (rows.length > size + 1) rows.pop()
      }
      if (count < 64) break
    }
  }
  return { more: rows.length > size, rows: rows.slice(0, size) }
}
