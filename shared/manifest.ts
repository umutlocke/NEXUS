import { z } from 'zod'
import { clearName, clearText } from './text'
import { sensitiveName } from './project'

export const manifestFile = 'nexus.project.json'
export const manifestFormat = 'nexus-project'
export const manifestVersion = 1
export const manifestLimit = 64 * 1024
export const manifestMaxPaths = 2000
export const manifestMaxBytes = 1024 * 1024
export const manifestEncoding = 'utf-8'

function wellFormed(value: string) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      i++
    } else if (code >= 0xdc00 && code <= 0xdfff) return false
  }
  return true
}

function validSegment(part: string) {
  return (
    part.length > 0 &&
    part.length <= 255 &&
    !part.startsWith('.') &&
    !part.endsWith('.') &&
    !part.endsWith(' ') &&
    !/[\\/:*?"<>|\x00-\x1f]/.test(part) &&
    !/[\u202a-\u202e\u2066-\u2069]/u.test(part) &&
    wellFormed(part) &&
    !sensitiveName(part) &&
    clearName(part) &&
    clearText(part)
  )
}

/** Relative Projektpfade: keine absoluten Pfade, kein `..`, keine Geheimnisnamen. */
export function validManifestPath(value: string) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 1024) return false
  if (
    value === manifestFile ||
    value.includes('\\') ||
    value.startsWith('/') ||
    /^[A-Za-z]:/.test(value)
  )
    return false
  return value.split('/').every(validSegment)
}

export const manifestName = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine(
    (value) =>
      !/[\r\n\t\0]/.test(value) && wellFormed(value) && clearText(value) && clearName(value),
    'Ungültiger Projektname.',
  )

export const manifestPath = z
  .string()
  .max(1024)
  .refine(validManifestPath, 'Ungültiger Projektpfad.')

export const manifestSchema = z.strictObject({
  format: z.literal(manifestFormat),
  version: z.literal(manifestVersion),
  // One spelling per ID, otherwise the duplicate check could be bypassed.
  id: z.uuid().toLowerCase(),
  name: manifestName,
  paths: z
    .array(manifestPath)
    .max(manifestMaxPaths)
    .refine((items) => new Set(items).size === items.length, 'Doppelte Pfade.'),
})

export type ProjectManifest = z.infer<typeof manifestSchema>

export function manifestText(manifest: ProjectManifest) {
  return JSON.stringify(manifest, null, 2) + '\n'
}

/** Größe in UTF-8-Bytes, ohne Node- oder DOM-Abhängigkeit. */
export function manifestByteLength(text: string) {
  return new TextEncoder().encode(text).length
}

export function parseManifest(text: string): ProjectManifest {
  if (typeof text !== 'string' || manifestByteLength(text) > manifestLimit)
    throw Error('Manifest ist zu groß (Grenze 64 KiB).')
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw Error('Manifest ist kein gültiges JSON.')
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw Error('Ungültiges Manifest: Objekt erwartet.')
  const record = raw as Record<string, unknown>
  if (record.format !== manifestFormat) throw Error('Unbekanntes Manifestformat.')
  if (typeof record.version === 'number' && Number.isInteger(record.version)) {
    if (record.version > manifestVersion)
      throw Error(
        'Manifest stammt aus einer neueren NEXUS-Version (Version ' +
          record.version +
          '). NEXUS aktualisieren.',
      )
    if (record.version !== manifestVersion) throw Error('Ungültige Manifest-Version.')
  } else throw Error('Ungültige Manifest-Version.')
  const known = ['format', 'version', 'id', 'name', 'paths']
  for (const key of Object.keys(record))
    if (!known.includes(key))
      throw Error('Ungültiges Manifest: Unbekanntes Feld ' + JSON.stringify(key) + '.')
  const parsed = manifestSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const where = issue?.path.length ? issue.path.join('.') + ' · ' : ''
    throw Error('Ungültiges Manifest: ' + where + (issue?.message ?? 'Ungültiger Inhalt.'))
  }
  return parsed.data
}

export const manifestExportPreviewRequest = z.strictObject({
  id: z.uuid(),
  name: manifestName.optional(),
})
export type ManifestExportPreviewRequest = z.infer<typeof manifestExportPreviewRequest>

export const manifestImportPreviewRequest = z.strictObject({
  id: z.uuid(),
  // Die Größenprüfung im Kern liefert die klare Meldung; hier nur eine harte Obergrenze.
  text: z
    .string()
    .max(2 * manifestMaxBytes)
    .optional(),
})
export type ManifestImportPreviewRequest = z.infer<typeof manifestImportPreviewRequest>

export const manifestApplyRequest = z.strictObject({
  id: z.uuid(),
  reference: z.uuid(),
})
export type ManifestApplyRequest = z.infer<typeof manifestApplyRequest>

export type ManifestStatus = { stableId: string | null; manifestFile: boolean }

export type ManifestExportPreview = {
  reference: string
  manifest: ProjectManifest
  text: string
  target: string
  exists: boolean
  changed: boolean
  stableId: string | null
}

export type ManifestResult = {
  stableId: string
  previousStableId: string | null
  changed: boolean
}

export type ManifestDifferences = {
  missing: string[]
  extra: string[]
  common: number
  manifest: number
  local: number
}

export type ManifestImportPreview = {
  reference: string
  manifest: ProjectManifest
  source: 'file' | 'text'
  stableId: string | null
  bound: boolean
  conflict: boolean
  duplicate: boolean
  differences: ManifestDifferences
  changed: boolean
}

export interface ManifestApi {
  manifestStatus(id: string): Promise<ManifestStatus>
  manifestExportPreview(input: ManifestExportPreviewRequest): Promise<ManifestExportPreview>
  manifestExport(input: ManifestApplyRequest): Promise<ManifestResult>
  manifestImportPreview(input: ManifestImportPreviewRequest): Promise<ManifestImportPreview>
  manifestImport(input: ManifestApplyRequest): Promise<ManifestResult>
}
