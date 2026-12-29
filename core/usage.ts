import type { DatabaseSync } from 'node:sqlite'
import type { Invoke } from './harness'
import type { Source, Reading, Totals } from '../shared/usage'
import type { Usage } from '../shared/tasks'

type Context = { source: Source; item: string; project?: string; onStart?: () => void }
export class UsageLog {
  constructor(private db: DatabaseSync) {
    db.exec(`CREATE TABLE IF NOT EXISTS model_calls(
 id INTEGER PRIMARY KEY, source TEXT NOT NULL,item TEXT NOT NULL,project TEXT NOT NULL,
 provider TEXT NOT NULL,model TEXT NOT NULL,started INTEGER NOT NULL,ms INTEGER,
 state TEXT NOT NULL,tokens INTEGER,usd REAL);
 CREATE INDEX IF NOT EXISTS calls_project ON model_calls(project,started);
 CREATE INDEX IF NOT EXISTS calls_time ON model_calls(started);
 CREATE INDEX IF NOT EXISTS calls_item ON model_calls(item);
 UPDATE model_calls SET state='unterbrochen' WHERE state='läuft';`)
  }
  project(kind: 'Aufgabe' | 'Auftrag' | 'Chat', item?: string) {
    if (!item) return ''
    return String(
      this.db.prepare('SELECT project FROM result_projects WHERE kind=? AND item=?').get(kind, item)
        ?.project ?? '',
    )
  }
  recent() {
    return this.db
      .prepare(
        'SELECT id,source,provider,model,started,ms,state,tokens,usd FROM model_calls ORDER BY id DESC LIMIT 50',
      )
      .all() as Reading[]
  }
  totals() {
    return this.db
      .prepare(
        `SELECT count(*) calls, total(tokens) tokens,total(usd) usd,
 count(*)-count(tokens) missingTokens,count(*)-count(usd) missingUsd FROM model_calls`,
      )
      .get() as Totals
  }
  track(context: Context, invoke: Invoke): Invoke {
    return async (p, prompt, signal, publish, model, report, level) => {
      signal.throwIfAborted()
      const start = performance.now()
      const { lastInsertRowid } = this.db
        .prepare(
          "INSERT INTO model_calls(source,item,project,provider,model,started,state) VALUES(?,?,?,?,?,?,'läuft')",
        )
        .run(context.source, context.item, context.project ?? '', p, model ?? '', Date.now())
      let reading: Usage = {}
      let state: Reading['state'] = 'Fehler'
      try {
        context.onStart?.()
        const result = await invoke(
          p,
          prompt,
          signal,
          publish,
          model,
          (u) => {
            reading = {
              tokens:
                u.tokens !== undefined && Number.isSafeInteger(u.tokens) && u.tokens >= 0
                  ? u.tokens
                  : undefined,
              usd:
                p === 'claude' && u.usd !== undefined && Number.isFinite(u.usd) && u.usd >= 0
                  ? u.usd
                  : undefined,
            }
            report?.(reading)
          },
          level,
        )
        state = 'beendet'
        return result
      } finally {
        this.db
          .prepare(
            "UPDATE model_calls SET ms=?,state=?,tokens=?,usd=? WHERE id=? AND state='läuft'",
          )
          .run(
            Math.ceil(performance.now() - start),
            signal.aborted ? 'abgebrochen' : state,
            reading.tokens ?? null,
            reading.usd ?? null,
            lastInsertRowid,
          )
      }
    }
  }
}
