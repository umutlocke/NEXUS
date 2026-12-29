import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { clearText } from '../shared/text'
import { validBranchName, type GitChange, type GitStatus } from '../shared/project'
import {
  worktreeFiles,
  type Worktree,
  type WorktreeAdoptRequest,
  type WorktreeAdoptResult,
  type WorktreeCompare,
  type WorktreeCompareRequest,
  type WorktreeCreateRequest,
  type WorktreeRemovePreview,
  type WorktreeRemovePreviewRequest,
  type WorktreeRemoveRequest,
  type WorktreeRemoveResult,
  type WorktreeState,
} from '../shared/worktrees'
import { WorktreeGit, type WorktreeLink } from './worktree-git'
import type { Projects } from './projects'
import type { Roster } from './roster'

type Row = {
  id: string
  project: string
  agent: string
  agent_name: string
  task: string
  branch: string
  path: string
  gitdir: string
  common_dir: string
  state: string
  files: string
  error: string
  created: number
  updated: number
}

type AdoptState = {
  project: string
  fromId: string
  toId: string | null
  targetHead: string
  targetBranch: string | null
  targetKind: 'project' | 'worktree'
  sourceHead: string
  sourceBranch: string
  tree: string
  ready: boolean
  reason: string
}

type RemovalState = { project: string; id: string; fingerprint: string }

const states: WorktreeState[] = ['active', 'creating', 'removing', 'aborted', 'changed']
const parseState = (value: string): WorktreeState =>
  states.includes(value as WorktreeState) ? (value as WorktreeState) : 'changed'
const safeError = (error: unknown) =>
  String(error instanceof Error ? error.message : error)
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 400)
const exists = (path: string) => {
  try {
    return !!lstatSync(path, { throwIfNoEntry: false })
  } catch {
    return false
  }
}
const rowOf = (raw: unknown): Row => {
  const value = raw as Record<string, unknown>
  return {
    id: String(value.id),
    project: String(value.project),
    agent: String(value.agent),
    agent_name: String(value.agent_name),
    task: String(value.task),
    branch: String(value.branch),
    path: String(value.path),
    gitdir: String(value.gitdir ?? ''),
    common_dir: String(value.common_dir ?? ''),
    state: String(value.state),
    files: String(value.files ?? '[]'),
    error: String(value.error ?? ''),
    created: Number(value.created),
    updated: Number(value.updated),
  }
}
const folderSlug = (branch: string) =>
  (branch.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'worktree')
    .replace(/\.+$/g, '')
    .replace(/^\.+/g, '') || 'worktree'

/**
 * Registry und Ablauf für NEXUS-eigene Git-Worktrees. Gespeichert werden Besitz, Aufgabe, Branch,
 * Pfad, Verknüpfung, Zustand und offene Dateien. Fremde Worktrees werden nie übernommen oder
 * gelöscht. Schreiben läuft unter derselben Sperre wie Git-Aktionen des Projekts.
 */
export class Worktrees {
  private previews = new Map<string, AdoptState>()
  private removals = new Map<string, RemovalState>()
  private locks = new Map<string, Promise<void>>()
  private wt: WorktreeGit

  constructor(
    private db: DatabaseSync,
    private projects: Projects,
    private roster: Roster,
  ) {
    this.wt = new WorktreeGit(projects)
    db.exec(`
      CREATE TABLE IF NOT EXISTS worktrees(
        id TEXT PRIMARY KEY,
        project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        agent TEXT NOT NULL,
        agent_name TEXT NOT NULL,
        task TEXT NOT NULL,
        branch TEXT NOT NULL,
        path TEXT NOT NULL UNIQUE,
        gitdir TEXT NOT NULL DEFAULT '',
        common_dir TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL,
        files TEXT NOT NULL DEFAULT '[]',
        error TEXT NOT NULL DEFAULT '',
        created INTEGER NOT NULL,
        updated INTEGER NOT NULL,
        UNIQUE(project, branch)
      );
      CREATE INDEX IF NOT EXISTS worktrees_project ON worktrees(project);
    `)
    this.recover()
  }

  /** Reiht Worktree-Aktionen in dieselbe Sperre wie Aktionen des Projekts ein. */
  private async serialize<T>(root: string, work: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(root) ?? Promise.resolve()
    let release!: () => void
    const gate = new Promise<void>((done) => {
      release = done
    })
    const tail = previous.then(() => gate)
    this.locks.set(root, tail)
    await previous
    try {
      return await work()
    } finally {
      release()
      if (this.locks.get(root) === tail) this.locks.delete(root)
    }
  }

  private rows(project?: string): Row[] {
    const raw = project
      ? this.db.prepare('SELECT * FROM worktrees WHERE project=? ORDER BY created, rowid').all(project)
      : this.db.prepare('SELECT * FROM worktrees ORDER BY created, rowid').all()
    return raw.map(rowOf)
  }

  private row(project: string, id: string): Row {
    const raw = this.db.prepare('SELECT * FROM worktrees WHERE project=? AND id=?').get(project, id)
    if (!raw) throw Error('Worktree nicht gefunden.')
    return rowOf(raw)
  }

  private updateState(row: Row, state: WorktreeState, error: string): Row {
    const updated = { ...row, state, error, updated: Date.now() }
    this.db
      .prepare('UPDATE worktrees SET state=?, error=?, updated=? WHERE id=?')
      .run(state, error, updated.updated, row.id)
    return updated
  }

  private toWorktree(row: Row, commit: string | null = null): Worktree {
    return {
      id: row.id,
      project: row.project,
      agent: row.agent,
      agentName: row.agent_name,
      task: row.task,
      branch: row.branch,
      path: row.path,
      state: parseState(row.state),
      files: worktreeFiles(row.files),
      error: row.error,
      created: row.created,
      updated: row.updated,
      commit,
    }
  }

  /** Sync-Prüfung der gespeicherten Verknüpfung; nie wird etwas gelöscht oder neu verknüpft. */
  private identity(row: Row): WorktreeLink | null {
    try {
      if (!row.path || !row.gitdir || !row.common_dir) return null
      const projectRoot = this.projects.root(row.project)
      const root = row.path
      const directory = lstatSync(root, { throwIfNoEntry: false })
      if (
        !directory ||
        directory.isSymbolicLink() ||
        !directory.isDirectory() ||
        realpathSync.native(root) !== root
      )
        return null
      const parent = dirname(root)
      const expectedParent = join(dirname(projectRoot), basename(projectRoot) + '-nexus-worktrees')
      if (parent !== expectedParent || realpathSync.native(parent) !== parent) return null
      const marker = lstatSync(join(root, '.git'), { throwIfNoEntry: false })
      if (!marker || marker.isSymbolicLink() || !marker.isFile() || marker.size > 8192)
        return null
      const match = /^gitdir: ([^\r\n]{1,4096})\r?\n?$/.exec(
        readFileSync(join(root, '.git'), 'utf8'),
      )
      if (!match) return null
      const gitdir = resolve(root, match[1])
      if (gitdir !== row.gitdir) return null
      const dir = lstatSync(gitdir, { throwIfNoEntry: false })
      if (!dir || dir.isSymbolicLink() || !dir.isDirectory() || realpathSync.native(gitdir) !== gitdir)
        return null
      const commonDir = row.common_dir
      if (!commonDir.startsWith(projectRoot + sep)) return null
      const common = lstatSync(commonDir, { throwIfNoEntry: false })
      if (
        !common ||
        common.isSymbolicLink() ||
        !common.isDirectory() ||
        realpathSync.native(commonDir) !== commonDir
      )
        return null
      const worktreesDir = join(commonDir, 'worktrees') + sep
      if (
        !gitdir.startsWith(worktreesDir) ||
        gitdir.length === worktreesDir.length ||
        gitdir.slice(worktreesDir.length).includes(sep)
      )
        return null
      const read = (dir: string, name: string) => {
        const file = join(dir, name)
        const stat = lstatSync(file, { throwIfNoEntry: false })
        if (!stat || stat.isSymbolicLink() || !stat.isFile() || stat.size > 8192) return null
        return readFileSync(file, 'utf8').trim()
      }
      const back = read(gitdir, 'gitdir')
      const commonRef = read(gitdir, 'commondir')
      if (back === null || commonRef === null) return null
      if (resolve(gitdir, back) !== join(root, '.git')) return null
      if (resolve(gitdir, commonRef) !== commonDir) return null
      const nested = lstatSync(join(commonDir, 'commondir'), { throwIfNoEntry: false })
      if (nested) {
        if (nested.isSymbolicLink() || !nested.isFile() || nested.size > 8192) return null
        const beyond = resolve(commonDir, readFileSync(join(commonDir, 'commondir'), 'utf8').trim())
        if (!beyond.startsWith(projectRoot + sep) || realpathSync.native(beyond) !== beyond)
          return null
      }
      return { project: row.project, root, gitdir, commonDir }
    } catch {
      return null
    }
  }

  /** Nach einem Neustart: unterbrochene Vorgänge sichtbar machen, nichts automatisch löschen. */
  private recover() {
    for (const row of this.rows()) {
      if (row.state === 'creating') {
        this.updateState(
          row,
          'aborted',
          'Anlegen wurde beim letzten Beenden unterbrochen. Ordner und Branch prüfen; nichts wurde automatisch gelöscht.',
        )
      } else if (row.state === 'removing') {
        if (exists(row.path)) {
          this.updateState(
            row,
            'aborted',
            'Entfernen wurde unterbrochen. Ordner prüfen; nichts wurde automatisch gelöscht.',
          )
        } else {
          this.db.prepare('DELETE FROM worktrees WHERE id=?').run(row.id)
        }
      } else if (row.state === 'active' || row.state === 'changed') {
        const link = this.identity(row)
        if (link) {
          if (row.state === 'changed') this.updateState(row, 'active', '')
        } else if (row.state === 'active') {
          this.updateState(
            row,
            'changed',
            'Worktree-Ordner oder Git-Verweis fehlt oder wurde verändert. Nicht automatisch gelöscht.',
          )
        }
      }
    }
  }

  private async refreshLocked(row: Row): Promise<Worktree> {
    if (row.state === 'aborted' || row.state === 'creating' || row.state === 'removing')
      return this.toWorktree(row)
    const link = this.identity(row)
    if (!link) {
      const message =
        row.error && row.state === 'changed'
          ? row.error
          : 'Worktree-Ordner oder Git-Verweis fehlt oder wurde verändert. Nicht automatisch gelöscht.'
      const next = this.updateState(row, 'changed', message)
      return this.toWorktree(next)
    }
    try {
      const status = await this.wt.worktreeStatus(link)
      if (status.detached || status.branch !== row.branch)
        throw Error('Worktree ist nicht mehr auf dem zugeordneten Branch ' + row.branch + '.')
      const files = JSON.stringify(status.changes)
      if (row.files !== files || row.state !== 'active' || row.error)
        this.db
          .prepare('UPDATE worktrees SET state=?, files=?, error=?, updated=? WHERE id=?')
          .run('active', files, '', Date.now(), row.id)
      return this.toWorktree({ ...row, state: 'active', files, error: '' }, status.commit)
    } catch (error) {
      const next = this.updateState(row, 'changed', safeError(error))
      return this.toWorktree(next)
    }
  }

  private async listLocked(project: string): Promise<Worktree[]> {
    const result: Worktree[] = []
    for (const row of this.rows(project)) result.push(await this.refreshLocked(row))
    return result
  }

  async list(project: string): Promise<Worktree[]> {
    const projectRoot = this.projects.root(project)
    return this.serialize(projectRoot, () => this.listLocked(project))
  }

  /** Löst nur die Registry-Verknüpfung; Worktree-Ordner und Branches bleiben unberührt. */
  forget(project: string) {
    for (const [reference, item] of this.previews)
      if (item.project === project) this.previews.delete(reference)
    for (const [reference, item] of this.removals)
      if (item.project === project) this.removals.delete(reference)
  }

  /** Prüft einen aktiven Worktree und liefert Status, Branch und Identität. */
  private async activeLocked(
    project: string,
    id: string,
  ): Promise<{ row: Row; status: GitStatus; link: WorktreeLink }> {
    let row = this.row(project, id)
    if (row.state !== 'active') {
      const refreshed = await this.refreshLocked(row)
      if (refreshed.state !== 'active')
        throw Error(
          'Worktree ist nicht aktiv: ' +
            (refreshed.error || 'Nichts wurde geändert.'),
        )
      row = this.row(project, id)
    }
    const link = this.identity(row)
    if (!link) {
      const next = this.updateState(
        row,
        'changed',
        'Worktree-Ordner oder Git-Verweis fehlt oder wurde verändert. Nicht automatisch gelöscht.',
      )
      throw Error(next.error)
    }
    let status: GitStatus
    try {
      status = await this.wt.worktreeStatus(link)
    } catch (error) {
      const next = this.updateState(row, 'changed', safeError(error))
      throw Error(next.error)
    }
    if (status.detached || status.branch !== row.branch) {
      const next = this.updateState(
        row,
        'changed',
        'Worktree ist nicht mehr auf dem zugeordneten Branch ' + row.branch + '.',
      )
      throw Error(next.error)
    }
    const files = JSON.stringify(status.changes)
    if (row.files !== files || row.error)
      this.db.prepare('UPDATE worktrees SET files=?, error=?, updated=? WHERE id=?').run(
        files,
        '',
        Date.now(),
        row.id,
      )
    return { row: { ...row, files, error: '' }, status, link }
  }

  /** Legt einen Worktree mit eigenem Branch an; Abbruch und Absturz hinterlassen einen Eintrag. */
  async create(input: WorktreeCreateRequest): Promise<Worktree[]> {
    const projectRoot = this.projects.root(input.project)
    return this.serialize(projectRoot, async () => {
      const root = this.projects.root(input.project)
      const branch = input.branch.trim()
      if (!validBranchName(branch)) throw Error('Ungültiger Branchname.')
      const task = input.task.trim()
      if (
        task.length < 3 ||
        task.length > 200 ||
        !clearText(task) ||
        /[\r\n]/.test(task) ||
        /[\uD800-\uDFFF]/u.test(task)
      )
        throw Error('Aufgabe ungültig.')
      const agent = this.roster
        .list()
        .agents.find((item) => item.id === input.agent && item.state === 'active')
      if (!agent) throw Error('Agent nicht gefunden oder nicht aktiv.')
      const assigned = this.db
        .prepare('SELECT id FROM worktrees WHERE project=? AND branch=?')
        .get(input.project, branch)
      if (assigned) throw Error('Branch ist bereits einem Worktree zugeordnet.')
      await this.wt.checkpoint(root, 'writes')
      const status = await this.wt.projectStatus(root)
      if (!status.commit) throw Error('Zuerst einen Commit anlegen, dann Worktree erstellen.')
      const baseDir = join(dirname(root), basename(root) + '-nexus-worktrees')
      if (!exists(baseDir)) {
        try {
          mkdirSync(baseDir, { mode: 0o700 })
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
            throw Error('Arbeitsordner für Worktrees konnte nicht angelegt werden.')
        }
      }
      const baseStat = lstatSync(baseDir, { throwIfNoEntry: false })
      if (
        !baseStat ||
        baseStat.isSymbolicLink() ||
        !baseStat.isDirectory() ||
        realpathSync.native(baseDir) !== baseDir
      )
        throw Error('Arbeitsordner für Worktrees ist eine Verknüpfung oder kein Ordner. Gesperrt.')
      const id = randomUUID()
      const target = join(baseDir, folderSlug(branch) + '-' + id.slice(0, 8))
      if (exists(target)) throw Error('Zielordner existiert bereits. Nichts wurde geändert.')
      const now = Date.now()
      this.db
        .prepare(
          'INSERT INTO worktrees(id,project,agent,agent_name,task,branch,path,gitdir,common_dir,state,files,error,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        )
        .run(id, input.project, agent.id, agent.name, task, branch, target, '', '', 'creating', '[]', '', now, now)
      try {
        const added = await this.wt.add(root, branch, target)
        const next: Row = {
          ...this.row(input.project, id),
          gitdir: added.gitdir,
          common_dir: added.commonDir,
          state: 'active',
          error: '',
          updated: Date.now(),
        }
        if (!this.identity(next)) throw Error('Worktree-Verknüpfung ist ungültig oder wurde verändert.')
        this.db
          .prepare(
            "UPDATE worktrees SET gitdir=?, common_dir=?, state='active', error=?, updated=? WHERE id=?",
          )
          .run(added.gitdir, added.commonDir, '', next.updated, id)
        await this.refreshLocked(next)
        return this.listLocked(input.project)
      } catch (error) {
        if (!exists(target)) {
          this.db.prepare('DELETE FROM worktrees WHERE id=?').run(id)
        } else {
          this.updateState(this.row(input.project, id), 'aborted', 'Anlegen abgebrochen: ' + safeError(error))
        }
        throw error instanceof Error ? error : Error(safeError(error))
      }
    })
  }

  /** Vergleicht einen Quell-Worktree mit dem Hauptstand oder einem zweiten Worktree. */
  async compare(input: WorktreeCompareRequest): Promise<WorktreeCompare> {
    const projectRoot = this.projects.root(input.project)
    return this.serialize(projectRoot, async () => {
      const root = this.projects.root(input.project)
      const source = await this.activeLocked(input.project, input.from)
      if (!source.status.commit) throw Error('Quell-Worktree hat noch keinen Commit.')
      let target: {
        kind: 'project' | 'worktree'
        id: string | null
        branch: string | null
        commit: string
        status: GitStatus
        detached: boolean
      }
      if (input.to === null) {
        await this.wt.checkpoint(root)
        const status = await this.wt.projectStatus(root)
        if (!status.commit) throw Error('Hauptstand hat noch keinen Commit.')
        target = {
          kind: 'project',
          id: null,
          branch: status.branch,
          commit: status.commit,
          status,
          detached: status.detached,
        }
      } else {
        if (input.to === input.from) throw Error('Quell- und Ziel-Worktree sind gleich.')
        const other = await this.activeLocked(input.project, input.to)
        if (!other.status.commit) throw Error('Ziel-Worktree hat noch keinen Commit.')
        target = {
          kind: 'worktree',
          id: input.to,
          branch: other.status.branch,
          commit: other.status.commit,
          status: other.status,
          detached: false,
        }
      }
      const diff = await this.wt.diff(root, target.commit, source.status.commit)
      const merge = await this.wt.mergeTree(root, target.commit, source.status.commit)
      const conflict = merge.conflicts.length > 0
      const dirtySource = source.status.changes.length > 0
      const dirtyTarget = target.status.changes.length > 0
      const upToDate = diff.files.length === 0
      let reason = ''
      if (conflict)
        reason =
          'Konflikt in: ' +
          merge.conflicts.join(', ') +
          '. Keine automatische Auflösung (J08). Beide Stände bleiben erhalten.'
      else if (dirtySource) reason = 'Offene Änderungen im Quell-Worktree. Zuerst dort committen.'
      else if (dirtyTarget)
        reason =
          target.kind === 'project'
            ? 'Offene Änderungen im Hauptstand. Zuerst sichern oder committen.'
            : 'Offene Änderungen im Ziel-Worktree. Zuerst dort committen.'
      else if (target.detached) reason = 'Hauptstand ist losgelöst. Zuerst einen Branch auswählen.'
      else if (upToDate) reason = 'Keine Unterschiede zur Übernahme.'
      const ready = reason === ''
      const reference = randomUUID()
      if (this.previews.size >= 50) {
        const oldest = this.previews.keys().next().value
        if (oldest) this.previews.delete(oldest)
      }
      this.previews.set(reference, {
        project: input.project,
        fromId: input.from,
        toId: input.to,
        targetHead: target.commit,
        targetBranch: target.branch,
        targetKind: target.kind,
        sourceHead: source.status.commit,
        sourceBranch: source.row.branch,
        tree: merge.tree,
        ready,
        reason,
      })
      return {
        reference,
        from: {
          id: source.row.id,
          branch: source.row.branch,
          agent: source.row.agent,
          agentName: source.row.agent_name,
          task: source.row.task,
          commit: source.status.commit,
        },
        to: { kind: target.kind, id: target.id, branch: target.branch, commit: target.commit },
        files: diff.files,
        text: diff.text,
        truncated: diff.truncated,
        sourceChanges: source.status.changes,
        targetChanges: target.status.changes,
        conflict,
        conflictFiles: merge.conflicts,
        upToDate,
        ready,
        reason,
      }
    })
  }

  /** Übernimmt einen zuvor geprüften, konfliktfreien Stand. Bei jeder Abweichung Abbruch. */
  async adopt(input: WorktreeAdoptRequest): Promise<WorktreeAdoptResult> {
    const projectRoot = this.projects.root(input.project)
    return this.serialize(projectRoot, async () => {
      const state = this.previews.get(input.reference)
      const fail = (message: string): never => {
        this.previews.delete(input.reference)
        throw Error(message)
      }
      if (!state || state.project !== input.project)
        return fail('Bestätigung fehlt oder ist abgelaufen. Neuen Vergleich starten.')
      if (!state.ready) return fail(state.reason || 'Übernahme nicht möglich.')
      const stale = 'Stand hat sich geändert. Bestätigung verworfen. Neuen Vergleich starten.'
      const source = await this.activeLocked(input.project, state.fromId).catch(() => null)
      if (
        !source ||
        source.status.commit !== state.sourceHead ||
        source.row.branch !== state.sourceBranch ||
        source.status.changes.length > 0
      )
        return fail(stale)
      let targetLink: WorktreeLink | null = null
      if (state.toId === null) {
        const targetRoot = this.projects.root(input.project)
        await this.wt.checkpoint(targetRoot, 'writes')
        const status = await this.wt.projectStatus(targetRoot)
        if (
          status.detached ||
          status.branch !== state.targetBranch ||
          status.commit !== state.targetHead ||
          status.changes.length > 0
        )
          return fail(stale)
      } else {
        const target = await this.activeLocked(input.project, state.toId).catch(() => null)
        if (
          !target ||
          target.status.commit !== state.targetHead ||
          target.row.branch !== state.targetBranch ||
          target.status.changes.length > 0
        )
          return fail(stale)
        targetLink = target.link
      }
      const merge = await this.wt.mergeTree(projectRoot, state.targetHead, state.sourceHead)
      if (merge.conflicts.length > 0)
        return fail(
          'Konflikt in: ' +
            merge.conflicts.join(', ') +
            '. Keine automatische Auflösung (J08). Beide Stände bleiben erhalten.',
        )
      if (merge.tree !== state.tree) return fail(stale)
      const message =
        'NEXUS Worktree: ' +
        state.sourceBranch +
        ' in ' +
        (state.targetBranch ?? 'Hauptstand') +
        ' übernehmen'
      let merged: { commit: string; tree: string }
      try {
        merged = await this.wt.merge(targetLink, projectRoot, state.sourceHead, message)
      } catch (error) {
        return fail(safeError(error))
      }
      if (merged.tree !== state.tree) return fail('Übernahme nicht bestätigt. Stand prüfen.')
      this.previews.delete(input.reference)
      for (const [reference, item] of this.previews)
        if (item.project === input.project) this.previews.delete(reference)
      const worktrees = await this.listLocked(input.project)
      return {
        from: state.fromId,
        to: { kind: state.targetKind, id: state.toId },
        commit: merged.commit,
        branch: state.targetBranch,
        worktrees,
      }
    })
  }

  /** Prüft, ob ein eigener Worktree sauber und unverändert ist, und gibt eine Bestätigung aus. */
  private async removalStateLocked(project: string, id: string) {
    const projectRoot = this.projects.root(project)
    const active = await this.activeLocked(project, id)
    if (active.status.changes.length > 0)
      throw Error(
        'Worktree enthält ' +
          active.status.changes.length +
          ' offene Änderung(en). Nichts wurde gelöscht.',
      )
    await this.wt.checkpoint(projectRoot, 'writes')
    const fingerprint = createHash('sha256')
      .update(
        [
          active.row.id,
          active.row.path,
          active.row.gitdir,
          active.row.common_dir,
          active.row.branch,
          active.status.branch ?? '',
          active.status.commit ?? '',
        ].join('\0'),
      )
      .digest('hex')
    return { fingerprint, row: active.row }
  }

  async previewRemove(input: WorktreeRemovePreviewRequest): Promise<WorktreeRemovePreview> {
    const projectRoot = this.projects.root(input.project)
    return this.serialize(projectRoot, async () => {
      const { fingerprint, row } = await this.removalStateLocked(input.project, input.id)
      const reference = randomUUID()
      if (this.removals.size >= 50) {
        const oldest = this.removals.keys().next().value
        if (oldest) this.removals.delete(oldest)
      }
      this.removals.set(reference, {
        project: input.project,
        id: row.id,
        fingerprint,
      })
      return {
        reference,
        id: row.id,
        path: row.path,
        branch: row.branch,
        agentName: row.agent_name,
        task: row.task,
      }
    })
  }

  /** Entfernt nur einen eigenen, sauberen Worktree nach Bestätigung; der Branch bleibt erhalten. */
  async remove(input: WorktreeRemoveRequest): Promise<WorktreeRemoveResult> {
    const projectRoot = this.projects.root(input.project)
    return this.serialize(projectRoot, async () => {
      const state = this.removals.get(input.reference)
      if (!state || state.project !== input.project || state.id !== input.id)
        throw Error('Bestätigung fehlt oder ist abgelaufen. Entfernen erneut starten.')
      const { fingerprint } = await this.removalStateLocked(input.project, input.id)
      if (fingerprint !== state.fingerprint) {
        this.removals.delete(input.reference)
        throw Error('Stand hat sich geändert. Bestätigung verworfen. Entfernen erneut starten.')
      }
      const row = this.row(input.project, input.id)
      const link = this.identity(row)
      if (!link) throw Error('Worktree-Verknüpfung ist ungültig oder wurde verändert.')
      this.updateState(row, 'removing', '')
      try {
        await this.wt.remove(projectRoot, link)
      } catch (error) {
        this.updateState(row, 'active', safeError(error))
        throw error
      }
      this.db.prepare('DELETE FROM worktrees WHERE id=?').run(row.id)
      this.removals.delete(input.reference)
      return { removed: row.id, worktrees: await this.listLocked(input.project) }
    })
  }
}
