import { randomUUID, createHash } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  fstatSync,
  lstatSync,
  openSync,
  opendirSync,
  readSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'
import type { Projects } from './projects'
import {
  manifestFile,
  manifestFormat,
  manifestLimit,
  manifestMaxPaths,
  manifestName,
  manifestText,
  manifestVersion,
  parseManifest,
  validManifestPath,
  type ManifestApplyRequest,
  type ManifestDifferences,
  type ManifestExportPreview,
  type ManifestExportPreviewRequest,
  type ManifestImportPreview,
  type ManifestImportPreviewRequest,
  type ManifestResult,
  type ManifestStatus,
  type ProjectManifest,
} from '../shared/manifest'

const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')

type ExportPending = {
  id: string
  manifest: ProjectManifest
  text: string
  priorExists: boolean
  priorHash: string | null
  priorText: string | null
  priorMode: number
}

type ImportPending = {
  id: string
  manifest: ProjectManifest
  source: 'file' | 'text'
  stableId: string | null
  fileHash: string | null
}

type FileState =
  | { exists: false }
  | { exists: true; text: string; hash: string; mode: number }

export class Manifests {
  private exports = new Map<string, ExportPending>()
  private imports = new Map<string, ImportPending>()

  constructor(private projects: Projects) {}

  private remember<T>(map: Map<string, T>, key: string, value: T) {
    map.set(key, value)
    while (map.size > 32) {
      const first = map.keys().next().value
      if (first === undefined) break
      map.delete(first)
    }
  }

  /** Liest die Manifestdatei im Projektstamm ohne Verknüpfungen und ohne Größenüberschreitung. */
  private readManifestFile(root: string): FileState {
    const target = join(root, manifestFile)
    let info
    try {
      info = lstatSync(target, { bigint: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { exists: false }
      throw error
    }
    if (info.isSymbolicLink()) throw Error('Manifestdatei ist eine Verknüpfung und bleibt gesperrt.')
    if (!info.isFile()) throw Error('Manifestdatei ist keine reguläre Datei.')
    if (info.nlink !== 1n)
      throw Error('Manifestdatei ist mehrfach verlinkt und bleibt gesperrt.')
    if (info.size > BigInt(manifestLimit)) throw Error('Manifestdatei ist zu groß (Grenze 64 KiB).')
    if (info.mode & 0o7000n)
      throw Error('Manifestdatei hat besondere Rechte und bleibt gesperrt.')
    const mode = Number(info.mode & 0o777n)
    const fd = openSync(target, 'r')
    let data: Buffer
    try {
      const first = fstatSync(fd, { bigint: true })
      const check = lstatSync(target, { bigint: true })
      if (
        !first.isFile() ||
        first.nlink !== 1n ||
        first.ino !== check.ino ||
        first.dev !== check.dev ||
        first.size !== info.size
      )
        throw Error('Manifestdatei zwischenzeitlich geändert.')
      data = Buffer.alloc(Number(first.size))
      if (data.length && readSync(fd, data, 0, data.length, 0) !== data.length)
        throw Error('Manifestdatei erneut öffnen.')
      if (fstatSync(fd, { bigint: true }).size !== first.size)
        throw Error('Manifestdatei zwischenzeitlich geändert.')
    } finally {
      closeSync(fd)
    }
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
    } catch {
      throw Error('Manifestdatei ist kein gültiges UTF-8.')
    }
    return { exists: true, text, hash: sha256(data), mode }
  }

  /** Relative Pfade der regulären Dateien; verborgene, sensible und verknüpfte Einträge bleiben draußen. */
  private projectPaths(root: string) {
    const paths: string[] = []
    const walk = (dir: string, prefix: string, depth: number) => {
      if (depth > 32) throw Error('Projektstruktur ist zu tief für das Manifest.')
      const handle = opendirSync(dir)
      try {
        for (let item; (item = handle.readSync()); ) {
          const rel = prefix ? prefix + '/' + item.name : item.name
          if (rel === manifestFile || !validManifestPath(rel)) continue
          const full = join(dir, item.name)
          const info = lstatSync(full)
          if (info.isSymbolicLink()) continue
          if (info.isDirectory()) {
            walk(full, rel, depth + 1)
            continue
          }
          if (!info.isFile() || info.nlink !== 1) continue
          if (paths.length >= manifestMaxPaths)
            throw Error('Projekt hat mehr als 2000 Dateien. Manifest nicht möglich.')
          paths.push(rel)
        }
      } finally {
        handle.closeSync()
      }
    }
    walk(root, '', 0)
    return paths.sort()
  }

  private defaultName(root: string) {
    const candidate = basename(root)
    return manifestName.safeParse(candidate).success ? candidate : 'Projekt'
  }

  private writeManifestFile(id: string, root: string, text: string, mode: number) {
    const target = join(root, manifestFile)
    const tmp = join(root, '.nexus-manifest-' + randomUUID())
    const fd = openSync(tmp, 'wx', 0o600)
    try {
      try {
        writeFileSync(fd, text)
      } finally {
        closeSync(fd)
      }
      chmodSync(tmp, mode)
      if (this.projects.root(id) !== root) throw Error('Projektordner wurde ausgewechselt.')
      renameSync(tmp, target)
    } catch (error) {
      try {
        unlinkSync(tmp)
      } catch {}
      throw error
    }
  }

  status(id: string): ManifestStatus {
    const root = this.projects.root(id)
    const stableId = this.projects.stable(id)
    let manifestFilePresent = false
    try {
      const info = lstatSync(join(root, manifestFile))
      manifestFilePresent = info.isFile() && !info.isSymbolicLink()
    } catch {}
    return { stableId, manifestFile: manifestFilePresent }
  }

  exportPreview(input: ManifestExportPreviewRequest): ManifestExportPreview {
    const root = this.projects.root(input.id)
    const stableId = this.projects.stable(input.id)
    const prior = this.readManifestFile(root)
    const existing = prior.exists ? parseManifest(prior.text) : undefined
    if (existing && stableId && existing.id !== stableId)
      throw Error('Im Projektordner liegt ein Manifest mit anderer Kennung.')
    const id = existing?.id ?? stableId ?? randomUUID()
    const owner = this.projects.stableOwner(id)
    if (owner && owner !== input.id)
      throw Error('Kennung ist bereits einem anderen Projekt zugeordnet.')
    const name = input.name ?? existing?.name ?? this.defaultName(root)
    const paths = this.projectPaths(root)
    const manifest: ProjectManifest = {
      format: manifestFormat,
      version: manifestVersion,
      id,
      name,
      paths,
    }
    const text = manifestText(manifest)
    // Auch der eigene Export muss das strenge Schema bestehen.
    parseManifest(text)
    const reference = randomUUID()
    this.remember(this.exports, reference, {
      id: input.id,
      manifest,
      text,
      priorExists: prior.exists,
      priorHash: prior.exists ? prior.hash : null,
      priorText: prior.exists ? prior.text : null,
      priorMode: prior.exists ? prior.mode : 0o644,
    })
    return {
      reference,
      manifest,
      text,
      target: manifestFile,
      exists: prior.exists,
      changed: !prior.exists || prior.text !== text || stableId !== manifest.id,
      stableId,
    }
  }

  exportApply(input: ManifestApplyRequest): ManifestResult {
    this.projects.requireWrite(input.id)
    const pending = this.exports.get(input.reference)
    if (!pending || pending.id !== input.id)
      throw Error('Vorschau abgelaufen oder ungültig. Export erneut prüfen.')
    this.exports.delete(input.reference)
    const root = this.projects.root(input.id)
    const currentStable = this.projects.stable(input.id)
    if (currentStable && currentStable !== pending.manifest.id)
      throw Error('Projekt hat bereits eine andere Kennung.')
    const owner = this.projects.stableOwner(pending.manifest.id)
    if (owner && owner !== input.id)
      throw Error('Kennung ist bereits einem anderen Projekt zugeordnet.')
    const prior = this.readManifestFile(root)
    if ((prior.exists ? prior.hash : null) !== pending.priorHash)
      throw Error('Manifestdatei zwischenzeitlich geändert. Export erneut prüfen.')
    if (prior.exists && !(prior.mode & 0o222)) throw Error('Manifestdatei ist schreibgeschützt.')
    const fresh: ProjectManifest = { ...pending.manifest, paths: this.projectPaths(root) }
    if (manifestText(fresh) !== pending.text)
      throw Error('Projekt hat sich seit der Vorschau geändert. Export erneut prüfen.')
    const target = join(root, manifestFile)
    this.writeManifestFile(input.id, root, pending.text, prior.exists ? prior.mode : 0o644)
    try {
      this.projects.bindStable(input.id, pending.manifest.id)
    } catch (error) {
      // Keine halbe Übernahme: die vorige Manifestdatei wird wiederhergestellt.
      try {
        if (pending.priorExists && pending.priorText !== null)
          this.writeManifestFile(input.id, root, pending.priorText, pending.priorMode)
        else unlinkSync(target)
      } catch {}
      throw error
    }
    return {
      stableId: pending.manifest.id,
      previousStableId: currentStable,
      changed: pending.priorText !== pending.text || currentStable !== pending.manifest.id,
    }
  }

  importPreview(input: ManifestImportPreviewRequest): ManifestImportPreview {
    const root = this.projects.root(input.id)
    const stableId = this.projects.stable(input.id)
    const source: 'file' | 'text' = input.text === undefined ? 'file' : 'text'
    let text: string
    let fileHash: string | null = null
    if (input.text === undefined) {
      const read = this.readManifestFile(root)
      if (!read.exists) throw Error('Kein Manifest im Projektordner.')
      text = read.text
      fileHash = read.hash
    } else text = input.text
    const manifest = parseManifest(text)
    const owner = this.projects.stableOwner(manifest.id)
    const duplicate = !!owner && owner !== input.id
    const conflict = stableId !== null && stableId !== manifest.id
    const bound = stableId === manifest.id
    const local = this.projectPaths(root)
    const declared = new Set(manifest.paths)
    const present = new Set(local)
    const missing = manifest.paths.filter((item) => !present.has(item))
    const extra = local.filter((item) => !declared.has(item))
    const differences: ManifestDifferences = {
      missing,
      extra,
      common: manifest.paths.length - missing.length,
      manifest: manifest.paths.length,
      local: local.length,
    }
    const reference = randomUUID()
    this.remember(this.imports, reference, {
      id: input.id,
      manifest,
      source,
      stableId,
      fileHash,
    })
    return {
      reference,
      manifest,
      source,
      stableId,
      bound,
      conflict,
      duplicate,
      differences,
      changed: missing.length > 0 || extra.length > 0 || !bound,
    }
  }

  importApply(input: ManifestApplyRequest): ManifestResult {
    const pending = this.imports.get(input.reference)
    if (!pending || pending.id !== input.id)
      throw Error('Vorschau abgelaufen oder ungültig. Manifest erneut prüfen.')
    this.imports.delete(input.reference)
    const root = this.projects.root(input.id)
    const currentStable = this.projects.stable(input.id)
    if (currentStable !== pending.stableId)
      throw Error('Projektstand hat sich geändert. Manifest erneut prüfen.')
    if (pending.source === 'file') {
      const read = this.readManifestFile(root)
      if (!read.exists || read.hash !== pending.fileHash)
        throw Error('Manifestdatei zwischenzeitlich geändert. Erneut prüfen.')
    }
    if (currentStable !== null && currentStable !== pending.manifest.id)
      throw Error('Projekt hat bereits eine andere Kennung.')
    const owner = this.projects.stableOwner(pending.manifest.id)
    if (owner && owner !== input.id)
      throw Error('Kennung ist bereits einem anderen Projekt zugeordnet.')
    if (currentStable === pending.manifest.id)
      return { stableId: currentStable, previousStableId: currentStable, changed: false }
    this.projects.bindStable(input.id, pending.manifest.id)
    return {
      stableId: pending.manifest.id,
      previousStableId: currentStable,
      changed: true,
    }
  }
}
