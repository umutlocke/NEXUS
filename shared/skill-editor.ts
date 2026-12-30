import { z } from 'zod'
import {
  skillData,
  skillId,
  skillMaxPackageBytes,
  type Skill,
} from './skills'

export const skillHash = z.string().regex(/^[a-f0-9]{64}$/)
export const skillStateFormat = 'nexus-skills-state'
export const skillStateFile = 'skill-state.json'
export const skillMaxHistory = 20
export const skillImportExpiry = 10 * 60 * 1000

export type SkillOrigin = 'bundled' | 'own'
export type SkillStatus = 'active' | 'disabled' | 'archived'
export type SkillEntry = Skill & {
  origin: SkillOrigin
  status: SkillStatus
  updated: number
  created: number
  size: number
}

export const skillReadRequest = z.strictObject({ id: skillId })
export const skillSaveRequest = z
  .strictObject({
    mode: z.enum(['create', 'update']),
    id: skillId,
    draft: skillData,
    expectedRevision: skillHash.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.draft.id !== value.id)
      ctx.addIssue({ code: 'custom', path: ['draft', 'id'], message: 'Kennung kann nicht geändert werden.' })
    if (value.mode === 'update' && !value.expectedRevision)
      ctx.addIssue({ code: 'custom', path: ['expectedRevision'], message: 'Vorherige Fassung fehlt.' })
    if (value.mode === 'create' && value.expectedRevision)
      ctx.addIssue({ code: 'custom', path: ['expectedRevision'], message: 'Neuer Skill hat keine Vorlage.' })
  })
export const skillDuplicateRequest = z
  .strictObject({ id: skillId, newId: skillId })
  .refine((value) => value.id !== value.newId, 'Neue Kennung muss sich unterscheiden.')
export const skillStatusRequest = z.strictObject({
  id: skillId,
  action: z.enum(['disable', 'enable', 'archive', 'restore']),
  expectedRevision: skillHash,
})
export const skillHistoryRequest = z.strictObject({ id: skillId })
export const skillRestoreRequest = z.strictObject({
  id: skillId,
  revision: skillHash,
  expectedRevision: skillHash,
})
export const skillExportRequest = z
  .strictObject({
    ids: z
      .array(skillId)
      .min(1)
      .max(500)
      .refine((ids) => new Set(ids).size === ids.length, 'Doppelte Auswahl.'),
    format: z.enum(['skill', 'package']),
  })
  .refine((value) => value.format !== 'skill' || value.ids.length === 1, 'Einzel-Export wählt genau einen Skill.')
export const skillImportPreviewRequest = z.strictObject({
  text: z.string().max(2 * skillMaxPackageBytes),
})
export const skillImportDecision = z.strictObject({
  id: skillId,
  revision: skillHash,
  action: z.enum(['import', 'take', 'keep']),
})
export const skillImportApplyRequest = z
  .strictObject({
    reference: z.uuid(),
    decisions: z
      .array(skillImportDecision)
      .max(1000)
      .refine(
        (decisions) => new Set(decisions.map((decision) => decision.id)).size === decisions.length,
        'Doppelte Entscheidung.',
      ),
  })

export type SkillReadRequest = z.infer<typeof skillReadRequest>
export type SkillSaveRequest = z.infer<typeof skillSaveRequest>
export type SkillDuplicateRequest = z.infer<typeof skillDuplicateRequest>
export type SkillStatusRequest = z.infer<typeof skillStatusRequest>
export type SkillHistoryEntry = {
  revision: string
  version: string
  savedAt: number
  reason: 'save' | 'restore' | 'import'
  size: number
}
export type SkillExportResult = {
  format: 'skill' | 'package'
  filename: string
  text: string
  count: number
}
export type SkillImportStatus = 'new' | 'duplicate' | 'conflict'
export type SkillLocalRef = {
  id: string
  version: string
  revision: string
  fileRevision: string
  name: string
  description: string
  keywords: string[]
  body: string
  status: SkillStatus
  origin: SkillOrigin
  updated: number
}
export type SkillImportItem = {
  id: string
  status: SkillImportStatus
  revision: string
  version: string
  updated: number
  source: 'skill' | 'nexus-exchange'
  skill: z.infer<typeof skillData>
  local: SkillLocalRef | null
  replaceable: boolean
  note?: string
}
export type SkillImportPreview = {
  reference: string
  format: 'skill' | 'nexus-exchange'
  exportedAt: number | null
  origin: { installation: string; project: string | null } | null
  project: string | null
  counts: { new: number; duplicate: number; conflict: number }
  items: SkillImportItem[]
  notes: string[]
}
export type SkillImportApplyRequest = z.infer<typeof skillImportApplyRequest>
export type SkillImportResult = {
  imported: number
  updated: number
  kept: number
  duplicates: number
}
export type SkillLibraryView = { skills: SkillEntry[]; rejected: string[] }

export interface SkillApi {
  skillLibrary(): Promise<SkillLibraryView>
  skillRead(input: SkillReadRequest): Promise<SkillEntry>
  skillSave(input: SkillSaveRequest): Promise<SkillEntry>
  skillDuplicate(input: SkillDuplicateRequest): Promise<SkillEntry>
  skillStatus(input: SkillStatusRequest): Promise<SkillEntry>
  skillHistory(input: { id: string }): Promise<SkillHistoryEntry[]>
  skillRestore(input: { id: string; revision: string; expectedRevision: string }): Promise<SkillEntry>
  skillExport(input: { ids: string[]; format: 'skill' | 'package' }): Promise<SkillExportResult>
  skillImportPreview(input: { text: string }): Promise<SkillImportPreview>
  skillImportApply(input: SkillImportApplyRequest): Promise<SkillImportResult>
}
