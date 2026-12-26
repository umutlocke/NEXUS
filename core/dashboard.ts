import type { DatabaseSync } from 'node:sqlite'
import type { Dashboard, Card } from '../shared/dashboard'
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
  return { cards, usage }
}
