import type { DatabaseSync } from 'node:sqlite'
import { rating, type Rating, type Group } from '../shared/ratings'
export function saveRating(db: DatabaseSync, input: Rating) {
  const r = rating.parse(input)
  const row = db.prepare('SELECT state FROM model_calls WHERE id=?').get(r.id)
  if (row?.state !== 'beendet') throw Error('Nur beendete Aufrufe bewerten.')
  db.prepare('INSERT OR REPLACE INTO call_ratings VALUES(?,?,?,?)').run(
    r.id,
    r.test,
    r.correction,
    r.verdict,
  )
}
export function groups(db: DatabaseSync, where: string, args: (string | number)[]) {
  return db
    .prepare(
      `SELECT provider,model,source,count(*) attempts,
 sum(state='beendet') completed,sum(state='Fehler') failed,sum(state IN ('abgebrochen','unterbrochen')) stopped,
 sum(state='beendet' AND coalesce(verdict,0)=0) unreviewed,
 sum(coalesce(verdict,0)=1) positive,sum(coalesce(verdict,0)=-1) negative,
 sum(coalesce(test,0)=1) passed,sum(coalesce(test,0)=-1) rejected,
 sum(coalesce(correction,0)=1) corrected,sum(coalesce(correction,0)=-1) unchanged,
 avg(CASE WHEN state='beendet' THEN ms END) duration
 FROM model_calls LEFT JOIN call_ratings ON model_calls.id=call_ratings.call_id
 WHERE ${where} GROUP BY provider,model,source ORDER BY provider,model,source`,
    )
    .all(...args) as Group[]
}
