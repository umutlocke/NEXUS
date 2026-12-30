import type { DatabaseSync } from 'node:sqlite'
import {
  scopeKind,
  knowledgeShare,
  projectAgentInput,
  projectSetting,
  defaultProjectSettings,
  type Scope,
  type ScopeKind,
  type ScopeName,
  type KnowledgeShareInput,
  type ProjectAgentInput,
  type ProjectSettingInput,
  type ProjectSettings,
  type ProjectMember,
  type ShareableNote,
  type ProjectShare,
} from '../shared/project-scope'

const sourceTables = {
  Aufgabe: 'tasks',
  Chat: 'rooms',
  Auftrag: 'runs',
  Wissen: 'notes',
} as const

const resultKinds = new Set<ScopeKind>(['Aufgabe', 'Auftrag', 'Wissen'])

/**
 * Project ownership for tasks, chats, runs and knowledge. All tables are additive; existing
 * tables (`tasks`, `rooms`, `letters`, `notes`, `runs`, `result_projects`) are not rebuilt.
 */
export class ProjectScope {
  constructor(private db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS project_items(
        kind TEXT NOT NULL,
        item TEXT NOT NULL,
        project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        assigned INTEGER NOT NULL,
        PRIMARY KEY(kind, item)
      );
      CREATE INDEX IF NOT EXISTS project_items_project ON project_items(project, kind, item);
      CREATE TABLE IF NOT EXISTS knowledge_shares(
        note TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        approved INTEGER NOT NULL,
        PRIMARY KEY(note, project)
      );
      CREATE INDEX IF NOT EXISTS knowledge_shares_project ON knowledge_shares(project, note);
      CREATE TABLE IF NOT EXISTS project_agents(
        project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        agent TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT '',
        assigned INTEGER NOT NULL,
        PRIMARY KEY(project, agent)
      );
      CREATE INDEX IF NOT EXISTS project_agents_project ON project_agents(project, agent);
      CREATE TABLE IF NOT EXISTS project_settings(
        project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        updated INTEGER NOT NULL,
        PRIMARY KEY(project, key)
      );
      CREATE TABLE IF NOT EXISTS project_meta(
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `)
  }
  private table(name: string) {
    return !!this.db
      .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?")
      .get(name)
  }
  private transaction<T>(fn: () => T): T {
    // A savepoint works both standalone and inside the profile upgrade transaction.
    this.db.exec('SAVEPOINT project_scope')
    try {
      const result = fn()
      this.db.exec('RELEASE project_scope')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK TO project_scope; RELEASE project_scope')
      throw error
    }
  }
  hasProject(project: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM projects WHERE id=?').get(project)
  }
  requireProject(project: string) {
    if (!this.hasProject(project)) throw Error('Projekt nicht gefunden.')
  }
  projectOf(kind: ScopeKind, item: string): string | null {
    const row = this.db
      .prepare('SELECT project FROM project_items WHERE kind=? AND item=?')
      .get(kind, item)
    return row ? String(row.project) : null
  }
  /** SQL condition for a table alias with an `id` column. Does not use user input as SQL. */
  match(kind: ScopeKind, itemSql: string, project: Scope): { sql: string; args: string[] } {
    if (project === undefined) return { sql: '1=1', args: [] }
    if (project === null)
      return {
        sql: `NOT EXISTS (SELECT 1 FROM project_items pi WHERE pi.kind='${kind}' AND pi.item=${itemSql})`,
        args: [],
      }
    return {
      sql: `EXISTS (SELECT 1 FROM project_items pi WHERE pi.kind='${kind}' AND pi.item=${itemSql} AND pi.project=?)`,
      args: [project],
    }
  }
  /** Visibility of a note: home project, unassigned area, or explicit share to an explicit project. */
  noteMatch(alias: string, project: Scope): { sql: string; args: string[] } {
    if (project === undefined) return { sql: '1=1', args: [] }
    if (project === null)
      return {
        sql: `NOT EXISTS (SELECT 1 FROM project_items pi WHERE pi.kind='Wissen' AND pi.item=${alias}.id)`,
        args: [],
      }
    return {
      sql: `(EXISTS (SELECT 1 FROM project_items pi WHERE pi.kind='Wissen' AND pi.item=${alias}.id AND pi.project=?)
        OR (EXISTS (SELECT 1 FROM knowledge_shares s WHERE s.note=${alias}.id AND s.project=?)
          AND coalesce((SELECT ps.value FROM project_settings ps WHERE ps.project=? AND ps.key='knowledgeMode'),'explicit')='explicit'))`,
      args: [project, project, project],
    }
  }
  private sourceExists(kind: ScopeKind, item: string) {
    return !!this.db.prepare(`SELECT 1 FROM ${sourceTables[kind]} WHERE id=?`).get(item)
  }
  /**
   * Explicitly assigns an entry to a project or (`null`) to the unassigned area.
   * New bindings are mirrored into `result_projects` for Aufgaben, Aufträge and Wissen where the
   * item key has the same meaning. Chat rooms are not mirrored to letters.
   */
  assign(kindInput: ScopeKind, item: string, project: string | null): void {
    const kind = scopeKind.parse(kindInput)
    if (!this.sourceExists(kind, item)) throw Error('Quelle fehlt.')
    return this.transaction(() => {
      if (project === null) {
        this.db.prepare('DELETE FROM project_items WHERE kind=? AND item=?').run(kind, item)
      } else {
        this.requireProject(project)
        this.db
          .prepare(
            `INSERT INTO project_items(kind,item,project,assigned) VALUES(?,?,?,?)
             ON CONFLICT(kind,item) DO UPDATE SET project=excluded.project, assigned=excluded.assigned`,
          )
          .run(kind, item, project, Date.now())
      }
      if (this.table('result_projects') && resultKinds.has(kind)) {
        if (project === null)
          this.db.prepare('DELETE FROM result_projects WHERE kind=? AND item=?').run(kind, item)
        else
          this.db
            .prepare('INSERT OR REPLACE INTO result_projects(kind,item,project) VALUES(?,?,?)')
            .run(kind, item, project)
      }
    })
  }
  unassign(kind: ScopeKind, item: string) {
    this.assign(kind, item, null)
  }
  /**
   * One-time migration of explicit legacy `result_projects` rows. Rows are only copied, never
   * deleted; conflicting per-letter chat assignments stay unchanged in the legacy table and are
   * not guessed into a room. Everything else stays unassigned.
   */
  migrateLegacy(now = Date.now()): number {
    return this.transaction(() => {
      if (this.db.prepare("SELECT 1 FROM project_meta WHERE key='legacy-result-projects'").get())
        return 0
      let count = 0
      if (this.table('result_projects')) {
        for (const kind of ['Aufgabe', 'Auftrag', 'Wissen'] as const) {
          const rows = this.db
            .prepare(
              `SELECT r.item, r.project FROM result_projects r
               JOIN projects p ON p.id=r.project
               WHERE r.kind=? AND EXISTS(SELECT 1 FROM ${sourceTables[kind]} s WHERE s.id=r.item)`,
            )
            .all(kind)
          const insert = this.db.prepare(
            'INSERT OR IGNORE INTO project_items(kind,item,project,assigned) VALUES(?,?,?,?)',
          )
          for (const row of rows) {
            count += Number(insert.run(kind, String(row.item), String(row.project), now).changes)
          }
        }
        if (this.table('letters') && this.table('rooms')) {
          const rooms = this.db
            .prepare(
              `SELECT l.room, MIN(r.project) project, COUNT(DISTINCT r.project) projects
               FROM result_projects r JOIN letters l ON l.id=r.item
               JOIN projects p ON p.id=r.project
               WHERE r.kind='Chat' AND EXISTS(SELECT 1 FROM rooms rm WHERE rm.id=l.room)
               GROUP BY l.room`,
            )
            .all()
          const insert = this.db.prepare(
            'INSERT OR IGNORE INTO project_items(kind,item,project,assigned) VALUES(?,?,?,?)',
          )
          for (const row of rooms) {
            if (Number(row.projects) !== 1) continue
            count += Number(
              insert.run('Chat', String(row.room), String(row.project), now).changes,
            )
          }
        }
      }
      this.db
        .prepare("INSERT INTO project_meta(key,value) VALUES('legacy-result-projects',?)")
        .run(String(now))
      return count
    })
  }
  noteHome(note: string): string | null {
    return this.projectOf('Wissen', note)
  }
  noteVisible(note: string, project: Scope): boolean {
    if (project === undefined) return true
    const filter = this.noteMatch('n', project)
    return !!this.db
      .prepare(`SELECT 1 FROM notes n WHERE n.id=? AND ${filter.sql}`)
      .get(note, ...filter.args)
  }
  /** Only the owning project or the unassigned area may change a note. */
  noteWritable(note: string, project: Scope): boolean {
    if (project === undefined) return true
    const home = this.noteHome(note)
    return project === null ? home === null : home === project
  }
  shares(project: string): ProjectShare[] {
    return this.db
      .prepare(
        `SELECT sh.note, sh.project, coalesce(json_extract(n.meta,'$.title'),'') title,
           (SELECT pi.project FROM project_items pi WHERE pi.kind='Wissen' AND pi.item=sh.note) home
         FROM knowledge_shares sh JOIN notes n ON n.id=sh.note
         WHERE sh.project=? OR EXISTS(SELECT 1 FROM project_items pi WHERE pi.kind='Wissen' AND pi.item=sh.note AND pi.project=?)
         ORDER BY sh.approved DESC, sh.note`,
      )
      .all(project, project)
      .map((row) => ({
        note: String(row.note),
        title: String(row.title),
        project: String(row.project),
        home: row.home === null ? null : String(row.home),
      }))
  }
  shareKnowledge(input: KnowledgeShareInput): void {
    const { note, project, approved } = knowledgeShare.parse(input)
    this.requireProject(project)
    if (!this.db.prepare('SELECT 1 FROM notes WHERE id=?').get(note)) throw Error('Eintrag fehlt.')
    const home = this.projectOf('Wissen', note)
    if (approved) {
      if (home === project) throw Error('Eintrag gehört bereits zu diesem Projekt.')
      this.db
        .prepare(
          `INSERT INTO knowledge_shares(note,project,approved) VALUES(?,?,?)
           ON CONFLICT(note,project) DO UPDATE SET approved=excluded.approved`,
        )
        .run(note, project, Date.now())
    } else this.db.prepare('DELETE FROM knowledge_shares WHERE note=? AND project=?').run(note, project)
  }
  members(project: string): ProjectMember[] {
    return this.db
      .prepare(
        `SELECT pa.project, pa.agent, a.name, pa.role FROM project_agents pa
         JOIN agents a ON a.id=pa.agent WHERE pa.project=? ORDER BY a.name COLLATE NOCASE`,
      )
      .all(project)
      .map((row) => ({
        project: String(row.project),
        agent: String(row.agent),
        name: String(row.name),
        role: String(row.role),
      }))
  }
  assignAgent(input: ProjectAgentInput): ProjectMember[] {
    const { project, agent, role, assigned } = projectAgentInput.parse(input)
    this.requireProject(project)
    if (!this.db.prepare('SELECT 1 FROM agents WHERE id=?').get(agent)) throw Error('Profil fehlt.')
    if (assigned)
      this.db
        .prepare(
          `INSERT INTO project_agents(project,agent,role,assigned) VALUES(?,?,?,?)
           ON CONFLICT(project,agent) DO UPDATE SET role=excluded.role, assigned=excluded.assigned`,
        )
        .run(project, agent, role, Date.now())
    else this.db.prepare('DELETE FROM project_agents WHERE project=? AND agent=?').run(project, agent)
    return this.members(project)
  }
  agentAllowed(project: Scope, agent: string): boolean {
    if (project === undefined || project === null) return true
    return !!this.db
      .prepare('SELECT 1 FROM project_agents WHERE project=? AND agent=?')
      .get(project, agent)
  }
  requireAgent(project: Scope, agent: string) {
    if (!this.agentAllowed(project, agent)) throw Error('Profil ist diesem Projekt nicht zugeordnet.')
  }
  settings(project: string): ProjectSettings {
    if (!this.hasProject(project)) return { ...defaultProjectSettings }
    const rows = this.db
      .prepare('SELECT key, value FROM project_settings WHERE project=?')
      .all(project)
    const result: ProjectSettings = { ...defaultProjectSettings }
    for (const row of rows) {
      const parsed = projectSetting.safeParse({
        project,
        key: String(row.key),
        value: String(row.value),
      })
      if (!parsed.success) continue
      if (parsed.data.key === 'defaultProvider') result.defaultProvider = parsed.data.value
      else if (parsed.data.key === 'defaultMode') result.defaultMode = parsed.data.value
      else result.knowledgeMode = parsed.data.value
    }
    return result
  }
  saveSetting(input: ProjectSettingInput): ProjectSettings {
    const setting = projectSetting.parse(input)
    this.requireProject(setting.project)
    this.db
      .prepare(
        `INSERT INTO project_settings(project,key,value,updated) VALUES(?,?,?,?)
         ON CONFLICT(project,key) DO UPDATE SET value=excluded.value, updated=excluded.updated`,
      )
      .run(setting.project, setting.key, setting.value, Date.now())
    return this.settings(setting.project)
  }
  shareable(scope: Scope): ShareableNote[] {
    if (scope === undefined)
      return (
        this.db
          .prepare(
            `SELECT n.id, coalesce(json_extract(n.meta,'$.title'),'') title,
               (SELECT pi.project FROM project_items pi WHERE pi.kind='Wissen' AND pi.item=n.id) project
             FROM notes n WHERE n.archived=0 ORDER BY n.updated DESC, n.rowid DESC LIMIT 300`,
          )
          .all() as Record<string, unknown>[]
      ).map((row) => ({
        id: String(row.id),
        title: String(row.title),
        project: row.project === null ? null : String(row.project),
      }))
    const filter = this.noteMatch('n', scope)
    const rows = this.db
      .prepare(
        `SELECT n.id, coalesce(json_extract(n.meta,'$.title'),'') title,
           (SELECT pi.project FROM project_items pi WHERE pi.kind='Wissen' AND pi.item=n.id) project
         FROM notes n WHERE n.archived=0 AND ${filter.sql}
         ORDER BY n.updated DESC, n.rowid DESC LIMIT 300`,
      )
      .all(...filter.args)
    return rows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      project: row.project === null ? null : String(row.project),
    }))
  }
  /** Removes bindings and shares without deleting any task, room, note, run or file. */
  forget(project: string): void {
    this.transaction(() => {
      this.db
        .prepare(
          `DELETE FROM knowledge_shares WHERE project=? OR note IN
             (SELECT item FROM project_items WHERE kind='Wissen' AND project=?)`,
        )
        .run(project, project)
      this.db.prepare("DELETE FROM project_items WHERE kind='Chat' AND project=?").run(project)
      // Foreign keys remove remaining rows; explicit cleanup also works if foreign keys are off.
      this.db.prepare('DELETE FROM project_items WHERE project=?').run(project)
      this.db.prepare('DELETE FROM project_agents WHERE project=?').run(project)
      this.db.prepare('DELETE FROM project_settings WHERE project=?').run(project)
    })
  }
  /** Scope info for UI: active scope plus members, settings, visible notes and shares. */
  info(scopeName: ScopeName, projects: import('../shared/project').Project[]) {
    const scope: Scope = scopeName === 'all' ? undefined : scopeName === 'none' ? null : scopeName
    const project = typeof scope === 'string' ? scope : null
    const shares = project
      ? this.shares(project)
      : scopeName === 'all'
        ? this.db
            .prepare(
              `SELECT sh.note, sh.project, coalesce(json_extract(n.meta,'$.title'),'') title,
                 (SELECT pi.project FROM project_items pi WHERE pi.kind='Wissen' AND pi.item=sh.note) home
               FROM knowledge_shares sh JOIN notes n ON n.id=sh.note ORDER BY sh.approved DESC, sh.note`,
            )
            .all()
            .map((row) => ({
              note: String(row.note),
              title: String(row.title),
              project: String(row.project),
              home: row.home === null ? null : String(row.home),
            }))
        : []
    return {
      scope: scopeName,
      projects,
      members: project ? this.members(project) : [],
      settings: project ? this.settings(project) : { ...defaultProjectSettings },
      shareable: this.shareable(scope),
      shares,
    }
  }
}
