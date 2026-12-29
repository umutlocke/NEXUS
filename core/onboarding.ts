import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { Projects } from './projects'
import type { Roster } from './roster'
import { profileKey } from '../shared/profiles'
import {
  blank,
  draft as draftShape,
  effective,
  maxFolders,
  plain,
  policyOf,
  problems,
  step as stepShape,
  type Applied,
  type Draft,
  type Onboarding as State,
  type OnboardingAction,
  type OwnTemplate,
} from '../shared/onboarding'
import { structure } from '../shared/templates'

const parse = (text: unknown): unknown => {
  try {
    return JSON.parse(String(text))
  } catch {
    return undefined
  }
}

/** Keeps the unfinished setup and creates team and projects in one step. */
export class Onboarding {
  constructor(
    private db: DatabaseSync,
    private team: Roster,
    private projects: Projects,
  ) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS onboarding(
        id INTEGER PRIMARY KEY CHECK(id=1), status TEXT NOT NULL DEFAULT 'new',
        step TEXT NOT NULL DEFAULT 'welcome', workspace TEXT NOT NULL DEFAULT '',
        draft TEXT, folders TEXT NOT NULL DEFAULT '[]'
      );
      CREATE TABLE IF NOT EXISTS onboarding_templates(
        id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL
      );
      INSERT OR IGNORE INTO onboarding(id) VALUES(1);
    `)
  }
  private templates(): OwnTemplate[] {
    return this.db
      .prepare('SELECT * FROM onboarding_templates ORDER BY rowid')
      .all()
      .flatMap((row) => {
        const { data } = structure.safeParse(parse(row.data))
        return data ? [{ ...data, id: String(row.id), name: String(row.name) }] : []
      })
  }
  private folders() {
    const list = parse(this.db.prepare('SELECT folders FROM onboarding').get()!.folders)
    return Array.isArray(list) ? list.filter((p) => typeof p === 'string') : []
  }
  read(): State {
    const row = this.db.prepare('SELECT * FROM onboarding').get()!
    const workspace = String(row.workspace)
    const saved = row.draft === null ? undefined : draftShape.safeParse(parse(row.draft))
    const work = this.db
      .prepare(
        `SELECT EXISTS(SELECT 1 FROM units) OR EXISTS(SELECT 1 FROM positions) OR
          EXISTS(SELECT 1 FROM agents) OR EXISTS(SELECT 1 FROM runs) OR
          EXISTS(SELECT 1 FROM projects) OR EXISTS(SELECT 1 FROM rooms) OR
          EXISTS(SELECT 1 FROM tasks) OR EXISTS(SELECT 1 FROM notes) used`,
      )
      .get()!
    return {
      status: row.status as State['status'],
      fresh: !work.used,
      damaged: saved?.success === false,
      step: (saved?.success && stepShape.safeParse(row.step).data) || 'welcome',
      draft: saved?.data ?? blank(workspace),
      workspace,
      folders: this.folders(),
      templates: this.templates(),
    }
  }
  /** The path must come from the native dialog. It is checked now and opened with the setup. */
  addFolder(path: string) {
    const list = this.folders()
    if (list.length >= maxFolders) throw Error('Höchstens ' + maxFolders + ' Projektordner.')
    this.db.exec('SAVEPOINT check_folder')
    let root: string
    try {
      root = this.projects.add(path)[0].root
    } finally {
      this.db.exec('ROLLBACK TO check_folder; RELEASE check_folder')
    }
    if (!list.includes(root)) this.keep([...list, root])
    return this.read()
  }
  private keep(folders: string[]) {
    this.db.prepare("UPDATE onboarding SET folders=?,status='open'").run(JSON.stringify(folders))
  }
  act(action: Exclude<OnboardingAction, { type: 'pick-folder' }>): State {
    if (action.type === 'save')
      this.db
        .prepare("UPDATE onboarding SET status='open',step=?,draft=?")
        .run(action.step, JSON.stringify(action.draft))
    else if (action.type === 'hide')
      this.db.exec("UPDATE onboarding SET status='skipped' WHERE status<>'done'")
    else if (action.type === 'restart')
      this.db.exec("UPDATE onboarding SET step='welcome',draft=NULL,folders='[]'")
    else if (action.type === 'drop-folder')
      this.keep(this.folders().filter((p) => p !== action.path))
    else if (action.type === 'drop-template')
      this.db.prepare('DELETE FROM onboarding_templates WHERE id=?').run(action.id)
    else if (action.type === 'apply') {
      const applied = this.apply(action.draft)
      return { ...this.read(), applied }
    }
    return this.read()
  }
  private apply(input: Draft): Applied {
    const plan = effective(input)
    const applied = { units: 0, positions: 0, agents: 0, projects: 0, template: plan.saveAs }
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const team = this.team.list()
      const [problem] = problems(input, team, this.templates())
      if (problem) throw Error(problem.text)

      // Entries that already exist are used as they are and never changed.
      const units = new Map(team.units.map((u) => [profileKey(u.name), u.id]))
      const unit = (name: string, parent: string | null) => {
        const known = units.get(profileKey(name))
        if (known) return known
        const id = this.team.save({ type: 'unit', name, parent })
        units.set(profileKey(name), id)
        applied.units++
        return id
      }
      const root = plan.organization ? unit(plan.organization, null) : null
      const placed = new Map<string, string>()
      const place = (key: string): string => {
        const u = plan.units.find((item) => item.key === key)!
        const id = placed.get(key) ?? unit(u.name, u.parent === null ? root : place(u.parent))
        placed.set(key, id)
        return id
      }
      plan.units.forEach((u) => place(u.key))

      const positions = new Map(team.positions.map((p) => [profileKey(p.name), p.id]))
      for (const r of plan.roles) {
        let position = positions.get(profileKey(r.name))
        if (!position) {
          position = this.team.save({
            type: 'position',
            name: r.name,
            unit: r.unit === null ? root : place(r.unit),
            brief: r.brief,
            policy: policyOf(r),
          })
          applied.positions++
        }
        if (!r.provider) continue
        this.team.save({
          type: 'agent',
          name: r.person,
          provider: r.provider,
          position,
          instructions: r.brief,
          model: r.model,
        })
        applied.agents++
      }

      if (!input.skipped.includes('projects')) {
        const known = new Set(this.projects.list().map((p) => p.root))
        // The list shows the latest entry first. The first chosen folder ends up on top.
        for (const path of this.folders().reverse()) {
          try {
            this.projects.add(path)
          } catch {
            throw Error(
              'Der Projektordner „' +
                path +
                '“ ist nicht erreichbar. Entferne ihn oder wähle ihn neu aus.',
            )
          }
          if (!known.has(path)) applied.projects++
        }
      }
      if (plan.saveAs)
        this.db
          .prepare('INSERT INTO onboarding_templates VALUES(?,?,?)')
          .run(randomUUID(), plan.saveAs, JSON.stringify(plain(plan)))
      this.db
        .prepare(
          "UPDATE onboarding SET status='done',step='welcome',draft=NULL,folders='[]',workspace=CASE ?1 WHEN '' THEN workspace ELSE ?1 END",
        )
        .run(plan.workspace)
      this.db.exec('COMMIT')
      return applied
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
}
