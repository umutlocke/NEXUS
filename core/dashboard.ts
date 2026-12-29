import type { DatabaseSync } from 'node:sqlite'
import type { Dashboard, Card, Activity } from '../shared/dashboard'
import type { Meter } from '../shared/tasks'

// One current reading per card. Events contain cumulative copies of the same counters.
export function dashboard(db: DatabaseSync): Dashboard {
  const rows = db
    .prepare(
      `
    SELECT id, json_extract(data,'$.title') title, json_extract(data,'$.state') state,
      json_extract(data,'$.priority') priority, json_extract(data,'$.progress') progress,
      json_extract(data,'$.updated') updated, json_extract(data,'$.meter') meter,
      json_extract(data,'$.checkpoint.inFlight') running,
      CASE WHEN json_extract(data,'$.state')='Wartet auf Benutzer' THEN
        CASE WHEN length(json_extract(data,'$.question'))>0 THEN 'Rückfrage'
          WHEN json_extract(data,'$.readyForApproval') THEN 'Freigabe'
          WHEN json_extract(data,'$.checkpoint.active')=0 THEN 'Pausiert'
        END
      END action
    FROM tasks ORDER BY updated DESC, rowid DESC`,
    )
    .all()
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
  return { cards, usage, activity: activity(db, Date.now()) }
}

// Count letters before joining recipients so a group post is still one message.
function activity(db: DatabaseSync, now: number): Activity {
  const start = now - 24 * 60 * 60 * 1000
  // The joins start with the deliveries. SQLite would otherwise look up every letter one by one.
  const issues = new Map(
    db
      .prepare(
        `
    SELECT l.room,COUNT(*) n FROM deliveries d CROSS JOIN letters l ON l.id=d.message
    WHERE d.state IN ('failed','paused') AND l.created>? AND l.created<=?
    GROUP BY l.room`,
      )
      .all(start, now)
      .map((row) => [row.room, Number(row.n)]),
  )
  const rooms = db
    .prepare(
      `
    SELECT r.id,r.title,l.latest,l.count FROM (
      SELECT room,MAX(created) latest,COUNT(*) count FROM letters NOT INDEXED
      WHERE created>? AND created<=? GROUP BY room
    ) l JOIN rooms r ON r.id=l.room ORDER BY latest DESC, r.id`,
    )
    .all(start, now)
    .map((row) => ({ ...row, issues: issues.get(row.id) ?? 0 })) as Activity['rooms']

  // Same relations as the full chat graph, restricted to completed deliveries and final answers.
  const links = db
    .prepare(
      `
    WITH pairs AS (
      SELECT l.sender src, d.target dst, count(*) n FROM deliveries d
      CROSS JOIN letters l ON l.id=d.message
      WHERE d.state='done' AND l.created>:start AND l.created<=:end GROUP BY src,dst
      UNION ALL
      SELECT sender,'user',count(*) FROM letters
      WHERE kind='answer' AND created>:start AND created<=:end GROUP BY sender
    )
    SELECT min(src,dst) a,max(src,dst) b,sum(n) weight
    FROM pairs WHERE src<>dst GROUP BY a,b ORDER BY weight DESC,a,b LIMIT 3`,
    )
    .all({ ':start': start, ':end': now }) as Activity['links']
  return {
    rooms: rooms.slice(0, 4),
    links,
    messages: rooms.reduce((sum, r) => sum + r.count, 0),
    issues: rooms.reduce((sum, r) => sum + r.issues, 0),
  }
}
