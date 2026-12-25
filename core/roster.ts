import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { Team, TeamAction, Request, Cast } from '../shared/api'

export class Roster {
  constructor(private db: DatabaseSync) {
    db.exec(`
   CREATE TABLE IF NOT EXISTS positions(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
   CREATE TABLE IF NOT EXISTS agents(
     id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,provider TEXT NOT NULL,
     position TEXT REFERENCES positions(id),instructions TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS run_agents(run TEXT PRIMARY KEY REFERENCES runs(id),profiles TEXT NOT NULL);
  `)
  }
  list(): Team {
    return {
      positions: this.db.prepare('SELECT * FROM positions ORDER BY name COLLATE NOCASE').all(),
      agents: this.db.prepare('SELECT * FROM agents ORDER BY name COLLATE NOCASE').all(),
    } as Team
  }
  save(action: TeamAction) {
    const table = action.type === 'position' ? 'positions' : 'agents'
    const id = action.id ?? randomUUID()
    if (action.id && !this.db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id))
      throw Error('Eintrag nicht gefunden.')
    if (this.db.prepare('SELECT id FROM ' + table + ' WHERE name=? AND id<>?').get(action.name, id))
      throw Error('Name bereits vergeben.')
    if (action.type === 'position') {
      this.db
        .prepare(
          'INSERT INTO positions VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name',
        )
        .run(id, action.name)
    } else {
      this.db
        .prepare(
          `INSERT INTO agents VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
       name=excluded.name,provider=excluded.provider,position=excluded.position,instructions=excluded.instructions`,
        )
        .run(id, action.name, action.provider, action.position, action.instructions)
    }
    return id
  }
  capture(id: string, input: Request): Cast {
    let cast: Cast = {}
    if (input.context) {
      if (input.agents) throw Error('Profilwechsel in einer Folgefrage ist ausgeschlossen.')
      const row = this.db
        .prepare('SELECT profiles FROM run_agents WHERE run=?')
        .get(input.context.source)
      if (row) cast = JSON.parse(String(row.profiles))
    } else if (input.agents) {
      const team = this.list()
      for (const provider of ['codex', 'claude'] as const) {
        const agentId = input.agents[provider]
        if (!agentId) continue
        const agent = team.agents.find((a) => a.id === agentId)
        const position = team.positions.find((p) => p.id === agent?.position)
        if (
          !agent ||
          !position ||
          agent.provider !== provider ||
          (input.mode === 'direct' && provider !== input.author)
        )
          throw Error('Profil und Anbieter passen nicht zum Auftrag.')
        cast[provider] = { ...agent, role: position.name }
      }
    }
    if (Object.keys(cast).length)
      this.db.prepare('INSERT INTO run_agents VALUES(?,?)').run(id, JSON.stringify(cast))
    return cast
  }
}
