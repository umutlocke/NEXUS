import type { DatabaseSync } from 'node:sqlite'
import { permission, right, type Permission, type Position, type Right } from '../shared/api'
import type { ProjectRight } from '../shared/project'

/**
 * Zentrale Rechteprüfung. Je Position gilt die Richtlinie aus shared/api.ts; zusätzlich kann
 * jedes Projekt eine abweichende Regel je Rolle und Recht speichern. Ohne Eintrag gilt die
 * Position, ohne Freigabe bleibt ein Recht verboten.
 */
export class Rights {
  constructor(private db: DatabaseSync) {
    db.exec(
      'CREATE TABLE IF NOT EXISTS project_rights(project TEXT NOT NULL, role TEXT NOT NULL, action TEXT NOT NULL, policy TEXT NOT NULL, PRIMARY KEY(project, role, action))',
    )
  }
  list(): ProjectRight[] {
    return this.db
      .prepare(
        'SELECT project, role, action, policy FROM project_rights ORDER BY project, role, action',
      )
      .all()
      .map((row) => ({
        project: String(row.project),
        role: String(row.role),
        action: right.parse(row.action),
        policy: permission.parse(row.policy),
      }))
  }
  /** Abweichende Regel im Projekt, sonst die Richtlinie der Position. */
  level(role: Pick<Position, 'id' | 'policy'>, project: string | null, action: Right): Permission {
    if (project) {
      const row = this.db
        .prepare('SELECT policy FROM project_rights WHERE project=? AND role=? AND action=?')
        .get(project, role.id, action)
      if (row) return permission.parse(row.policy)
    }
    return role.policy[action] ?? 'deny'
  }
  /** Setzt eine Abweichung oder entfernt sie mit null. Nur der angemeldete Benutzer erreicht das. */
  set(project: string, role: string, action: Right, next: Permission | null): ProjectRight[] {
    if (!this.db.prepare('SELECT id FROM projects WHERE id=?').get(project))
      throw Error('Projekt nicht gefunden.')
    if (!this.db.prepare('SELECT id FROM positions WHERE id=?').get(role))
      throw Error('Position nicht gefunden.')
    const key = right.parse(action)
    if (next === null)
      this.db
        .prepare('DELETE FROM project_rights WHERE project=? AND role=? AND action=?')
        .run(project, role, key)
    else
      this.db
        .prepare(
          'INSERT INTO project_rights(project,role,action,policy) VALUES(?,?,?,?) ON CONFLICT(project,role,action) DO UPDATE SET policy=excluded.policy',
        )
        .run(project, role, key, permission.parse(next))
    return this.list()
  }
  forget(project: string) {
    this.db.prepare('DELETE FROM project_rights WHERE project=?').run(project)
  }
}
