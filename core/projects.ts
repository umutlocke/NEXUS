import type { DatabaseSync } from 'node:sqlite'
import { randomUUID, createHash } from 'node:crypto'
import {
  renameSync,
  writeFileSync,
  unlinkSync,
  chmodSync,
  lstatSync,
  realpathSync,
  openSync,
  closeSync,
  readSync,
  fstatSync,
  opendirSync,
} from 'node:fs'
import { join, parse, resolve } from 'node:path'
import {
  sensitiveName,
  type Project,
  type Entry,
  type Ref,
  type Source,
  type Change,
} from '../shared/project'

const limit = 256 * 1024
const valid = (part: string) =>
  part.length > 0 &&
  part.length <= 255 &&
  !/^[.]|[. ]$|[\\/:*?"<>|\x00-\x1f]|[\u202a-\u202e\u2066-\u2069]/u.test(part) &&
  !sensitiveName(part)
export class Projects {
  constructor(private db: DatabaseSync) {
    db.exec(
      'CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,root TEXT UNIQUE NOT NULL,identity TEXT NOT NULL)',
    )
    // J10: stabile Kennung aus dem gemeinsamen Projektmanifest, getrennt von der lokalen id.
    const columns = db
      .prepare('PRAGMA table_info(projects)')
      .all()
      .map((row) => String(row.name))
    if (!columns.includes('manifest')) db.exec('ALTER TABLE projects ADD COLUMN manifest TEXT')
    db.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS projects_manifest ON projects(manifest) WHERE manifest IS NOT NULL',
    )
  }
  /** Stabile Projektkennung aus einem bestätigten Manifest; bestehende lokale Zuordnungen bleiben. */
  stable(id: string): string | null {
    this.root(id)
    const row = this.db.prepare('SELECT manifest FROM projects WHERE id=?').get(id)
    return row && row.manifest ? String(row.manifest) : null
  }
  stableOwner(stableId: string): string | null {
    const row = this.db.prepare('SELECT id FROM projects WHERE manifest=?').get(stableId)
    return row ? String(row.id) : null
  }
  bindStable(id: string, stableId: string): void {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(stableId))
      throw Error('Ungültige Projektkennung.')
    this.root(id)
    const current = this.stable(id)
    if (current && current !== stableId) throw Error('Projekt hat bereits eine andere Kennung.')
    const owner = this.stableOwner(stableId)
    if (owner && owner !== id) throw Error('Kennung ist bereits einem anderen Projekt zugeordnet.')
    this.db.prepare('UPDATE projects SET manifest=? WHERE id=?').run(stableId, id)
  }
  private previous?: { key: string; version: string; text: string }
  private grants = new Set<string>()
  list(): Project[] {
    return this.db
      .prepare('SELECT id,root FROM projects ORDER BY rowid DESC')
      .all()
      .map((row) => ({
        id: String(row.id),
        root: String(row.root),
        writable: this.grants.has(String(row.id)),
      }))
  }
  private identity(root: string) {
    const s = lstatSync(root, { bigint: true })
    if (!s.isDirectory() || s.isSymbolicLink() || realpathSync.native(root) !== root)
      throw Error('Projektordner erneut auswählen.')
    return s.dev + '-' + s.ino
  }
  add(input: string) {
    if (lstatSync(input).isSymbolicLink()) throw Error('Bitte den Originalordner auswählen.')
    const root = realpathSync.native(resolve(input))
    if (parse(root).root === root || root.startsWith('\\\\'))
      throw Error('Lokalen Projektunterordner wählen.')
    const identity = this.identity(root)
    this.db
      .prepare('INSERT OR IGNORE INTO projects(id,root,identity) VALUES(?,?,?)')
      .run(randomUUID(), root, identity)
    const list = this.list()
    const selected = list.find((p) => p.root === root)!
    this.resolve({ id: selected.id, path: '' })
    return [selected, ...list.filter((p) => p.id !== selected.id)]
  }
  forget(id: string) {
    this.previous = undefined
    this.grants.delete(id)
    this.db.prepare('DELETE FROM projects WHERE id=?').run(id)
    return this.list()
  }
  root(id: string) {
    return this.resolve({ id, path: '' })
  }
  private resolve({ id, path }: Ref) {
    const row = this.db.prepare('SELECT * FROM projects WHERE id=?').get(id)
    if (!row || this.identity(String(row.root)) !== row.identity)
      throw Error('Projekt entfernt oder ersetzt. Eintrag vergessen und neu öffnen.')
    let target = String(row.root)
    for (const part of path === '' ? [] : path.split('/')) {
      if (!valid(part)) throw Error('Pfad nicht zugelassen.')
      target = join(target, part)
      const s = lstatSync(target)
      if (
        s.isSymbolicLink() ||
        (!s.isDirectory() && (!s.isFile() || s.nlink !== 1)) ||
        realpathSync.native(target) !== target
      )
        throw Error('Verknüpfungen und Sonderdateien gesperrt.')
    }
    return target
  }
  entries(ref: Ref) {
    const dir = opendirSync(this.resolve(ref))
    const rows: Entry[] = []
    try {
      for (let item; (item = dir.readSync());) {
        if (!valid(item.name) || (!item.isDirectory() && !item.isFile())) continue
        if (rows.length === 2000) throw Error('Mehr als 2000 Einträge. Kleineren Ordner öffnen.')
        rows.push({ name: item.name, folder: item.isDirectory() })
      }
    } finally {
      dir.closeSync()
    }
    return rows.sort(
      (a, b) =>
        Number(b.folder) - Number(a.folder) ||
        a.name.localeCompare(b.name, 'de', { numeric: true }),
    )
  }
  permit(id: string, confirm: (root: string) => boolean) {
    if (this.grants.has(id)) this.grants.delete(id)
    else if (confirm(this.resolve({ id, path: '' }))) this.grants.add(id)
    return this.list()
  }
  requireWrite(id: string) {
    this.root(id)
    if (!this.grants.has(id))
      throw Error('Projekt ist schreibgeschützt. Editor und Git-Schreiben zuerst freischalten.')
  }
  private check(id: string) {
    this.requireWrite(id)
  }
  create(ref: Ref) {
    this.check(ref.id)
    if (!ref.path.split('/').every(valid)) throw Error('Pfad nicht zugelassen.')
    const parts = ref.path.split('/')
    const name = parts.pop()!
    const parent = this.resolve({ id: ref.id, path: parts.join('/') })
    writeFileSync(join(parent, name), '', { flag: 'wx', mode: 0o600 })
    return this.source(ref)
  }
  write(change: Change) {
    this.check(change.id)
    const original = this.source(change)
    if (original.version !== change.version)
      throw Error('Datei extern geändert. Entwurf sichern und Datei neu laden.')
    const target = this.resolve(change)
    const text = change.text ?? (original.undo ? this.previous?.text : undefined)
    if (
      text === undefined ||
      text.includes('\0') ||
      Buffer.byteLength(text) > limit ||
      Buffer.from(text).toString() !== text
    )
      throw Error('Kein gültiger Text oder kein vorheriger Stand.')
    if (text === original.text) return original
    const stat = lstatSync(target)
    if (stat.mode & 0o7000) throw Error('Datei hat besondere Rechte und bleibt gesperrt.')
    const mode = stat.mode & 0o777
    if (!(mode & 0o222)) throw Error('Datei ist schreibgeschützt.')
    const tmp = join(target, '..', '.nexus-' + randomUUID())
    const fd = openSync(tmp, 'wx', 0o600)
    try {
      try {
        writeFileSync(fd, text)
      } finally {
        closeSync(fd)
      }
      chmodSync(tmp, mode)
      if (this.source(change).version !== original.version)
        throw Error('Datei zwischenzeitlich geändert.')
      renameSync(tmp, target)
    } catch (e) {
      try {
        unlinkSync(tmp)
      } catch {}
      throw e
    }
    this.previous =
      change.text === undefined
        ? undefined
        : {
            key: target,
            version: createHash('sha256').update(text).digest('hex'),
            text: original.text,
          }
    return this.source(change)
  }
  source(ref: Ref): Source {
    const target = this.resolve(ref)
    if (!ref.path || !lstatSync(target).isFile()) throw Error('Datei auswählen.')
    const fd = openSync(target, 'r')
    try {
      const s = fstatSync(fd, { bigint: true })
      const check = lstatSync(this.resolve(ref), { bigint: true })
      if (
        !s.isFile() ||
        s.nlink !== 1n ||
        s.ino !== check.ino ||
        s.dev !== check.dev ||
        s.size > limit
      )
        throw Error('Nur einzelne Textdateien bis 256 KiB.')
      const data = Buffer.alloc(Number(s.size))
      if (
        readSync(fd, data, 0, data.length, 0) !== data.length ||
        fstatSync(fd).size !== data.length
      )
        throw Error('Datei erneut öffnen.')
      if (data.includes(0)) throw Error('Keine Textdatei.')
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
      const version = createHash('sha256').update(data).digest('hex')
      return {
        text,
        version,
        undo: this.previous?.key === target && this.previous.version === version,
      }
    } finally {
      closeSync(fd)
    }
  }
}
