import { randomUUID } from 'node:crypto'
import {
  closeSync,
  lstatSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { skillId } from '../shared/skills'
import {
  exchangeDate,
  exchangeHash,
  exchangeMaxBytes,
  exchangeMaxVersions,
  exchangeOrigin,
  exchangeSkillData,
  exchangeSkillVersion,
  exchangeStateFile,
  exchangeStateFormat,
} from '../shared/exchange'
import { safeExport } from '../shared/secrets'

const storedSkillVersion = z.strictObject({
  version: exchangeSkillVersion,
  revision: exchangeHash,
  updated: exchangeDate,
  origin: exchangeOrigin,
  importedAt: exchangeDate,
  data: exchangeSkillData,
})
export type StoredSkillVersion = z.infer<typeof storedSkillVersion>

const storedSkill = z
  .strictObject({
    id: skillId,
    current: exchangeHash,
    versions: z.array(storedSkillVersion).min(1).max(exchangeMaxVersions),
  })
  .refine((skill) => skill.versions.some((version) => version.revision === skill.current))
  .refine(
    (skill) => new Set(skill.versions.map((version) => version.revision)).size === skill.versions.length,
  )
export type StoredSkill = z.infer<typeof storedSkill>

const storedOrigin = z.strictObject({ id: z.uuid(), origin: exchangeOrigin })

const exchangeState = z.strictObject({
  format: z.literal(exchangeStateFormat),
  version: z.literal(1),
  installation: z.uuid(),
  origins: z
    .array(storedOrigin)
    .max(10000)
    .refine((origins) => new Set(origins.map((item) => item.id)).size === origins.length),
  skills: z
    .array(storedSkill)
    .max(500)
    .refine((skills) => new Set(skills.map((item) => item.id)).size === skills.length),
})
export type ExchangeState = z.infer<typeof exchangeState>

/** Prüft rohe Dateibytes eines Austauschbestands ohne Dateizugriff. */
export function decodeExchangeState(data: Buffer): ExchangeState {
  if (data.length > exchangeMaxBytes) throw Error('Austauschbestand ist zu groß.')
  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data))
  } catch {
    throw Error('Austauschbestand ist beschädigt oder nicht lesbar.')
  }
  const result = exchangeState.safeParse(parsed)
  if (!result.success) throw Error('Austauschbestand hat ein ungültiges Format.')
  return result.data
}

/** Profilbezogener Austauschbestand als eigene JSON-Datei; keine Änderung am SQLite-Schema. */
export class ExchangeStore {
  readonly file: string
  private state?: ExchangeState

  constructor(private dir: string) {
    this.file = join(dir, exchangeStateFile)
  }

  /** Liest den Bestand ohne Verknüpfungen und legt ihn beim ersten Zugriff mit eigener Kennung an. */
  load(): ExchangeState {
    if (this.state) return this.state
    const info = lstatSync(this.file, { throwIfNoEntry: false })
    if (!info) {
      const fresh = exchangeState.parse({
        format: exchangeStateFormat,
        version: 1,
        installation: randomUUID(),
        origins: [],
        skills: [],
      })
      this.save(fresh)
      return fresh
    }
    if (info.isSymbolicLink() || !info.isFile() || info.nlink !== 1)
      throw Error('Austauschbestand ist keine reguläre Einzeldatei.')
    if (info.size > exchangeMaxBytes) throw Error('Austauschbestand ist zu groß.')
    let data: Buffer
    try {
      data = readFileSync(this.file)
    } catch {
      throw Error('Austauschbestand ist beschädigt oder nicht lesbar.')
    }
    if (data.length !== info.size) throw Error('Austauschbestand ist beschädigt oder nicht lesbar.')
    const state = decodeExchangeState(data)
    this.state = state
    return state
  }

  /** Schreibt den geprüften Bestand atomar mit Rechten nur für den eigenen Benutzer. */
  save(state: ExchangeState): void {
    const checked = exchangeState.parse(state)
    const text = safeExport(JSON.stringify(checked, null, 2) + '\n')
    if (Buffer.byteLength(text) > exchangeMaxBytes)
      throw Error('Austauschbestand überschreitet 5 MiB. Bitte nicht benötigte Versionen entfernen.')
    const tmp = join(this.dir, '.nexus-exchange-' + randomUUID())
    const fd = openSync(tmp, 'wx', 0o600)
    try {
      try {
        writeFileSync(fd, text)
      } finally {
        closeSync(fd)
      }
      renameSync(tmp, this.file)
    } catch (error) {
      try {
        unlinkSync(tmp)
      } catch {}
      throw error
    }
    this.state = checked
  }
}
