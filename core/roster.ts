import { paidApi } from '../shared/models'
import { local } from '../shared/models'
import { reviewer, reviewOptions } from '../shared/api'
import { Rights } from './rights'
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { validateNames } from '../shared/profiles'
import {
  type Provider,
  profileImport,
  initialPolicy,
  policy,
  askText,
  rules,
  parseProfileModel,
  type Team,
  type TeamAction,
  type Request,
  type Cast,
  type Policy,
} from '../shared/api'

export class Roster {
  private rights: Rights
  constructor(private db: DatabaseSync) {
    db.exec(`
   CREATE TABLE IF NOT EXISTS positions(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
   CREATE TABLE IF NOT EXISTS position_briefs(position TEXT PRIMARY KEY REFERENCES positions(id) ON DELETE CASCADE,brief TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS agents(
     id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,provider TEXT NOT NULL,
     position TEXT REFERENCES positions(id),instructions TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS run_agents(run TEXT PRIMARY KEY REFERENCES runs(id),profiles TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS units(id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,parent TEXT REFERENCES units(id));
  `)
    const add = (table: string, name: string, definition: string) => {
      if (
        !db
          .prepare('PRAGMA table_info(' + table + ')')
          .all()
          .some((col) => col.name === name)
      )
        db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + name + ' ' + definition)
    }
    // A savepoint also works inside the profile upgrade.
    db.exec('SAVEPOINT roster_columns')
    try {
      add('positions', 'unit', 'TEXT REFERENCES units(id)')
      add('positions', 'policy', 'TEXT')
      add('agents', 'state', "TEXT NOT NULL DEFAULT 'active'")
      add('agents', 'model', "TEXT NOT NULL DEFAULT ''")
      db.exec('RELEASE roster_columns')
    } catch (error) {
      db.exec('ROLLBACK TO roster_columns; RELEASE roster_columns')
      throw error
    }
    this.rights = new Rights(db)
  }
  list(): Team {
    return {
      units: this.db.prepare('SELECT * FROM units ORDER BY name COLLATE NOCASE').all(),
      positions: this.db
        .prepare(
          'SELECT p.*,b.brief FROM positions p LEFT JOIN position_briefs b ON b.position=p.id ORDER BY p.name COLLATE NOCASE',
        )
        .all()
        .map(({ brief, ...row }) => ({
          ...row,
          ...(brief ? { brief } : {}),
          policy:
            row.policy === null
              ? { ...initialPolicy }
              : policy.parse(JSON.parse(String(row.policy))),
        })),
      agents: this.db.prepare('SELECT * FROM agents ORDER BY name COLLATE NOCASE').all(),
    } as Team
  }
  save(action: Extract<TeamAction, { type: 'import-profiles' }>): string[]
  save(action: Exclude<TeamAction, { type: 'import-profiles' }>): string
  save(action: TeamAction): string | string[]
  save(action: TeamAction): string | string[] {
    if (action.type === 'import-profiles') {
      const { profiles } = profileImport.parse(action)
      this.db.exec('BEGIN IMMEDIATE')
      try {
        const errors = validateNames(
          profiles.map((p) => p.name),
          this.list().agents.map((p) => p.name),
        )
        const error = errors.find(Boolean)
        if (error) throw Error(error)
        const insert = this.db.prepare(
          "INSERT INTO agents(id,name,provider,position,instructions,state,model) VALUES(?,?,?,NULL,?,'inactive',?)",
        )
        const ids = profiles.map((p) => {
          const id = randomUUID()
          insert.run(id, p.name, p.provider, p.instructions, p.model)
          return id
        })
        this.db.exec('COMMIT')
        return ids
      } catch (e) {
        this.db.exec('ROLLBACK')
        throw e
      }
    }
    if (action.type === 'state') {
      const current = this.list().agents.find((a) => a.id === action.id)
      if (!current) throw Error('Profil nicht gefunden.')
      if (current.state === 'archived' && action.state !== 'inactive')
        throw Error('Zuerst aus dem Archiv wiederherstellen.')
      this.db.prepare('UPDATE agents SET state=? WHERE id=?').run(action.state, action.id)
      return action.id
    }
    const table =
      action.type === 'position' ? 'positions' : action.type === 'unit' ? 'units' : 'agents'
    const id = action.id ?? randomUUID()
    if (action.id && !this.db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id))
      throw Error('Eintrag nicht gefunden.')
    if (
      this.db
        .prepare('SELECT id FROM ' + table + ' WHERE name=? AND id<>?')
        .get(action.name, action.type === 'duplicate' ? '' : id)
    )
      throw Error('Name bereits vergeben.')
    if (action.type === 'duplicate') {
      const copy = randomUUID()
      this.db
        .prepare(
          `INSERT INTO agents(id,name,provider,position,instructions,state,model)
        SELECT ?,?,provider,position,instructions,'inactive',model FROM agents WHERE id=?`,
        )
        .run(copy, action.name, id)
      return copy
    }
    if (action.type === 'unit') {
      const parents = new Map(this.list().units.map((u) => [u.id, u.parent]))
      const seen = new Set([id])
      for (let cursor = action.parent; cursor; cursor = parents.get(cursor) ?? null) {
        if (seen.has(cursor)) throw Error('Die Zuordnung würde einen Kreis erzeugen.')
        seen.add(cursor)
      }
      this.db
        .prepare(
          'INSERT INTO units(id,name,parent) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,parent=excluded.parent',
        )
        .run(id, action.name, action.parent)
    } else if (action.type === 'position') {
      this.db.exec('SAVEPOINT save_position')
      try {
        this.db
          .prepare(
            'INSERT INTO positions(id,name,unit,policy) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, unit=excluded.unit,policy=excluded.policy',
          )
          .run(id, action.name, action.unit ?? null, JSON.stringify(action.policy ?? initialPolicy))
        if (action.brief !== undefined) {
          if (action.brief)
            this.db
              .prepare(
                'INSERT INTO position_briefs(position,brief) VALUES(?,?) ON CONFLICT(position) DO UPDATE SET brief=excluded.brief',
              )
              .run(id, action.brief)
          else this.db.prepare('DELETE FROM position_briefs WHERE position=?').run(id)
        }
        this.db.exec('RELEASE save_position')
      } catch (e) {
        this.db.exec('ROLLBACK TO save_position; RELEASE save_position')
        throw e
      }
    } else {
      if (this.db.prepare("SELECT id FROM agents WHERE id=? AND state='archived'").get(id))
        throw Error('Archiviertes Profil zuerst wiederherstellen.')
      this.db
        .prepare(
          `INSERT INTO agents(id,name,provider,position,instructions,model) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
       name=excluded.name,provider=excluded.provider,position=excluded.position,instructions=excluded.instructions,model=excluded.model`,
        )
        .run(
          id,
          action.name,
          action.provider,
          action.position,
          action.instructions,
          parseProfileModel(action.provider, action.model ?? ''),
        )
    }
    return id
  }
  capture(id: string, input: Request, approve?: (details: string[]) => boolean): Cast {
    let cast: Cast = {}
    if (input.context) {
      if (input.agents) throw Error('Profilwechsel in einer Folgefrage ist ausgeschlossen.')
      const row = this.db
        .prepare('SELECT profiles FROM run_agents WHERE run=?')
        .get(input.context.source)
      if (row) cast = JSON.parse(String(row.profiles))
    } else if (input.agents) {
      const team = this.list()
      for (const provider of [
        'codex',
        'claude',
        'ollama',
        'studio',
        'openai',
        'anthropic',
        'compatible',
      ] as const) {
        const agentId = input.agents[provider]
        if (!agentId) continue
        const agent = team.agents.find((a) => a.id === agentId)
        const position = team.positions.find((p) => p.id === agent?.position)
        if (
          !agent ||
          !position ||
          agent.provider !== provider ||
          (provider !== input.author &&
            (input.mode === 'direct' || !reviewOptions(input.author).includes(provider)))
        )
          throw Error('Profil und Anbieter passen nicht zum Auftrag.')
        cast[provider] = { ...agent, role: position.name }
      }
    }
    this.authorize(input, cast, approve)
    if (Object.keys(cast).length)
      this.db.prepare('INSERT INTO run_agents VALUES(?,?)').run(id, JSON.stringify(cast))
    return cast
  }
  /** Checks profiles and rights as they are now. Also used right before a waiting run starts. */
  authorize(input: Request, cast: Cast, approve?: (details: string[]) => boolean) {
    const team = this.list()
    const second = reviewer(input.author, cast)
    const recipients = input.mode === 'review' ? [input.author, second] : [input.author]
    if (
      Object.keys(cast).some((p) => !recipients.includes(p as Provider)) ||
      (input.mode === 'review' && !reviewOptions(input.author).includes(second))
    )
      throw Error('Unzulässige Review-Besetzung.')
    if (recipients.some((p) => local(p) && !cast[p]?.model))
      throw Error('Lokales Profil mit Modellkennung erforderlich.')
    const mixed = input.mode === 'review' && local(input.author) !== local(second)
    if (mixed && recipients.some((p) => !cast[p]))
      throw Error('Gemischte Reviews erfordern zwei Profile.')
    if (paidApi(input.author) && !cast[input.author]?.model)
      throw Error('API erfordert ein Profil mit Modell.')
    const asks: string[] = []
    if (mixed)
      asks.push(
        'Gemischtes Review · Auftrag und Kontext an beide. Entwurf an die Prüfung. Online-Konto prüfen: ' +
          recipients
            .map((p) => p + ' · ' + cast[p]!.name + ' · ' + (cast[p]!.model || 'Standard'))
            .join(' → '),
      )
    const required = (provider: Provider) => {
      const checks: (keyof Policy)[] = local(provider) ? [] : ['online']
      if (paidApi(provider)) checks.push('paidModels')
      if (input.mode === 'review') checks.push('review')
      if (input.context || input.vault || input.knowledge?.length) checks.push('context')
      return checks
    }
    // Ohne Profil gibt es keine Position mit Rechten. Jede Aktion braucht dann eine Rückfrage.
    for (const p of recipients)
      if (!cast[p]) {
        if (input.knowledge?.length) throw Error('Für alle Empfänger ein Profil auswählen.')
        for (const check of required(p))
          asks.push('Ohne Profil · ' + p + ' · CLI-Standard — ' + askText(check, input.vault))
      }
    for (const agent of Object.values(cast)) {
      const current = team.agents.find((a) => a.id === agent.id)
      const role = team.positions.find((r) => r.id === agent.position)
      if (!current || current.state !== 'active')
        throw Error(agent.name + ' ist deaktiviert oder archiviert.')
      if (
        !role ||
        current.position !== agent.position ||
        current.provider !== agent.provider ||
        (current.model ?? '') !== (agent.model ?? '')
      )
        throw Error('Besetzung geändert. Bitte einen neuen Auftrag starten.')
      for (const check of required(agent.provider)) {
        const value = this.rights.level(role, null, check)
        if (value === 'deny')
          throw Error(role.name + ' verbietet die Aktion „' + rules[check] + '“.')
        if (value === 'ask')
          asks.push(
            agent.name +
              ' · ' +
              agent.provider +
              ' · ' +
              (agent.model || 'CLI-Standard') +
              ' — ' +
              askText(check, input.vault),
          )
      }
    }
    if (input.context || input.knowledge?.length) {
      for (const p of recipients) {
        if (local(p)) continue
        const agent = cast[p]
        const scope = input.context
          ? 'Auswahl: ' + input.context.senders.join(', ')
          : 'Ausgewähltes Wissen'
        asks.push(
          scope +
            ' → ' +
            p +
            ' · ' +
            (agent?.name ?? 'Ohne Profil') +
            ' · ' +
            (agent?.model || 'Standard') +
            ' — Aktuelles Konto prüfen. Identität nicht bestätigt.',
        )
      }
    }
    if (asks.length && !approve?.(asks)) throw Error('Auftrag nicht freigegeben.')
  }
}
