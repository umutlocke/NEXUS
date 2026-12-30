import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { editNote, lookup, inScope, type Note, type Index, type Entry } from '../shared/memory'
import type { Roster } from './roster'
import { clearText, plain } from '../shared/text'
import { safeExport } from '../shared/secrets'

import { fileSchema, exportRefs, maxBytes, fields } from '../shared/memory'
import type { Scope } from '../shared/project-scope'
import type { ProjectScope } from './project-scope'
export class Memory {
  private scope?: ProjectScope
  constructor(
    private db: DatabaseSync,
    private roster: Roster,
  ) {
    db.exec(`
   CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,version INTEGER NOT NULL,updated INTEGER NOT NULL,archived INTEGER NOT NULL,meta TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS revisions(id TEXT REFERENCES notes(id) ON DELETE CASCADE,version INTEGER,updated INTEGER,content TEXT NOT NULL,PRIMARY KEY(id,version));
   CREATE VIRTUAL TABLE IF NOT EXISTS note_index USING fts5(id UNINDEXED,title,body,summary,source,tags,tokenize='unicode61 remove_diacritics 2');
   INSERT INTO note_index(note_index,rank) VALUES('secure-delete',1);
  `)
  }
  attach(scope: ProjectScope) {
    this.scope = scope
  }
  private visibility(project?: Scope, alias = 'n') {
    return this.scope && project !== undefined
      ? this.scope.noteMatch(alias, project)
      : { sql: '1=1', args: [] as string[] }
  }
  list(input: unknown = {}, project?: Scope): Index[] {
    const { query, archived } = lookup.parse(input)
    const words = query.match(/[\p{L}\p{N}]+/gu) ?? []
    const filter = this.visibility(project)
    const sql = words.length
      ? `SELECT n.meta FROM note_index f JOIN notes n ON n.id=f.id WHERE n.archived=? AND note_index MATCH ? AND ${filter.sql} ORDER BY rank,n.updated DESC`
      : `SELECT n.meta FROM notes n WHERE n.archived=? AND ${filter.sql} ORDER BY n.updated DESC,n.rowid DESC`
    const rows = this.db
      .prepare(sql)
      .iterate(
        Number(archived),
        ...(words.length ? [words.map((w) => '"' + w + '"*').join(' AND ')] : []),
        ...filter.args,
      )
    return Array.from(rows, (r) => JSON.parse(String(r.meta)))
  }
  read(id: string, version?: number, project?: Scope): Note {
    const row = this.db
      .prepare(
        'SELECT * FROM revisions WHERE id=? AND version=COALESCE(?,(SELECT version FROM notes WHERE id=?))',
      )
      .get(id, version ?? null, id)
    if (!row) throw Error('Eintrag nicht mehr verfügbar.')
    if (project !== undefined && this.scope && !this.scope.noteVisible(id, project))
      throw Error('Eintrag nicht mehr verfügbar.')
    return { ...JSON.parse(String(row.content)), id, version: row.version, updated: row.updated }
  }
  private atomic<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  private store(id: string, version: number, form: Entry) {
    const updated = Date.now()
    const { body, source, summary, ...short } = form
    const meta = JSON.stringify({ ...short, id, version, updated })
    this.db
      .prepare(
        'INSERT INTO notes VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,updated=excluded.updated,archived=excluded.archived,meta=excluded.meta',
      )
      .run(id, version, updated, Number(form.archived), meta)
    this.db
      .prepare('INSERT INTO revisions VALUES(?,?,?,?)')
      .run(id, version, updated, JSON.stringify(form))
    if (version > 1) this.db.prepare('DELETE FROM note_index WHERE id=?').run(id)
    this.db
      .prepare('INSERT INTO note_index VALUES(?,?,?,?,?,?)')
      .run(id, form.title, body, summary, source, form.tags.join(' '))
    return { ...form, id, version, updated }
  }
  context(
    refs: import('../shared/memory').Notes,
    cast: import('../shared/api').Cast,
    mode: 'direct' | 'review',
    project?: Scope,
  ) {
    const recipients = Object.values(cast)
    if (recipients.length !== (mode === 'review' ? 2 : 1))
      throw Error('Für alle Empfänger ein Profil auswählen.')
    const team = this.roster.list()
    const rows = refs.map((ref) => {
      const n = this.read(ref.id)
      if (
        n.archived ||
        n.version !== ref.version ||
        recipients.some((a) => !n.grants.includes(a.id) || !inScope(n, a, team)) ||
        (project !== undefined && this.scope && !this.scope.noteVisible(n.id, project))
      )
        throw Error('Wissen geändert oder nicht für alle Profile freigegeben.')
      if (ref.summary && !n.summary) throw Error('Keine Kurzfassung hinterlegt.')
      return {
        titel: n.title,
        quelle: n.source,
        version: n.version,
        inhalt: ref.summary ? n.summary : n.body,
      }
    })
    if (JSON.stringify(rows).length > 24000)
      throw Error('Wissenskontext über 24.000 Zeichen. Kurzfassung auswählen.')
    return rows
  }
  exportFile(input: unknown, project?: Scope) {
    const refs = exportRefs.parse(input)
    const keep = new Set(refs.map((r) => r.id))
    // Match JSON.stringify(..., null, 2) without retaining every revision until the end.
    const header = '{\n  "format": "nexus-knowledge-1",\n  "items": [\n'
    const footer = '\n  ]\n}'
    const parts = [header]
    let bytes = Buffer.byteLength(header) + Buffer.byteLength(footer)
    for (const { id, version } of refs) {
      const n = this.read(id, undefined, project)
      if (n.version !== version) throw Error('Auswahl wurde geändert.')
      const { title, body, summary, tags, scope, source, links } = n
      const item = {
        id,
        title,
        body,
        summary,
        tags,
        scope,
        source,
        links: links.filter((k) => keep.has(k)),
      }
      const separator = parts.length === 1 ? '' : ',\n'
      const part = separator + JSON.stringify(item, null, 2).replace(/(^|\n)/g, '$1    ')
      bytes += Buffer.byteLength(part)
      if (bytes > maxBytes) throw Error('Über 5 MiB. Bitte Auswahl eingrenzen.')
      parts.push(part)
    }
    parts.push(footer)
    return safeExport(parts.join(''))
  }
  importFile(text: string, project?: Scope) {
    if (Buffer.byteLength(text) > maxBytes) throw Error('Maximal 5 MiB.')
    const { items } = fileSchema.parse(JSON.parse(text))
    const ids = new Map(items.map((n) => [n.id, randomUUID()]))
    if (ids.size !== items.length) throw Error('Doppelte Kennung.')
    for (const { title, body, summary, source, tags } of items)
      if (![title, body, summary, source, ...tags].every(clearText))
        throw Error('„' + plain(title) + '“ enthält unsichtbare Steuerzeichen. Nichts importiert.')
    return this.atomic(() => {
      for (const n of items) {
        const links = n.links.map((id) => {
          const next = ids.get(id)
          if (!next || id === n.id) throw Error('Ungültiger Verweis in der Datei.')
          return next
        })
        const { id, ...rest } = n
        const stored = this.store(ids.get(id)!, 1, {
          ...rest,
          links,
          scope: n.scope === 'Entscheidung' || n.scope === 'Präferenzen' ? n.scope : 'Projekt',
          owner: '',
          archived: false,
          visible: false,
          grants: [],
        })
        if (typeof project === 'string' && this.scope)
          this.scope.assign('Wissen', stored.id, project)
      }
      return items.length
    })
  }
  edit(input: unknown, project?: Scope) {
    const op = editNote.parse(input)
    return this.atomic(() => {
      const id = op.base?.id ?? randomUUID()
      if (op.base && this.read(id).version !== op.base.version)
        throw Error('Veraltete Version. Erneut öffnen.')
      if (op.base && project !== undefined && this.scope && !this.scope.noteWritable(id, project))
        throw Error('Wissen ist in diesem Projekt schreibgeschützt.')
      if (op.type === 'delete') {
        for (const row of this.db
          .prepare(
            "SELECT id FROM notes WHERE EXISTS(SELECT 1 FROM json_each(meta,'$.links') WHERE value=?)",
          )
          .all(id)) {
          const linked = String(row.id)
          if (project !== undefined && this.scope && !this.scope.noteWritable(linked, project))
            continue
          const n = this.read(linked)
          this.store(n.id, n.version + 1, { ...fields(n), links: n.links.filter((k) => k !== id) })
        }
        this.db.prepare('DELETE FROM note_index WHERE id=?').run(id)
        this.db.prepare("DELETE FROM project_items WHERE kind='Wissen' AND item=?").run(id)
        this.db.prepare('DELETE FROM notes WHERE id=?').run(id)
        return null
      }
      if (op.form.archived) {
        op.form.grants = []
        op.form.visible = false
      }
      const form = op.form,
        team = this.roster.list()
      const owners =
        form.scope === 'Agent'
          ? team.agents
          : form.scope === 'Position'
            ? team.positions
            : form.scope === 'Organisation'
              ? team.units
              : null
      if (owners ? !owners.some((o) => o.id === form.owner) : !!form.owner)
        throw Error('Bereich zuordnen.')
      for (const grant of form.grants)
        if (!team.agents.some((a) => a.id === grant && inScope(form, a, team)))
          throw Error('Freigabe passt nicht zum Bereich.')
      for (const target of form.links)
        if (
          target === id ||
          !this.db.prepare('SELECT 1 FROM notes WHERE id=?').get(target) ||
          (project !== undefined && this.scope && !this.scope.noteVisible(target, project))
        )
          throw Error('Ungültiger Querverweis.')
      const saved = this.store(id, (op.base?.version ?? 0) + 1, form)
      if (!op.base && typeof project === 'string' && this.scope)
        this.scope.assign('Wissen', saved.id, project)
      return saved
    })
  }
}
