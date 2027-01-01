import type { DatabaseSync } from 'node:sqlite'
import type { Invoke } from './harness'
import type { Source, Reading, Totals } from '../shared/usage'
import type { Usage } from '../shared/tasks'

import { usageRule, usageQuery, type Overview, type Rule, type UsageQuery } from '../shared/usage'
import { reportsUsd } from '../shared/capabilities'
import { local } from '../shared/models'
import type { Provider } from '../shared/api'
import { LocalLengthError, LocalMemoryError } from './local'
import { LocalTimeoutError } from './local-timeouts'
export class UsagePause extends Error {}
const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer)
      reject(Error('Abgebrochen.'))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, ms)
    signal.addEventListener('abort', stop, { once: true })
  })
function reason(rule: Rule, t: Totals) {
  if (rule.calls && t.calls >= rule.calls) return 'Aufruflimit erreicht'
  if (rule.tokens && t.missingTokens) return 'Tokenverbrauch unbekannt'
  if (rule.usd && t.missingUsd) return 'Kosten unbekannt'
  if (rule.tokens && t.tokens >= rule.tokens) return 'Tokenlimit erreicht'
  if (rule.usd && t.usd >= rule.usd) return 'Kostenlimit erreicht'
  return ''
}

type Context = {
  singleAttempt?: boolean
  source: Source
  item: string
  project?: string
  /** Own limit of the item. Checked before every attempt, including repeats. */
  limit?: () => string
  onStart?: () => void
  onEnd?: (usage: Usage) => void
}
import { groups, saveRating } from './ratings'
export class UsageLog {
  rate(input: import('../shared/ratings').Rating) {
    saveRating(this.db, input)
  }
  constructor(private db: DatabaseSync) {
    db.exec(`CREATE TABLE IF NOT EXISTS model_calls(
 id INTEGER PRIMARY KEY, source TEXT NOT NULL,item TEXT NOT NULL,project TEXT NOT NULL,
 provider TEXT NOT NULL,model TEXT NOT NULL,started INTEGER NOT NULL,ms INTEGER,
 state TEXT NOT NULL,tokens INTEGER,usd REAL);
 CREATE TABLE IF NOT EXISTS call_ratings(call_id INTEGER PRIMARY KEY REFERENCES model_calls(id) ON DELETE CASCADE,test INTEGER NOT NULL,correction INTEGER NOT NULL,verdict INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS usage_rules(scope TEXT PRIMARY KEY,hours INTEGER NOT NULL,calls INTEGER NOT NULL,tokens INTEGER NOT NULL,usd REAL NOT NULL);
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
  save(input: Rule) {
    const r = usageRule.parse(input)
    if (
      !['all', 'none', 'each'].includes(r.scope) &&
      !this.db.prepare('SELECT 1 FROM projects WHERE id=?').get(r.scope)
    )
      throw Error('Projekt fehlt.')
    if (!r.calls && !r.tokens && !r.usd)
      this.db.prepare('DELETE FROM usage_rules WHERE scope=?').run(r.scope)
    else
      this.db
        .prepare('INSERT OR REPLACE INTO usage_rules VALUES(?,?,?,?,?)')
        .run(r.scope, r.hours, r.calls, r.tokens, r.usd)
  }
  private rule(scope: string) {
    const row = this.db.prepare('SELECT * FROM usage_rules WHERE scope=?').get(scope)
    return row ? usageRule.parse(row) : undefined
  }
  overview(input: UsageQuery): Overview {
    const q = usageQuery.parse(input)
    const rule = this.rule(q.scope) ?? { scope: q.scope, hours: 0, calls: 0, tokens: 0, usd: 0 }
    const totals = this.totals(q)
    const { where, args } = this.filter(q)
    return {
      groups: q.scope === 'each' ? [] : groups(this.db, where, args),
      totals,
      recent: this.recent(q),
      rule,
      blocked:
        q.scope === 'each' ? '' : reason(rule, rule.hours === q.hours ? totals : this.totals(rule)),
    }
  }
  private filter({ scope, hours }: UsageQuery, item?: string) {
    const since = hours ? Date.now() - hours * 3600000 : -1
    if (item !== undefined) return { where: 'item=?', args: [item] }
    return scope === 'all' || scope === 'each'
      ? { where: 'started>?', args: [since] }
      : { where: 'project=? AND started>?', args: [scope === 'none' ? '' : scope, since] }
  }
  recent(q: UsageQuery = { scope: 'all', hours: 0 }) {
    const { where, args } = this.filter(q)
    return this.db
      .prepare(
        `SELECT id,source,provider,model,started,ms,state,tokens,usd,coalesce(test,0) test,coalesce(correction,0) correction,coalesce(verdict,0) verdict FROM model_calls LEFT JOIN call_ratings ON model_calls.id=call_ratings.call_id WHERE ${where} ORDER BY id DESC LIMIT 50`,
      )
      .all(...args) as Reading[]
  }
  totals(q: UsageQuery = { scope: 'all', hours: 0 }, item?: string) {
    const { where, args } = this.filter(q, item)
    return this.db
      .prepare(
        `SELECT count(*) calls, total(tokens) tokens,total(usd) usd,
 count(*)-count(tokens) missingTokens,count(*)-count(usd) missingUsd FROM model_calls WHERE ${where}`,
      )
      .get(...args) as Totals
  }
  /** True if a token or cost limit covers both projects. Its use is only known after a call. */
  shares(a: string, b: string) {
    const measured = (scope: string) => {
      const rule = this.rule(scope)
      return !!rule && (rule.tokens > 0 || rule.usd > 0)
    }
    return measured('all') || (a === b && measured(a || 'none'))
  }
  /** Counts a call for its job. Returns the reason if the job may not continue. */
  permit: (item: string) => string = () => ''
  retries = () => 0
  /** All limits are checked here, right before each attempt and without a pause in between. */
  private check(context: Context, p: Provider) {
    for (const scope of ['all', context.project || 'none', 'each']) {
      const rule = this.rule(scope)
      if (!rule) continue
      const block =
        reason(rule, this.totals(rule, scope === 'each' ? context.item : undefined)) ||
        (rule.usd && !reportsUsd(p) ? 'Anbieter ohne USD-Meldung' : '')
      if (block)
        throw new UsagePause(
          (scope === 'all'
            ? 'Gesamt'
            : scope === 'each'
              ? 'Auftrag'
              : scope === 'none'
                ? 'Ohne Projekt'
                : 'Projekt') +
            ' · ' +
            block +
            ' · Grenzen im Leitstand prüfen.',
        )
    }
    const block = context.limit?.() || this.permit(context.item)
    if (block) throw new UsagePause(block)
  }
  /** True if the last call may have used quota without a confirmed result. */
  uncertain(item: string) {
    const last = this.db
      .prepare('SELECT provider,state FROM model_calls WHERE item=? ORDER BY id DESC LIMIT 1')
      .get(item)
    return !!last && last.state !== 'beendet' && !local(last.provider as Provider)
  }
  warning(item: string) {
    return this.uncertain(item)
      ? ['Der letzte Aufruf endete ohne Bestätigung und kann bereits Kontingent verbraucht haben.']
      : []
  }
  track(context: Context, invoke: Invoke): Invoke {
    return async (p, prompt, signal, publish, model, report, level) => {
      for (let attempt = 0; ; attempt++) {
        signal.throwIfAborted()
        this.check(context, p)
        try {
          return await this.once(context, invoke, p, prompt, signal, publish, model, report, level)
        } catch (error) {
          // An online call without a confirmed end may already have used quota. Only the user repeats it.
          // A local model that was too slow, ran out of context or memory would only get the same
          // load again. Unclear errors of the service are still repeated.
          const final = [LocalTimeoutError, LocalLengthError, LocalMemoryError].some(
            (kind) => error instanceof kind,
          )
          if (
            context.singleAttempt ||
            !local(p) ||
            final ||
            signal.aborted ||
            attempt >= this.retries()
          )
            throw error
          await delay(1000 * 2 ** attempt, signal)
        }
      }
    }
  }
  private async once(context: Context, invoke: Invoke, ...args: Parameters<Invoke>) {
    const [p, prompt, signal, publish, model, report, level] = args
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
        .prepare("UPDATE model_calls SET ms=?,state=?,tokens=?,usd=? WHERE id=? AND state='läuft'")
        .run(
          Math.ceil(performance.now() - start),
          signal.aborted ? 'abgebrochen' : state,
          reading.tokens ?? null,
          reading.usd ?? null,
          lastInsertRowid,
        )
      context.onEnd?.(reading)
    }
  }
}
