import { z } from 'zod'
import {
  changeDecision,
  changeHash,
  changeId,
  changeKind,
  changeLimits,
  changePath,
  changeState,
  type ChangeDependency,
} from '../shared/changes'
import { validChangePath } from './change-fs'

export const storedFileSchema = z.strictObject({
  path: changePath,
  kind: changeKind,
  originalVersion: changeHash.nullable(),
  originalText: z.string().max(changeLimits.fileBytes),
  proposedText: z.string().max(changeLimits.fileBytes),
  rationale: z.string().trim().min(1).max(changeLimits.rationale),
  decision: changeDecision,
  selectedHunks: z.array(z.int().min(0).max(100000)).max(100000).nullable(),
})
export type StoredFile = z.infer<typeof storedFileSchema>

export const storedProposalSchema = z.strictObject({
  id: changeId,
  project: z.uuid(),
  task: z.string().trim().min(1).max(changeLimits.task),
  instruction: z.string().trim().min(1).max(changeLimits.instruction),
  agent: z.uuid(),
  agentName: z.string().trim().min(1).max(200),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  state: changeState,
  operation: z.uuid().optional(),
  appliedAt: z.iso.datetime().optional(),
  undoneAt: z.iso.datetime().optional(),
  files: z.array(storedFileSchema).min(1).max(changeLimits.files),
})
export type StoredProposal = z.infer<typeof storedProposalSchema>

export const journalItemSchema = z.strictObject({
  path: changePath,
  kind: changeKind,
  originalVersion: changeHash.nullable(),
  originalText: z.string().max(changeLimits.fileBytes),
  proposedText: z.string().max(changeLimits.fileBytes),
  writtenVersion: changeHash,
  mode: z.int().min(0).max(0o777),
  backupFile: z
    .string()
    .regex(/^\d+\.bak$/)
    .nullable(),
})
export type StoredJournalItem = z.infer<typeof journalItemSchema>

export const journalState = z.enum([
  'applying',
  'applied',
  'undoing',
  'undone',
  'rolled_back',
  'recovery_failed',
])
export const journalSchema = z.strictObject({
  operation: changeId,
  project: z.uuid(),
  root: z.string().min(1).max(4096),
  proposal: changeId,
  task: z.string().trim().min(1).max(changeLimits.task),
  agent: z.uuid(),
  agentName: z.string().trim().min(1).max(200),
  createdAt: z.iso.datetime(),
  appliedAt: z.iso.datetime().optional(),
  undoneAt: z.iso.datetime().optional(),
  recoveredAt: z.iso.datetime().optional(),
  state: journalState,
  error: z.string().max(2000).optional(),
  files: z.array(journalItemSchema).min(1).max(changeLimits.files),
})
export type StoredJournal = z.infer<typeof journalSchema>

export const planOutput = z.strictObject({
  dateien: z
    .array(
      z.strictObject({
        pfad: z.string().max(2048),
        art: z.enum(['neu', 'bestehend']),
        begruendung: z.string().max(changeLimits.rationale),
      }),
    )
    .min(1)
    .max(changeLimits.files),
})

export const draftOutput = z.strictObject({
  dateien: z
    .array(
      z.strictObject({
        pfad: z.string().max(2048),
        text: z.string(),
        begruendung: z.string().max(changeLimits.rationale),
      }),
    )
    .min(1)
    .max(changeLimits.files),
})

export type ChangeHooks = {
  beforeWrite?: (info: {
    project: string
    operation: string
    path: string
    index: number
  }) => void | Promise<void>
  afterWrite?: (info: {
    project: string
    operation: string
    path: string
    index: number
  }) => void | Promise<void>
  beforeRestore?: (info: {
    project: string
    operation: string
    path: string
    index: number
    phase: 'apply-rollback' | 'undo' | 'recover'
  }) => void | Promise<void>
}

export const maxProposalBytes = 16 * 1024 * 1024
export const maxJournalBytes = 16 * 1024 * 1024

export function fail(message: string, cause?: unknown): never {
  throw new Error(message, cause === undefined ? undefined : { cause })
}

function importsOf(path: string, text: string): Set<string> {
  const specs = new Set<string>()
  const add = (value: string) => {
    const spec = value.split(/[?#]/, 1)[0]
    if (spec && !spec.includes('\\') && spec.length <= 2048) specs.add(spec)
  }
  const patterns = [
    /(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"](\.{1,2}\/[^'"\r\n]+)['"]/g,
    /(?:^|\n)\s*import\s+['"](\.{1,2}\/[^'"\r\n]+)['"]/g,
    /@import\s+(?:url\()?['"](\.{1,2}\/[^'"\r\n]+)['"]/g,
  ]
  for (const pattern of patterns) {
    let match: RegExpExecArray | null
    while ((match = pattern.exec(text))) add(match[1])
  }
  void path
  return specs
}

function importTargets(from: string, spec: string): string[] {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return []
  const parts = from.split('/')
  parts.pop()
  for (const segment of spec.split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      if (!parts.length) return []
      parts.pop()
      continue
    }
    if (!validChangePath(segment)) return []
    parts.push(segment)
  }
  if (!parts.length) return []
  const base = parts.join('/')
  const list = [base]
  for (const ext of ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.md'])
    list.push(base + ext)
  for (const ext of ['.ts', '.tsx', '.js', '.jsx']) list.push(base + '/index' + ext)
  return list
}

export function computeDependencies(
  files: { path: string; kind: 'modify' | 'create'; originalText: string; effectiveText: string }[],
): ChangeDependency[] {
  const changed = new Map(files.map((file) => [file.path, file]))
  const edges = new Map<string, ChangeDependency>()
  for (const file of files) {
    const before = importsOf(file.path, file.originalText)
    const after = importsOf(file.path, file.effectiveText)
    for (const spec of new Set([...before, ...after])) {
      let target: (typeof files)[number] | undefined
      for (const candidate of importTargets(file.path, spec)) {
        const hit = changed.get(candidate)
        if (hit) {
          target = hit
          break
        }
      }
      if (!target || target.path === file.path) continue
      const isNew = !before.has(spec) || target.kind === 'create'
      const key = file.path + '\0' + target.path
      const reason =
        target.kind === 'create'
          ? `${file.path} nutzt die neue Datei ${target.path}.`
          : isNew
            ? `${file.path} verweist neu auf ${target.path}.`
            : `${file.path} und ${target.path} sind miteinander verknüpft.`
      const existing = edges.get(key)
      if (!existing || (isNew && !existing.required))
        edges.set(key, { from: file.path, to: target.path, required: isNew, reason })
    }
  }
  return [...edges.values()].sort(
    (a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to),
  )
}
