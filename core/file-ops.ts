import { createHash, randomUUID } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  rmdirSync,
  unlinkSync,
  utimesSync,
  writeSync,
  type Stats,
} from 'node:fs'
import { join } from 'node:path'
import { sensitiveName } from '../shared/project'
import {
  fileCancelInput,
  fileCopyInput,
  fileCreateInput,
  fileDeleteInput,
  fileDuplicateInput,
  fileHistoryInput,
  fileListInput,
  fileMoveInput,
  filePreviewInput,
  fileRevealInput,
  fileUndoInput,
  fileOpRecord,
  type FileAction,
  type FileEntry,
  type FileHistoryInput,
  type FileKind,
  type FileListing,
  type FileListInput,
  type FileOperationResult,
  type FileOpRecord,
  type FilePreview,
  type FilePreviewInput,
  type FilePreviewItem,
} from '../shared/file-ops'
import type { Projects } from './projects'

const MAX_ENTRIES = 5000
const MAX_BYTES = 512 * 1024 * 1024
const MAX_DEPTH = 50
const MAX_HISTORY = 50

const validName = (part: string) =>
  part.length > 0 &&
  part.length <= 255 &&
  !/^[.]|[. ]$|[\\/:*?"<>|\x00-\x1f]|[\u202a-\u202e\u2066-\u2069]/u.test(part) &&
  !sensitiveName(part)

type EntryInfo = {
  rel: string
  abs: string
  kind: FileKind
  stat: Stats
  version: string
}

type TreeNode = { rel: string; abs: string; kind: FileKind; stat: Stats }

type StoredItem = {
  path: string
  target?: string
  backup?: string
  kind: FileKind
  mode: number
  afterVersion?: string
}

type StoredOperation = {
  id: string
  action: FileAction
  time: number
  undone: boolean
  label: string
  paths: string[]
  target?: string
  kind?: FileKind
  items: StoredItem[]
}

type JournalFile = { version: 1; ops: StoredOperation[] }

type Planned = {
  preview: FilePreview
  sourceVersion?: string
  target?: string
  kind?: FileKind
  items: StoredItem[]
  tree?: TreeNode[]
}

const emptyPreview = (
  action: FileAction,
  reason: string,
  warnings: string[] = [],
): FilePreview => ({
  action,
  token: '0'.repeat(64),
  items: [],
  totalFiles: 0,
  totalBytes: 0,
  warnings,
  blocked: true,
  reason,
  requiresConfirm: false,
})

const previewItemCount = (items: FilePreviewItem[]) =>
  items.filter((item) => item.action !== 'create')
const isExtensive = (
  action: FileAction,
  kind: FileKind | undefined,
  items: FilePreviewItem[],
  bytes: number,
) =>
  action === 'delete' ||
  kind === 'folder' ||
  previewItemCount(items).length > 5 ||
  bytes > 1024 * 1024

function fsError(error: unknown): Error {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES')
    return Error('Datei oder Ordner ist gesperrt oder wird verwendet.')
  if (code === 'ENOSPC') return Error('Nicht genügend Speicherplatz.')
  if (code === 'ENOENT') return Error('Datei oder Ordner nicht gefunden.')
  return error instanceof Error ? error : Error('Dateioperation fehlgeschlagen.')
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** User-triggered file and folder operations inside a project. No agent access. */
export class FileOps {
  private controllers = new Map<string, AbortController>()

  constructor(
    private projects: Projects,
    private root: string,
    private showItemInFolder?: (absolutePath: string) => void,
  ) {
    mkdirSync(root, { recursive: true, mode: 0o700 })
  }

  private journalDir(project: string) {
    const clean = project.toLowerCase()
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(clean))
      throw Error('Ungültiges Projekt.')
    const dir = join(this.root, clean)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    return dir
  }

  private readOps(project: string): StoredOperation[] {
    try {
      const raw = JSON.parse(readFileSync(join(this.journalDir(project), 'journal.json'), 'utf8'))
      if (!raw || raw.version !== 1 || !Array.isArray(raw.ops)) return []
      return raw.ops.filter(
        (op: StoredOperation) =>
          op &&
          typeof op.id === 'string' &&
          typeof op.action === 'string' &&
          typeof op.label === 'string' &&
          typeof op.undone === 'boolean' &&
          Array.isArray(op.paths) &&
          Array.isArray(op.items) &&
          op.items.every(
            (item: StoredItem) =>
              item && typeof item.path === 'string' && typeof item.mode === 'number',
          ),
      )
    } catch {
      return []
    }
  }

  private writeOps(project: string, ops: StoredOperation[]) {
    const dir = this.journalDir(project)
    const target = join(dir, 'journal.json')
    const temp = target + '.' + randomUUID() + '.tmp'
    const text = JSON.stringify({ version: 1, ops } satisfies JournalFile)
    const fd = openSync(temp, 'wx', 0o600)
    try {
      try {
        writeSync(fd, text, 0, 'utf8')
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
      renameSync(temp, target)
    } catch (error) {
      try {
        rmSync(temp, { force: true })
      } catch {}
      throw error
    }
    try {
      const handle = openSync(dir, 'r')
      try {
        fsyncSync(handle)
      } finally {
        closeSync(handle)
      }
    } catch {}
  }

  private append(project: string, op: StoredOperation) {
    const ops = [op, ...this.readOps(project)]
    while (ops.length > MAX_HISTORY) {
      const dropped = ops.pop()!
      if (dropped.action === 'delete' && !dropped.undone) {
        try {
          rmSync(join(this.journalDir(project), 'backups', dropped.id), {
            recursive: true,
            force: true,
          })
        } catch {}
      }
    }
    this.writeOps(project, ops)
  }

  private relative(path: string, allowEmpty = false): string {
    if (
      typeof path !== 'string' ||
      path.length > 2048 ||
      path.startsWith('/') ||
      path.includes('\\') ||
      /[\x00-\x1f]/.test(path) ||
      path.endsWith('/') ||
      path.includes('//')
    )
      throw Error('Pfad nicht zugelassen.')
    if (path === '') {
      if (allowEmpty) return ''
      throw Error('Datei oder Ordner auswählen.')
    }
    if (!path.split('/').every(validName)) throw Error('Pfad nicht zugelassen.')
    return path
  }

  private locate(base: string, rel: string, allowRoot = false): string {
    if (!rel) {
      if (allowRoot) return base
      throw Error('Datei oder Ordner auswählen.')
    }
    let target = base
    for (const part of rel.split('/')) {
      if (!validName(part)) throw Error('Pfad nicht zugelassen.')
      target = join(target, part)
      let stat: Stats
      try {
        stat = lstatSync(target)
      } catch (error) {
        throw fsError(error)
      }
      if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile()))
        throw Error('Verknüpfungen und Sonderdateien gesperrt.')
      if (stat.isFile() && stat.nlink !== 1)
        throw Error('Verknüpfungen und Sonderdateien gesperrt.')
      if (realpathSync.native(target) !== target)
        throw Error('Verknüpfungen und Sonderdateien gesperrt.')
    }
    return target
  }

  private parent(base: string, rel: string): string {
    const parts = rel.split('/')
    const name = parts.pop()!
    if (!name || !validName(name)) throw Error('Pfad nicht zugelassen.')
    const parentRel = parts.join('/')
    const parent = parentRel ? this.locate(base, parentRel) : base
    let stat: Stats
    try {
      stat = lstatSync(parent)
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error('Zielordner nicht verfügbar.')
      if (stat.mode & 0o7000 || !(stat.mode & 0o222))
        throw Error('Zielordner ist schreibgeschützt.')
      if (realpathSync.native(parent) !== parent)
        throw Error('Verknüpfungen und Sonderdateien gesperrt.')
    } catch (error) {
      throw fsError(error)
    }
    return join(parent, name)
  }

  private ensureFree(target: string) {
    try {
      lstatSync(target)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw fsError(error)
    }
    throw Error('Name existiert bereits. Anderen Namen wählen.')
  }

  private hashFile(abs: string): string {
    const fd = openSync(abs, 'r')
    try {
      const hash = createHash('sha256')
      const buffer = Buffer.alloc(65536)
      let total = 0
      for (let count; (count = readSync(fd, buffer, 0, buffer.length, null)) > 0;) {
        total += count
        if (total > MAX_BYTES) throw Error('Datei ist zu groß für eine Dateioperation.')
        hash.update(buffer.subarray(0, count))
      }
      return hash.digest('hex')
    } finally {
      closeSync(fd)
    }
  }

  private treeMeta(abs: string): string {
    const hash = createHash('sha256')
    const walk = (dir: string, rel: string, depth: number) => {
      if (depth > MAX_DEPTH) throw Error('Ordnerstruktur zu tief.')
      const names = readdirSync(dir).sort()
      for (const name of names) {
        const child = join(dir, name)
        const childRel = rel + '/' + name
        let stat: Stats
        try {
          stat = lstatSync(child)
        } catch {
          continue
        }
        const type = stat.isDirectory()
          ? 'd'
          : stat.isFile()
            ? 'f'
            : stat.isSymbolicLink()
              ? 'l'
              : 'o'
        hash.update(
          `${childRel}\0${type}\0${stat.size}\0${Math.floor(stat.mtimeMs)}\0${stat.mode & 0o777}\n`,
        )
        if (type === 'd') walk(child, childRel, depth + 1)
      }
    }
    walk(abs, '', 0)
    return hash.digest('hex')
  }

  private versionFor(abs: string, stat: Stats): string {
    return stat.isDirectory() ? this.treeMeta(abs) : this.hashFile(abs)
  }

  private info(base: string, rel: string): EntryInfo {
    const abs = this.locate(base, rel)
    const stat = lstatSync(abs)
    if (stat.mode & 0o7000) throw Error('Besondere Dateirechte sind gesperrt.')
    if (rel === '') throw Error('Datei oder Ordner auswählen.')
    return {
      rel,
      abs,
      kind: stat.isDirectory() ? 'folder' : 'file',
      stat,
      version: this.versionFor(abs, stat),
    }
  }

  private collect(base: string, rel: string, info: EntryInfo): TreeNode[] {
    const items: TreeNode[] = []
    let bytes = 0
    const push = (nodeRel: string, abs: string, stat: Stats, kind: FileKind) => {
      if (stat.mode & 0o7000) throw Error('Besondere Dateirechte sind gesperrt.')
      items.push({ rel: nodeRel, abs, kind, stat })
      if (items.length > MAX_ENTRIES) throw Error('Zu viele Einträge für eine Dateioperation.')
      if (kind === 'file') {
        bytes += stat.size
        if (bytes > MAX_BYTES) throw Error('Zu große Datenmenge für eine Dateioperation.')
      }
    }
    const walk = (dir: string, relDir: string, depth: number) => {
      if (depth > MAX_DEPTH) throw Error('Ordnerstruktur zu tief.')
      let names: string[] = []
      try {
        names = readdirSync(dir).sort()
      } catch (error) {
        throw fsError(error)
      }
      for (const name of names) {
        if (!validName(name))
          throw Error('Ordner enthält geschützte, ausgeblendete oder sensible Einträge.')
        const childRel = relDir ? relDir + '/' + name : name
        const childAbs = join(dir, name)
        let stat: Stats
        try {
          stat = lstatSync(childAbs)
        } catch (error) {
          throw fsError(error)
        }
        if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile()))
          throw Error('Verknüpfungen und Sonderdateien gesperrt.')
        if (stat.isFile() && stat.nlink !== 1)
          throw Error('Verknüpfungen und Sonderdateien gesperrt.')
        if (realpathSync.native(childAbs) !== childAbs)
          throw Error('Verknüpfungen und Sonderdateien gesperrt.')
        const kind: FileKind = stat.isDirectory() ? 'folder' : 'file'
        push(childRel, childAbs, stat, kind)
        if (kind === 'folder') walk(childAbs, childRel, depth + 1)
      }
    }
    push(rel, info.abs, info.stat, info.kind)
    if (info.kind === 'folder') walk(info.abs, rel, 0)
    return items
  }

  private ensureWritableRoot(info: EntryInfo, verb: string) {
    if (info.stat.mode & 0o7000) throw Error('Besondere Dateirechte sind gesperrt.')
    if (!(info.stat.mode & 0o222))
      throw Error(
        info.kind === 'folder'
          ? `Ordner ist schreibgeschützt und kann nicht ${verb} werden.`
          : `Datei ist schreibgeschützt und kann nicht ${verb} werden.`,
      )
  }

  private ensureDeletable(nodes: TreeNode[]) {
    for (const node of nodes) {
      if (node.stat.mode & 0o7000) throw Error('Besondere Dateirechte sind gesperrt.')
      if (!(node.stat.mode & 0o222))
        throw Error(
          node.kind === 'folder'
            ? 'Ordner ist schreibgeschützt und kann nicht gelöscht werden.'
            : 'Datei ist schreibgeschützt und kann nicht gelöscht werden.',
        )
    }
  }

  private stateToken(base: string, data: unknown) {
    return createHash('sha256')
      .update(JSON.stringify({ base, ...(data as object) }))
      .digest('hex')
  }

  private duplicateTarget(base: string, sourceRel: string, kind: FileKind) {
    const parts = sourceRel.split('/')
    const name = parts.pop()!
    const parentRel = parts.join('/')
    const parentAbs = parentRel ? this.locate(base, parentRel) : base
    const dot = kind === 'file' ? name.lastIndexOf('.') : -1
    const stem = dot > 0 ? name.slice(0, dot) : name
    const ext = dot > 0 ? name.slice(dot) : ''
    for (let i = 1; i <= 200; i++) {
      const candidate = `${stem} (Kopie${i === 1 ? '' : ' ' + i})${ext}`.slice(0, 255)
      if (!validName(candidate)) continue
      const target = join(parentAbs, candidate)
      try {
        lstatSync(target)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          return { rel: parentRel ? parentRel + '/' + candidate : candidate, abs: target }
        throw fsError(error)
      }
    }
    throw Error('Kein freier Name für die Kopie gefunden.')
  }

  private plan(base: string, input: FilePreviewInput): Planned {
    if (input.action === 'create') {
      const rel = this.relative(input.path)
      const target = this.parent(base, rel)
      this.ensureFree(target)
      const previewItem: FilePreviewItem = {
        path: rel,
        kind: input.kind,
        action: 'create',
        size: 0,
        locked: false,
        exists: false,
      }
      const preview: FilePreview = {
        action: 'create',
        token: this.stateToken(base, {
          action: 'create',
          path: rel,
          kind: input.kind,
          exists: false,
        }),
        items: [previewItem],
        totalFiles: input.kind === 'file' ? 1 : 0,
        totalBytes: 0,
        warnings: [],
        blocked: false,
        reason: '',
        requiresConfirm: false,
      }
      return {
        preview,
        target: rel,
        kind: input.kind,
        items: [{ path: rel, kind: input.kind, mode: input.kind === 'file' ? 0o600 : 0o700 }],
      }
    }
    if (input.action === 'delete') {
      const paths = input.paths.map((path) => this.relative(path))
      const plans = paths.map((rel) => {
        const info = this.info(base, rel)
        const tree = this.collect(base, rel, info)
        this.ensureDeletable(tree)
        return { rel, info, tree }
      })
      const items: FilePreviewItem[] = []
      let bytes = 0
      let files = 0
      const stored: StoredItem[] = []
      let index = 0
      for (const { rel, info, tree } of plans) {
        for (const node of tree) {
          items.push({
            path: node.rel,
            kind: node.kind,
            action: 'delete',
            size: node.kind === 'file' ? node.stat.size : 0,
            locked: !(node.stat.mode & 0o222),
            exists: true,
          })
          if (node.kind === 'file') {
            files++
            bytes += node.stat.size
          }
        }
        stored.push({
          path: rel,
          backup: String(index++),
          kind: info.kind,
          mode: info.stat.mode & 0o777,
          afterVersion: info.version,
        })
      }
      const sorted = [...paths].sort()
      const preview: FilePreview = {
        action: 'delete',
        token: this.stateToken(base, {
          action: 'delete',
          paths: sorted,
          versions: sorted.map((rel) => {
            const found = plans.find((entry) => entry.rel === rel)!
            return [rel, found.info.version]
          }),
        }),
        items,
        totalFiles: files,
        totalBytes: bytes,
        warnings: [
          'Gelöschte Einträge liegen wiederherstellbar im NEXUS-Dateijournal.',
          'Es wird nichts überschrieben. Der Papierkorb des Systems wird nicht verändert.',
        ],
        blocked: false,
        reason: '',
        requiresConfirm: true,
      }
      return { preview, items: stored, tree: plans.flatMap((entry) => entry.tree) }
    }
    if (input.action === 'duplicate') {
      const from = this.relative(input.path)
      const info = this.info(base, from)
      const tree = this.collect(base, from, info)
      const target = this.duplicateTarget(base, from, info.kind)
      const items = this.planItems(tree, from, target.rel, 'duplicate')
      const bytes = tree.reduce((sum, node) => sum + (node.kind === 'file' ? node.stat.size : 0), 0)
      const files = tree.filter((node) => node.kind === 'file').length
      const extensive = isExtensive('duplicate', info.kind, items, bytes)
      const preview: FilePreview = {
        action: 'duplicate',
        token: this.stateToken(base, {
          action: 'duplicate',
          path: from,
          target: target.rel,
          fromVersion: info.version,
          toExists: false,
        }),
        items,
        totalFiles: files,
        totalBytes: bytes,
        warnings:
          info.kind === 'folder'
            ? ['Ordner wird mit allen sichtbaren Einträgen kopiert. Dateirechte bleiben erhalten.']
            : [],
        blocked: false,
        reason: '',
        requiresConfirm: extensive,
      }
      return {
        preview,
        sourceVersion: info.version,
        target: target.rel,
        kind: info.kind,
        items: [
          {
            path: from,
            target: target.rel,
            kind: info.kind,
            mode: info.stat.mode & 0o777,
            afterVersion: info.version,
          },
        ],
        tree,
      }
    }
    const from = this.relative(input.from)
    const to = this.relative(input.to)
    if (from === to) throw Error('Quelle und Ziel sind gleich.')
    if (to.startsWith(from + '/'))
      throw Error('Ordner kann nicht in sich selbst kopiert oder verschoben werden.')
    const info = this.info(base, from)
    if (input.action === 'move') this.ensureWritableRoot(info, 'verschoben')
    const tree = this.collect(base, from, info)
    const target = this.parent(base, to)
    this.ensureFree(target)
    const action = input.action
    const items = this.planItems(tree, from, to, action)
    const bytes = tree.reduce((sum, node) => sum + (node.kind === 'file' ? node.stat.size : 0), 0)
    const files = tree.filter((node) => node.kind === 'file').length
    const extensive = isExtensive(action, info.kind, items, bytes)
    const preview: FilePreview = {
      action,
      token: this.stateToken(base, {
        action,
        from,
        to,
        fromVersion: info.version,
        toExists: false,
      }),
      items,
      totalFiles: files,
      totalBytes: bytes,
      warnings:
        info.kind === 'folder'
          ? [
              action === 'move'
                ? 'Ordner wird mit allen sichtbaren Einträgen verschoben.'
                : 'Ordner wird mit allen sichtbaren Einträgen kopiert. Dateirechte bleiben erhalten.',
            ]
          : [],
      blocked: false,
      reason: '',
      requiresConfirm: extensive,
    }
    return {
      preview,
      sourceVersion: info.version,
      target: to,
      kind: info.kind,
      items: [
        {
          path: from,
          target: to,
          kind: info.kind,
          mode: info.stat.mode & 0o777,
          afterVersion: info.version,
        },
      ],
      tree,
    }
  }

  private planItems(
    tree: TreeNode[],
    from: string,
    to: string,
    action: FileAction,
  ): FilePreviewItem[] {
    return tree.map((node) => {
      const suffix = node.rel === from ? '' : node.rel.slice(from.length + 1)
      return {
        path: node.rel,
        target: suffix ? to + '/' + suffix : to,
        kind: node.kind,
        action,
        size: node.kind === 'file' ? node.stat.size : 0,
        locked: !(node.stat.mode & 0o222),
        exists: false,
      }
    })
  }

  async preview(input: FilePreviewInput): Promise<FilePreview> {
    const data = filePreviewInput.parse(input)
    let base: string
    try {
      base = this.projects.root(data.id)
    } catch (error) {
      return emptyPreview(data.action, message(error))
    }
    try {
      return this.plan(base, data).preview
    } catch (error) {
      return emptyPreview(data.action, message(error))
    }
  }

  async list(input: FileListInput): Promise<FileListing> {
    const data = fileListInput.parse(input)
    const base = this.projects.root(data.id)
    const rel = this.relative(data.path, true)
    const dir = rel ? this.locate(base, rel, true) : base
    let stat: Stats
    try {
      stat = lstatSync(dir)
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error('Ordner auswählen.')
    } catch (error) {
      throw fsError(error)
    }
    let writable = false
    try {
      this.projects.requireWrite(data.id)
      writable = true
    } catch {}
    let names: string[] = []
    try {
      names = readdirSync(dir).sort()
    } catch (error) {
      throw fsError(error)
    }
    const entries: FileEntry[] = []
    let truncated = false
    for (const name of names) {
      if (!validName(name)) continue
      if (entries.length >= 2000) {
        truncated = true
        break
      }
      const abs = join(dir, name)
      let child: Stats
      try {
        child = lstatSync(abs)
      } catch {
        continue
      }
      if (child.isSymbolicLink() || (!child.isDirectory() && !child.isFile())) continue
      if (child.isFile() && child.nlink !== 1) continue
      if (child.mode & 0o7000) continue
      try {
        if (realpathSync.native(abs) !== abs) continue
        const version = this.versionFor(abs, child)
        const childRel = rel ? rel + '/' + name : name
        const readonly = !(child.mode & 0o222)
        entries.push({
          name,
          path: childRel,
          folder: child.isDirectory(),
          size: child.isDirectory() ? 0 : child.size,
          modified: Math.floor(child.mtimeMs),
          readonly,
          locked: readonly,
          version,
        })
      } catch {
        continue
      }
    }
    entries.sort(
      (a, b) =>
        Number(b.folder) - Number(a.folder) ||
        a.name.localeCompare(b.name, 'de', { numeric: true }),
    )
    return { path: rel, writable, entries, truncated }
  }

  private async step(signal: AbortSignal) {
    if (signal.aborted) throw Error('Dateioperation abgebrochen.')
    await new Promise<void>((resolve) => setImmediate(resolve))
    if (signal.aborted) throw Error('Dateioperation abgebrochen.')
  }

  private async withAbort<T>(id: string, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (this.controllers.has(id))
      throw Error('Es läuft bereits eine Dateioperation für dieses Projekt.')
    const controller = new AbortController()
    this.controllers.set(id, controller)
    try {
      return await fn(controller.signal)
    } finally {
      this.controllers.delete(id)
    }
  }

  private modeInfo(target: string) {
    const stat = lstatSync(target)
    return {
      kind: stat.isDirectory() ? ('folder' as const) : ('file' as const),
      mode: stat.mode & 0o777,
    }
  }

  private result(op: StoredOperation): FileOperationResult {
    return {
      opId: op.id,
      action: op.action,
      paths: op.paths,
      ...(op.target ? { target: op.target } : {}),
      message: 'Ausgeführt.',
    }
  }

  async create(input: { id: string; path: string; kind: FileKind }): Promise<FileOperationResult> {
    const data = fileCreateInput.parse(input)
    return this.withAbort(data.id, async (signal) => {
      const base = this.projects.root(data.id)
      this.projects.requireWrite(data.id)
      const planned = this.plan(base, {
        id: data.id,
        action: 'create',
        path: data.path,
        kind: data.kind,
      })
      await this.step(signal)
      const target = this.parent(base, planned.target!)
      this.ensureFree(target)
      const opId = randomUUID()
      let version: string
      try {
        if (data.kind === 'file') {
          const fd = openSync(target, 'wx', 0o600)
          closeSync(fd)
        } else {
          mkdirSync(target, { mode: 0o700 })
        }
        version = this.versionFor(target, lstatSync(target))
      } catch (error) {
        throw fsError(error)
      }
      const op: StoredOperation = {
        id: opId,
        action: 'create',
        time: Date.now(),
        undone: false,
        label: (data.kind === 'folder' ? 'Ordner erstellt: ' : 'Datei erstellt: ') + planned.target,
        paths: [planned.target!],
        kind: data.kind,
        items: [
          {
            path: planned.target!,
            kind: data.kind,
            mode: this.modeInfo(target).mode,
            afterVersion: version,
          },
        ],
      }
      this.append(data.id, op)
      return this.result(op)
    })
  }

  private async copyTree(
    tree: TreeNode[],
    from: string,
    targetAbs: string,
    targetRel: string,
    signal: AbortSignal,
  ) {
    const created: string[] = []
    try {
      for (const node of tree) {
        await this.step(signal)
        const suffix = node.rel === from ? '' : node.rel.slice(from.length + 1)
        const abs = suffix ? join(targetAbs, ...suffix.split('/')) : targetAbs
        if (node.kind === 'folder') {
          mkdirSync(abs, { mode: 0o700 })
          created.push(abs)
        } else {
          copyFileSync(node.abs, abs, 1)
          created.push(abs)
          chmodSync(abs, node.stat.mode & 0o777)
          utimesSync(abs, node.stat.atime, new Date(Math.floor(node.stat.mtimeMs)))
        }
      }
      for (const node of [...tree].reverse()) {
        if (node.kind !== 'folder') continue
        const suffix = node.rel === from ? '' : node.rel.slice(from.length + 1)
        const abs = suffix ? join(targetAbs, ...suffix.split('/')) : targetAbs
        chmodSync(abs, node.stat.mode & 0o777)
        utimesSync(abs, node.stat.atime, new Date(Math.floor(node.stat.mtimeMs)))
      }
    } catch (error) {
      try {
        for (const abs of created.reverse()) {
          try {
            lstatSync(abs)
            rmSync(abs, { recursive: true, force: true })
          } catch {}
        }
      } catch {}
      throw error
    }
    void targetRel
  }

  async copy(input: {
    id: string
    from: string
    to: string
    expected?: string
    previewToken?: string
  }): Promise<FileOperationResult> {
    const data = fileCopyInput.parse(input)
    return this.withAbort(data.id, async (signal) => {
      const base = this.projects.root(data.id)
      this.projects.requireWrite(data.id)
      const planned = this.plan(base, { id: data.id, action: 'copy', from: data.from, to: data.to })
      if (planned.preview.blocked) throw Error(planned.preview.reason)
      if (
        (planned.preview.requiresConfirm || data.previewToken) &&
        data.previewToken !== planned.preview.token
      )
        throw Error('Vorschau fehlt oder ist veraltet. Dateioperation erneut prüfen.')
      if (data.expected && data.expected !== planned.sourceVersion)
        throw Error('Datei extern geändert. Dateiliste aktualisieren.')
      await this.step(signal)
      const target = this.parent(base, planned.target!)
      this.ensureFree(target)
      const info = this.info(base, this.relative(data.from))
      if (info.version !== planned.sourceVersion)
        throw Error('Datei extern geändert. Dateiliste aktualisieren.')
      const tree = planned.tree!
      try {
        await this.copyTree(tree, info.rel, target, planned.target!, signal)
      } catch (error) {
        throw (error as Error).message === 'Dateioperation abgebrochen.' ? error : fsError(error)
      }
      const post = this.modeInfo(target)
      const op: StoredOperation = {
        id: randomUUID(),
        action: 'copy',
        time: Date.now(),
        undone: false,
        label: `Kopiert: ${info.rel} → ${planned.target}`,
        paths: [info.rel],
        target: planned.target,
        kind: post.kind,
        items: [
          {
            path: info.rel,
            target: planned.target,
            kind: post.kind,
            mode: post.mode,
            afterVersion: this.versionFor(target, lstatSync(target)),
          },
        ],
      }
      this.append(data.id, op)
      return this.result(op)
    })
  }

  async duplicate(input: {
    id: string
    path: string
    expected?: string
    previewToken?: string
  }): Promise<FileOperationResult> {
    const data = fileDuplicateInput.parse(input)
    return this.withAbort(data.id, async (signal) => {
      const base = this.projects.root(data.id)
      this.projects.requireWrite(data.id)
      const planned = this.plan(base, { id: data.id, action: 'duplicate', path: data.path })
      if (planned.preview.blocked) throw Error(planned.preview.reason)
      if (planned.preview.requiresConfirm && data.previewToken !== planned.preview.token)
        throw Error('Vorschau fehlt oder ist veraltet. Dateioperation erneut prüfen.')
      if (data.previewToken && data.previewToken !== planned.preview.token)
        throw Error('Vorschau fehlt oder ist veraltet. Dateioperation erneut prüfen.')
      if (data.expected && data.expected !== planned.sourceVersion)
        throw Error('Datei extern geändert. Dateiliste aktualisieren.')
      await this.step(signal)
      const info = this.info(base, this.relative(data.path))
      if (info.version !== planned.sourceVersion)
        throw Error('Datei extern geändert. Dateiliste aktualisieren.')
      const target = this.parent(base, planned.target!)
      this.ensureFree(target)
      const tree = planned.tree!
      try {
        await this.copyTree(tree, info.rel, target, planned.target!, signal)
      } catch (error) {
        throw (error as Error).message === 'Dateioperation abgebrochen.' ? error : fsError(error)
      }
      const post = this.modeInfo(target)
      const op: StoredOperation = {
        id: randomUUID(),
        action: 'duplicate',
        time: Date.now(),
        undone: false,
        label: `Dupliziert: ${info.rel} → ${planned.target}`,
        paths: [info.rel],
        target: planned.target,
        kind: post.kind,
        items: [
          {
            path: info.rel,
            target: planned.target,
            kind: post.kind,
            mode: post.mode,
            afterVersion: this.versionFor(target, lstatSync(target)),
          },
        ],
      }
      this.append(data.id, op)
      return this.result(op)
    })
  }

  async move(input: {
    id: string
    from: string
    to: string
    expected?: string
    previewToken?: string
  }): Promise<FileOperationResult> {
    const data = fileMoveInput.parse(input)
    return this.withAbort(data.id, async (signal) => {
      const base = this.projects.root(data.id)
      this.projects.requireWrite(data.id)
      const planned = this.plan(base, { id: data.id, action: 'move', from: data.from, to: data.to })
      if (planned.preview.blocked) throw Error(planned.preview.reason)
      if (planned.preview.requiresConfirm && data.previewToken !== planned.preview.token)
        throw Error('Vorschau fehlt oder ist veraltet. Dateioperation erneut prüfen.')
      if (data.previewToken && data.previewToken !== planned.preview.token)
        throw Error('Vorschau fehlt oder ist veraltet. Dateioperation erneut prüfen.')
      if (data.expected && data.expected !== planned.sourceVersion)
        throw Error('Datei extern geändert. Dateiliste aktualisieren.')
      await this.step(signal)
      const info = this.info(base, this.relative(data.from))
      if (info.version !== planned.sourceVersion)
        throw Error('Datei extern geändert. Dateiliste aktualisieren.')
      const target = this.parent(base, planned.target!)
      this.ensureFree(target)
      try {
        renameSync(info.abs, target)
      } catch (error) {
        throw fsError(error)
      }
      const post = this.modeInfo(target)
      const op: StoredOperation = {
        id: randomUUID(),
        action: 'move',
        time: Date.now(),
        undone: false,
        label: `Verschoben: ${info.rel} → ${planned.target}`,
        paths: [info.rel],
        target: planned.target,
        kind: post.kind,
        items: [
          {
            path: info.rel,
            target: planned.target,
            kind: post.kind,
            mode: post.mode,
            afterVersion: this.versionFor(target, lstatSync(target)),
          },
        ],
      }
      this.append(data.id, op)
      return this.result(op)
    })
  }

  private async removeTreeSafe(abs: string, signal: AbortSignal, forceWritable = false) {
    await this.step(signal)
    const stat = lstatSync(abs)
    if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile()))
      throw Error('Verknüpfungen und Sonderdateien gesperrt.')
    if (stat.mode & 0o7000) throw Error('Besondere Dateirechte sind gesperrt.')
    if (stat.isFile()) {
      if (!(stat.mode & 0o222)) {
        if (!forceWritable) throw Error('Datei ist schreibgeschützt.')
        chmodSync(abs, (stat.mode & 0o777) | 0o200)
      }
      unlinkSync(abs)
      return
    }
    if (!(stat.mode & 0o222)) {
      if (!forceWritable) throw Error('Ordner ist schreibgeschützt.')
      chmodSync(abs, (stat.mode & 0o777) | 0o200)
    }
    for (const name of readdirSync(abs).sort()) {
      if (!validName(name)) throw Error('Ordner enthält geschützte Einträge.')
      const child = join(abs, name)
      const childStat = lstatSync(child)
      if (childStat.isSymbolicLink()) throw Error('Verknüpfungen und Sonderdateien gesperrt.')
      await this.removeTreeSafe(child, signal, forceWritable)
    }
    rmdirSync(abs)
  }

  async delete(input: {
    id: string
    paths: string[]
    expected?: { path: string; version: string }[]
    previewToken: string
    confirmed: true
  }): Promise<FileOperationResult> {
    const data = fileDeleteInput.parse(input)
    return this.withAbort(data.id, async (signal) => {
      const base = this.projects.root(data.id)
      this.projects.requireWrite(data.id)
      const planned = this.plan(base, { id: data.id, action: 'delete', paths: data.paths })
      if (planned.preview.blocked) throw Error(planned.preview.reason)
      if (planned.preview.token !== data.previewToken)
        throw Error('Vorschau veraltet oder Datei extern geändert. Dateioperation erneut prüfen.')
      for (const item of planned.items) {
        const expected = data.expected?.find((entry) => entry.path === item.path)
        if (expected && expected.version !== item.afterVersion)
          throw Error('Datei extern geändert. Dateiliste aktualisieren.')
      }
      if (data.expected) {
        const known = new Set(planned.items.map((item) => item.path))
        if (data.expected.some((entry) => !known.has(entry.path)))
          throw Error('Vorschau veraltet oder Datei extern geändert. Dateioperation erneut prüfen.')
      }
      await this.step(signal)
      const dir = this.journalDir(data.id)
      const opId = randomUUID()
      const backupRoot = join(dir, 'backups', opId)
      mkdirSync(backupRoot, { recursive: true, mode: 0o700 })
      const stored: StoredItem[] = []
      const removed: StoredItem[] = []
      try {
        for (const item of planned.items) {
          await this.step(signal)
          const info = this.info(base, item.path)
          if (item.afterVersion && info.version !== item.afterVersion)
            throw Error('Datei extern geändert. Dateiliste aktualisieren.')
          const backup = join(backupRoot, item.backup!)
          const tree =
            item.kind === 'folder'
              ? this.collect(base, item.path, info)
              : [{ rel: item.path, abs: info.abs, kind: info.kind, stat: info.stat }]
          await this.copyTree(tree, item.path, backup, item.backup!, signal)
          const backupStat = lstatSync(backup)
          const backupVersion = this.versionFor(
            backup,
            item.kind === 'folder' ? backupStat : backupStat,
          )
          if (backupVersion !== item.afterVersion)
            throw Error('Sicherung konnte nicht bestätigt werden. Nichts gelöscht.')
          stored.push(item)
        }
        for (let index = 0; index < planned.items.length; index++) {
          const item = planned.items[index]
          await this.step(signal)
          const abs = this.locate(base, item.path)
          await this.removeTreeSafe(abs, signal)
          removed.push(item)
        }
      } catch (error) {
        for (const item of planned.items) {
          const backup = join(backupRoot, item.backup!)
          if (!existsSync(backup)) continue
          try {
            const original = join(base, ...item.path.split('/'))
            if (existsSync(original))
              await this.removeTreeSafe(original, new AbortController().signal, true)
            const backupStat = lstatSync(backup)
            const info: EntryInfo = {
              rel: item.path,
              abs: backup,
              kind: item.kind,
              stat: backupStat,
              version: '',
            }
            const tree = this.collect(backup, item.path, info).map((node) => ({
              ...node,
              abs: backup + node.abs.slice(backup.length),
            }))
            await this.copyTree(tree, item.path, original, item.path, new AbortController().signal)
          } catch {}
        }
        try {
          rmSync(backupRoot, { recursive: true, force: true })
        } catch {}
        throw error
      }
      const op: StoredOperation = {
        id: opId,
        action: 'delete',
        time: Date.now(),
        undone: false,
        label: 'Gelöscht: ' + planned.items.map((item) => item.path).join(', '),
        paths: planned.items.map((item) => item.path),
        items: stored,
      }
      try {
        this.append(data.id, op)
      } catch (error) {
        for (const item of stored) {
          const backup = join(backupRoot, item.backup!)
          try {
            const original = join(base, ...item.path.split('/'))
            if (existsSync(original)) continue
            const backupStat = lstatSync(backup)
            const info: EntryInfo = {
              rel: item.path,
              abs: backup,
              kind: item.kind,
              stat: backupStat,
              version: '',
            }
            const tree = this.collect(backup, item.path, info).map((node) => ({
              ...node,
              abs: backup + node.abs.slice(backup.length),
            }))
            await this.copyTree(tree, item.path, original, item.path, new AbortController().signal)
          } catch {}
        }
        throw error
      }
      return this.result(op)
    })
  }

  async undo(input: { id: string; opId: string }): Promise<FileOperationResult> {
    const data = fileUndoInput.parse(input)
    return this.withAbort(data.id, async (signal) => {
      const base = this.projects.root(data.id)
      this.projects.requireWrite(data.id)
      const ops = this.readOps(data.id)
      const op = ops.find((entry) => entry.id === data.opId)
      if (!op) throw Error('Operation nicht gefunden.')
      if (op.undone) throw Error('Operation wurde bereits zurückgenommen.')
      let resultTarget: string | undefined
      if (op.action === 'create') {
        const item = op.items[0]
        const abs = this.locate(base, item.path)
        const info = this.info(base, item.path)
        if (info.version !== item.afterVersion)
          throw Error('Eintrag wurde extern geändert und wird nicht zurückgenommen.')
        if (info.kind === 'folder' && readdirSync(abs).length > 0)
          throw Error('Ordner ist nicht mehr leer und wird nicht zurückgenommen.')
        await this.step(signal)
        if (info.kind === 'file') unlinkSync(abs)
        else rmdirSync(abs)
      } else if (op.action === 'move') {
        const item = op.items[0]
        if (!item.target) throw Error('Journal unvollständig.')
        if (existsSync(join(base, ...item.path.split('/'))))
          throw Error('Ursprünglicher Pfad ist wieder belegt.')
        const targetAbs = this.locate(base, item.target)
        const info = this.info(base, item.target)
        if (info.version !== item.afterVersion)
          throw Error('Eintrag wurde extern geändert und wird nicht zurückgenommen.')
        const originalAbs = this.parent(base, item.path)
        this.ensureFree(originalAbs)
        await this.step(signal)
        try {
          renameSync(targetAbs, originalAbs)
        } catch (error) {
          throw fsError(error)
        }
        resultTarget = item.path
      } else if (op.action === 'copy' || op.action === 'duplicate') {
        const item = op.items[0]
        if (!item.target) throw Error('Journal unvollständig.')
        const info = this.info(base, item.target)
        if (info.version !== item.afterVersion)
          throw Error('Kopie wurde extern geändert und wird nicht zurückgenommen.')
        const abs = this.locate(base, item.target)
        await this.step(signal)
        await this.removeTreeSafe(abs, signal, true)
        resultTarget = item.target
      } else {
        const dir = this.journalDir(data.id)
        const backupRoot = join(dir, 'backups', op.id)
        for (const item of op.items) {
          if (existsSync(join(base, ...item.path.split('/'))))
            throw Error('Ursprünglicher Pfad ist wieder belegt: ' + item.path)
          const backup = join(backupRoot, item.backup ?? '')
          if (!existsSync(backup)) throw Error('Sicherung fehlt. Wiederherstellung nicht möglich.')
          const stat = lstatSync(backup)
          const version = this.versionFor(backup, stat)
          if (version !== item.afterVersion)
            throw Error('Sicherung beschädigt. Wiederherstellung nicht möglich.')
        }
        const restored: string[] = []
        try {
          for (const item of op.items) {
            await this.step(signal)
            const backup = join(backupRoot, item.backup ?? '')
            const stat = lstatSync(backup)
            const info: EntryInfo = {
              rel: item.path,
              abs: backup,
              kind: item.kind,
              stat,
              version: '',
            }
            const destination = this.parent(base, item.path)
            this.ensureFree(destination)
            const tree = this.collect(backup, item.path, info).map((node) => ({
              ...node,
              abs: backup + node.abs.slice(backup.length),
            }))
            await this.copyTree(tree, item.path, destination, item.path, signal)
            restored.push(item.path)
          }
        } catch (error) {
          for (const path of restored) {
            try {
              await this.removeTreeSafe(this.locate(base, path), new AbortController().signal, true)
            } catch {}
          }
          throw error
        }
        try {
          rmSync(backupRoot, { recursive: true, force: true })
        } catch {}
      }
      op.undone = true
      this.writeOps(data.id, ops)
      return {
        opId: op.id,
        action: op.action,
        paths: op.paths,
        ...(op.target ? { target: resultTarget ?? op.target } : {}),
        message: 'Rücknahme ausgeführt.',
      }
    })
  }

  async history(input: FileHistoryInput): Promise<FileOpRecord[]> {
    const data = fileHistoryInput.parse(input)
    this.projects.root(data.id)
    return this.readOps(data.id)
      .map((op) =>
        fileOpRecord.safeParse({
          id: op.id,
          action: op.action,
          time: op.time,
          paths: op.paths,
          ...(op.target ? { target: op.target } : {}),
          undone: op.undone,
          label: op.label,
          restore: op.action === 'delete' && !op.undone,
        }),
      )
      .filter((parsed): parsed is { success: true; data: FileOpRecord } => parsed.success)
      .map((parsed) => parsed.data)
  }

  async cancel(input: { id: string }): Promise<void> {
    const data = fileCancelInput.parse(input)
    this.controllers.get(data.id)?.abort()
  }

  async reveal(input: { id: string; path: string }): Promise<void> {
    const data = fileRevealInput.parse(input)
    const base = this.projects.root(data.id)
    const rel = this.relative(data.path)
    const abs = this.locate(base, rel)
    const stat = lstatSync(abs)
    if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory()))
      throw Error('Verknüpfungen und Sonderdateien gesperrt.')
    if (!this.showItemInFolder) throw Error('System-Dateimanager nicht verfügbar.')
    this.showItemInFolder(abs)
  }
}
