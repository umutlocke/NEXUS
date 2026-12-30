import type { DatabaseSync } from 'node:sqlite'
import type { Dashboard, Card, Activity } from '../shared/dashboard'
import type { Meter } from '../shared/tasks'
import type { Scope } from '../shared/project-scope'
import type { ProjectScope } from './project-scope'

// One current reading per card. Events contain cumulative copies of the same counters.
export function dashboard(db: DatabaseSync, project?: Scope, scope?: ProjectScope): Dashboard {
  const filter = scope ? scope.match('Aufgabe', 't.id', project) : { sql: '1=1', args: [] }
  const rows = db
    .prepare(
      `
    SELECT t.id, json_extract(t.data,'$.title') title, json_extract(t.data,'$.state') state,
      json_extract(t.data,'$.priority') priority, json_extract(t.data,'$.progress') progress,
      json_extract(t.data,'$.updated') updated, json_extract(t.data,'$.meter') meter,
      json_extract(t.data,'$.checkpoint.inFlight') running,
      CASE WHEN json_extract(t.data,'$.state')='Wartet auf Benutzer' THEN
        CASE WHEN length(json_extract(t.data,'$.question'))>0 THEN 'Rückfrage'
          WHEN json_extract(t.data,'$.readyForApproval') THEN 'Freigabe'
          WHEN json_extract(t.data,'$.checkpoint.active')=0 THEN 'Pausiert'
        END
      END action
    FROM tasks t WHERE ${filter.sql} ORDER BY json_extract(t.data,'$.updated') DESC, t.rowid DESC`,
    )
    .all(...filter.args)
  const usage = { plans: 0, calls: 0, ms: 0, tokens: 0, usd: 0, missingTokens: 0, missingUsd: 0 }
  const cards = rows.map(({ meter, running, action, ...card }) => {
    if (meter) {
      const reading: Meter = JSON.parse(String(meter))
      usage.plans++
      usage.calls += reading.calls
      usage.ms += reading.ms
      if (running != null || reading.tokens == null) usage.missingTokens++
      else usage.tokens += reading.tokens
      if (running != null || reading.usd == null) usage.missingUsd++
      else usage.usd += reading.usd
    }
    return (action ? { ...card, action } : card) as Card
  })
  return { cards, usage, activity: activity(db, Date.now(), project, scope) }
}

// Count letters before joining recipients so a group post is still one message.
function activity(db: DatabaseSync, now: number, project?: Scope, scope?: ProjectScope): Activity {
  const start = now - 24 * 60 * 60 * 1000
  const filter = scope ? scope.match('Chat', 'r.id', project) : { sql: '1=1', args: [] }
  const rooms = db
    .prepare(
      `
    SELECT r.id,r.title,MAX(l.created) latest,COUNT(*) count,
      SUM((SELECT COUNT(*) FROM deliveries d WHERE d.message=l.id AND d.state IN ('failed','paused'))) issues
    FROM letters l JOIN rooms r ON r.id=l.room
    WHERE l.created>? AND l.created<=? AND ${filter.sql}
    GROUP BY l.room ORDER BY latest DESC, r.id`,
    )
    .all(start, now, ...filter.args) as Activity['rooms']

  // Same relations as the full chat graph, restricted to completed deliveries and final answers.
  const links = db
    .prepare(
      `
    WITH pairs AS (
      SELECT l.sender src, d.target dst FROM letters l
      JOIN deliveries d ON d.message=l.id JOIN rooms r ON r.id=l.room
      WHERE d.state='done' AND l.created>? AND l.created<=? AND ${filter.sql}
      UNION ALL
      SELECT l.sender,'user' FROM letters l JOIN rooms r ON r.id=l.room
      WHERE l.kind='answer' AND l.created>? AND l.created<=? AND ${filter.sql}
    )
    SELECT min(src,dst) a,max(src,dst) b,count(*) weight
    FROM pairs WHERE src<>dst GROUP BY a,b ORDER BY weight DESC,a,b LIMIT 3`,
    )
    .all(start, now, ...filter.args, start, now, ...filter.args) as Activity['links']
  return {
    rooms: rooms.slice(0, 4),
    links,
    messages: rooms.reduce((sum, r) => sum + r.count, 0),
    issues: rooms.reduce((sum, r) => sum + r.issues, 0),
  }
}
