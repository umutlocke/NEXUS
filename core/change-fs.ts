import { createHash, randomUUID } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  constants,
  fsyncSync,
  fstatSync,
  lstatSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { sensitiveName } from '../shared/project'
import { changeLimits } from '../shared/changes'
import type { Projects } from './projects'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const validUuid = (value: string) => uuidPattern.test(value)

/** Gleiche Namensregeln wie im bestehenden Projektmodul, zusaetzlich gegen Ersatzzeichen. */
export function validChangePath(path: string): boolean {
  if (!path || path.length > 2048 || path.includes('\\')) return false
  const parts = path.split('/')
  return parts.every(
    (part) =>
      part.length > 0 &&
      part.length <= 255 &&
      !/^[.]|[. ]$|[\\/:*?"<>|\x00-\x1f]|[\u202a-\u202e\u2066-\u2069]|[\uD800-\uDFFF]/u.test(
        part,
      ) &&
      !sensitiveName(part),
  )
}

export type ResolvedChangePath = {
  root: string
  target: string
  exists: boolean
  stat?: ReturnType<typeof lstatSync>
}

/** Prueft jeden Pfadbestandteil gegen Projektgrenze, Verknuepfungen, Sonderdateien und Hardlinks. */
export function resolveChangePath(
  projects: Projects,
  project: string,
  path: string,
  allowMissingLeaf = false,
): ResolvedChangePath {
  if (!validChangePath(path)) throw Error('Pfad nicht zugelassen.')
  const root = projects.root(project)
  const parts = path.split('/')
  let target = root
  for (let i = 0; i < parts.length; i++) {
    target = join(target, parts[i])
    let stat: ReturnType<typeof lstatSync>
    try {
      stat = lstatSync(target)
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === 'ENOENT' &&
        allowMissingLeaf &&
        i === parts.length - 1
      )
        return { root, target, exists: false }
      throw Error(
        i === parts.length - 1 ? 'Datei oder Ordner fehlt.' : 'Übergeordneter Ordner fehlt.',
      )
    }
    if (stat.isSymbolicLink()) throw Error('Verknüpfungen und Sonderdateien gesperrt.')
    if (realpathSync.native(target) !== target)
      throw Error('Pfad verlässt den Projektordner oder ist verknüpft.')
    if (i < parts.length - 1) {
      if (!stat.isDirectory()) throw Error('Übergeordneter Ordner fehlt.')
      continue
    }
    if (stat.isDirectory()) throw Error('Datei auswählen.')
    if (!stat.isFile()) throw Error('Verknüpfungen und Sonderdateien gesperrt.')
    if (stat.nlink !== 1) throw Error('Hardlinks sind gesperrt.')
    return { root, target, exists: true, stat }
  }
  throw Error('Pfad nicht zugelassen.')
}

export type ChangeFileData = {
  text: string
  version: string
  mode: number
}

/** Liest eine Textdatei bis 256 KiB, ohne Verknuepfungen zu folgen. */
export function readChangeFile(projects: Projects, project: string, path: string): ChangeFileData {
  const resolved = resolveChangePath(projects, project, path)
  const target = resolved.target
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)
  const fd = openSync(target, flags)
  try {
    const stat = lstatSync(target, { bigint: true })
    const info = fstatSync(fd, { bigint: true })
    if (
      !info.isFile() ||
      info.nlink !== 1n ||
      info.dev !== stat.dev ||
      info.ino !== stat.ino ||
      Number(info.size) > changeLimits.fileBytes
    )
      throw Error('Nur einzelne Textdateien bis 256 KiB.')
    if (Number(info.mode) & 0o7000) throw Error('Datei hat besondere Rechte und bleibt gesperrt.')
    const data = Buffer.alloc(Number(info.size))
    const read = readExact(fd, data)
    if (read !== data.length) throw Error('Datei erneut öffnen.')
    if (data.includes(0)) throw Error('Keine Textdatei.')
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
    } catch {
      throw Error('Keine UTF-8-Textdatei.')
    }
    return {
      text,
      version: createHash('sha256').update(data).digest('hex'),
      mode: Number(stat.mode) & 0o777,
    }
  } finally {
    closeSync(fd)
  }
}

function readExact(fd: number, data: Buffer) {
  let offset = 0
  while (offset < data.length) {
    const count = readSync(fd, data, offset, data.length - offset, offset)
    if (count <= 0) break
    offset += count
  }
  return offset
}

export function hashText(text: string) {
  return createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex')
}

export function hashBuffer(data: Buffer) {
  return createHash('sha256').update(data).digest('hex')
}

/** Schreibt atomar ueber eine neue Datei und Umbenennen; erhaelt den gewaehlten Modus. */
export function replaceTextFile(target: string, text: string, mode: number) {
  const tmp = join(dirname(target), '.nexus-change-' + randomUUID())
  const fd = openSync(tmp, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, text, 'utf8')
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    chmodBestEffort(tmp, mode & 0o777)
    if (!lstatSync(target).isFile() || lstatSync(target).isSymbolicLink())
      throw Error('Ziel ist keine reguläre Datei.')
    renameSync(tmp, target)
  } catch (error) {
    try {
      unlinkSync(tmp)
    } catch {}
    throw error
  }
}

/** Legt eine neue Datei atomar an und ueberschreibt niemals ein vorhandenes Ziel. */
export function createTextFile(target: string, text: string, mode = 0o600) {
  const tmp = join(dirname(target), '.nexus-change-' + randomUUID())
  const fd = openSync(tmp, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, text, 'utf8')
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    chmodBestEffort(tmp, mode & 0o777)
    try {
      linkSync(tmp, target)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw Error('Ziel existiert bereits.')
      throw error
    }
    unlinkSync(tmp)
  } catch (error) {
    try {
      unlinkSync(tmp)
    } catch {}
    throw error
  }
}

function chmodBestEffort(file: string, mode: number) {
  try {
    // writeFileSync legt mit 0600 an; der gewuenschte Modus wird vor dem Umbenennen gesetzt.
    chmodSync(file, mode)
  } catch {
    // Windows kennt keine POSIX-Bits; dort bleibt der sichere Standardmodus.
  }
}

export function ensureDir(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const stat = lstatSync(dir)
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Sicherungsordner nicht verfügbar.')
}

export function projectDir(baseDir: string, project: string) {
  if (!validUuid(project)) throw Error('Ungültige Projektkennung.')
  return join(baseDir, project)
}

export function proposalsDir(baseDir: string, project: string) {
  return join(projectDir(baseDir, project), 'proposals')
}

export function journalDir(baseDir: string, project: string) {
  return join(projectDir(baseDir, project), 'journal')
}

export function backupsDir(baseDir: string, project: string, operation: string) {
  if (!validUuid(operation)) throw Error('Ungültige Vorgangskennung.')
  return join(projectDir(baseDir, project), 'backups', operation)
}

export function proposalFile(baseDir: string, project: string, id: string) {
  if (!validUuid(id)) throw Error('Ungültige Vorschlagskennung.')
  return join(proposalsDir(baseDir, project), id + '.json')
}

export function journalFile(baseDir: string, project: string, operation: string) {
  if (!validUuid(operation)) throw Error('Ungültige Vorgangskennung.')
  return join(journalDir(baseDir, project), operation + '.json')
}

/** Atomare JSON-Datei mit 0600. Ein unterbrochener Schreibvorgang hinterlaesst kein halbes JSON. */
export function writeJsonAtomic(file: string, value: unknown) {
  ensureDir(dirname(file))
  const tmp = join(dirname(file), '.nexus-' + randomUUID() + '.tmp')
  const fd = openSync(tmp, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, JSON.stringify(value), 'utf8')
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(tmp, file)
  } catch (error) {
    try {
      unlinkSync(tmp)
    } catch {}
    throw error
  }
}

export function readJsonRegular(file: string, maxBytes: number): unknown {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
    throw Error('Datei fehlt oder ist nicht regulär.')
  if (stat.size > maxBytes) throw Error('Datei zu groß.')
  return JSON.parse(readFileSync(file, 'utf8'))
}

export function readRegularBuffer(file: string, maxBytes: number): Buffer {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
    throw Error('Sicherung fehlt oder ist nicht regulär.')
  if (stat.size > maxBytes) throw Error('Sicherung zu groß.')
  return readFileSync(file)
}

export function writePrivateFile(file: string, data: Buffer | string) {
  const fd = openSync(file, 'wx', 0o600)
  try {
    writeFileSync(fd, data)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  chmodBestEffort(file, 0o600)
}

export function removeFileIfExists(file: string) {
  try {
    unlinkSync(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}
