import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { editNote, lookup, inScope, type Note, type Index, type Entry } from '../shared/memory'
import type { Roster } from './roster'

export class Memory {
  constructor(
    private db: DatabaseSync,
    private roster: Roster,
  ) {
    db.exec(`
   CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,version INTEGER NOT NULL,updated INTEGER NOT NULL,archived INTEGER NOT NULL,meta TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS revisions(id TEXT REFERENCES notes(id) ON DELETE CASCADE,version INTEGER,updated INTEGER,content TEXT NOT NULL,PRIMARY KEY(id,version));
   CREATE VIRTUAL TABLE IF NOT EXISTS note_index USING fts5(id UNINDEXED,title,body,summary,source,tags,tokenize='unicode61 remove_diacritics 2');
  `)
  }
  list(input: unknown = {}): Index[] {
    const { query, archived } = lookup.parse(input)
    const words = query.match(/[\p{L}\p{N}]+/gu) ?? []
    const sql = words.length
      ? 'SELECT n.meta FROM note_index f JOIN notes n ON n.id=f.id WHERE n.archived=? AND note_index MATCH ? ORDER BY rank,n.updated DESC'
      : 'SELECT meta FROM notes WHERE archived=? ORDER BY updated DESC,rowid DESC'
    return this.db
      .prepare(sql)
      .all(
        Number(archived),
        ...(words.length ? [words.map((w) => '"' + w + '"*').join(' AND ')] : []),
      )
      .map((r) => JSON.parse(String(r.meta)))
  }
  read(id: string, version?: number): Note {
    const row = this.db
      .prepare(
        'SELECT * FROM revisions WHERE id=? AND version=COALESCE(?,(SELECT version FROM notes WHERE id=?))',
      )
      .get(id, version ?? null, id)
    if (!row) throw Error('Eintrag nicht mehr verfügbar.')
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
    this.db.prepare('DELETE FROM note_index WHERE id=?').run(id)
    this.db
      .prepare('INSERT INTO note_index VALUES(?,?,?,?,?,?)')
      .run(id, form.title, body, summary, source, form.tags.join(' '))
    return { ...form, id, version, updated }
  }
  edit(input: unknown) {
    const op = editNote.parse(input)
    return this.atomic(() => {
      const id = op.base?.id ?? randomUUID()
      if (op.base && this.read(id).version !== op.base.version)
        throw Error('Veraltete Version. Erneut öffnen.')
      if (op.type === 'delete') {
        this.db.prepare('DELETE FROM note_index WHERE id=?').run(id)
        this.db.prepare('DELETE FROM notes WHERE id=?').run(id)
        return null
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
        if (target === id || !this.db.prepare('SELECT 1 FROM notes WHERE id=?').get(target))
          throw Error('Ungültiger Querverweis.')
      return this.store(id, (op.base?.version ?? 0) + 1, form)
    })
  }
}
