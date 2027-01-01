import { z } from 'zod'
import { clearName, clearText } from './text'
import { skillId } from './skills'

/** Kontrollierter Austausch ausgewählter Wissenseinträge und Skills zwischen NEXUS-Installationen. */
export const exchangeFormat = 'nexus-exchange'
export const exchangeVersion = 1
export const exchangeFile = 'nexus-exchange.json'
export const exchangeMaxBytes = 5 * 1024 * 1024
export const exchangeMaxItems = 500
export const exchangeMaxVersions = 100
export const exchangeStateFormat = 'nexus-exchange-state'
export const exchangeStateFile = 'exchange-state.json'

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

const clean = (value: string) => wellFormed(value) && clearText(value)
const cleanName = (value: string) => clean(value) && clearName(value)
const badText = 'Ungültige Steuer- oder Tarnzeichen im Text.'

export const exchangeHash = z.string().regex(/^[a-f0-9]{64}$/)
export const exchangeSkillVersion = z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/)
export const exchangeDate = z.int().min(0).max(4102444800000)
const text = (min: number, max: number, name = false) => {
  const base = z.string().trim().min(min).max(max)
  return (name ? base.refine(cleanName, badText) : base.refine(clean, badText))
}

/** Übertragbarer Wissensausschnitt: keine Rechte, keine Zuordnung, keine Verweise, keine Archive. */
export const exchangeKnowledgeData = z.strictObject({
  title: text(1, 140, true),
  body: text(1, 64000),
  summary: text(0, 4000),
  source: text(0, 1200),
  tags: z.array(text(1, 48)).max(25),
  scope: z.enum(['Projekt', 'Präferenzen', 'Entscheidung']),
})
export type ExchangeKnowledgeData = z.infer<typeof exchangeKnowledgeData>

export const exchangeSkillData = z.strictObject({
  name: text(1, 64, true),
  description: text(1, 200, true),
  keywords: z.array(text(2, 40)).max(12),
  body: text(1, 4000),
})
export type ExchangeSkillData = z.infer<typeof exchangeSkillData>

export const exchangeOrigin = z.strictObject({
  installation: z.uuid(),
  project: z.uuid().nullable(),
})
export type ExchangeOrigin = z.infer<typeof exchangeOrigin>

export const exchangeKnowledgeItem = z.strictObject({
  kind: z.literal('knowledge'),
  id: z.uuid(),
  version: z.int().min(1).max(1000000000),
  updated: exchangeDate,
  revision: exchangeHash,
  origin: exchangeOrigin,
  data: exchangeKnowledgeData,
})

export const exchangeSkillItem = z.strictObject({
  kind: z.literal('skill'),
  id: skillId,
  version: exchangeSkillVersion,
  updated: exchangeDate,
  revision: exchangeHash,
  origin: exchangeOrigin,
  data: exchangeSkillData,
})

export const exchangeItem = z.discriminatedUnion('kind', [
  exchangeKnowledgeItem,
  exchangeSkillItem,
])
export type ExchangeItem = z.infer<typeof exchangeItem>

export const exchangePackage = z
  .strictObject({
    format: z.literal(exchangeFormat),
    version: z.literal(exchangeVersion),
    exportedAt: exchangeDate,
    project: z.uuid().nullable(),
    items: z
      .array(exchangeItem)
      .min(1)
      .max(exchangeMaxItems)
      .refine(
        (items) => new Set(items.map((item) => item.kind + ':' + item.id)).size === items.length,
        'Doppelte Einträge im Paket.',
      ),
  })
export type ExchangePackage = z.infer<typeof exchangePackage>

export const exchangeExportRef = z.strictObject({
  id: z.uuid(),
  version: z.int().min(1).max(1000000000),
})
export const exchangeExportRequest = z
  .strictObject({
    notes: z
      .array(exchangeExportRef)
      .max(exchangeMaxItems)
      .refine(
        (notes) => new Set(notes.map((note) => note.id)).size === notes.length,
        'Doppelte Auswahl.',
      ),
    skills: z
      .array(skillId)
      .max(exchangeMaxItems)
      .refine((skills) => new Set(skills).size === skills.length, 'Doppelte Auswahl.'),
    projectId: z.uuid().optional(),
  })
  .refine(
    (input) =>
      input.notes.length + input.skills.length >= 1 &&
      input.notes.length + input.skills.length <= exchangeMaxItems,
    'Zwischen 1 und 500 Einträge auswählen.',
  )
export type ExchangeExportRequest = z.infer<typeof exchangeExportRequest>

export const exchangeImportPreviewRequest = z.strictObject({
  // Die Größenprüfung im Kern liefert die klare Meldung; hier nur eine harte Obergrenze.
  text: z.string().max(2 * exchangeMaxBytes),
  projectId: z.uuid().optional(),
})
export type ExchangeImportPreviewRequest = z.infer<typeof exchangeImportPreviewRequest>

export const exchangeDecision = z.strictObject({
  kind: z.enum(['knowledge', 'skill']),
  id: z.string().min(1).max(64),
  revision: exchangeHash,
  action: z.enum(['import', 'take', 'keep']),
})
export type ExchangeDecision = z.infer<typeof exchangeDecision>

export const exchangeImportApplyRequest = z.strictObject({
  reference: z.uuid(),
  decisions: z.array(exchangeDecision).max(1000),
  projectId: z.uuid().optional(),
})
export type ExchangeImportApplyRequest = z.infer<typeof exchangeImportApplyRequest>

export type ExchangeInventoryNote = {
  id: string
  title: string
  version: number
  updated: number
  scope: string
  tags: string[]
}
export type ExchangeInventorySkill = {
  id: string
  name: string
  description: string
  version: string
  updated: number
  revision: string
  source: 'built-in' | 'imported'
  versions: number
  origin: ExchangeOrigin | null
  body: string
}
export type ExchangeInventory = {
  installation: string
  notes: ExchangeInventoryNote[]
  skills: ExchangeInventorySkill[]
}

export type ExchangeStatus = 'new' | 'duplicate' | 'conflict'
export type ExchangeLocalKnowledge = {
  id: string
  version: number
  updated: number
  revision: string
  origin: ExchangeOrigin | null
  source: 'note'
  data: ExchangeKnowledgeData
}
export type ExchangeLocalSkill = {
  id: string
  version: string
  updated: number
  revision: string
  origin: ExchangeOrigin | null
  source: 'built-in' | 'imported'
  data: ExchangeSkillData
}
export type ExchangePreviewItem =
  | {
      kind: 'knowledge'
      id: string
      version: number
      updated: number
      revision: string
      origin: ExchangeOrigin
      data: ExchangeKnowledgeData
      status: ExchangeStatus
      duplicate: 'id' | 'content' | null
      local: ExchangeLocalKnowledge | null
    }
  | {
      kind: 'skill'
      id: string
      version: string
      updated: number
      revision: string
      origin: ExchangeOrigin
      data: ExchangeSkillData
      status: ExchangeStatus
      duplicate: 'id' | null
      local: ExchangeLocalSkill | null
    }
export type ExchangeProjectCheck = {
  origin: string | null
  target: string | null
  checked: boolean
  match: boolean
  blocked: boolean
}
export type ExchangeImportPreview = {
  reference: string
  exportedAt: number
  project: ExchangeProjectCheck
  counts: { new: number; duplicate: number; conflict: number }
  items: ExchangePreviewItem[]
}
export type ExchangeImportResult = {
  knowledgeImported: number
  knowledgeUpdated: number
  skillsImported: number
  skillsUpdated: number
  kept: number
  duplicates: number
}

export interface ExchangeApi {
  exchangeInventory(): Promise<ExchangeInventory>
  exchangeExport(input: ExchangeExportRequest): Promise<string>
  exchangeImportPreview(input: ExchangeImportPreviewRequest): Promise<ExchangeImportPreview>
  exchangeImportApply(input: ExchangeImportApplyRequest): Promise<ExchangeImportResult>
}
