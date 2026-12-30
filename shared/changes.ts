import { z } from 'zod'

/** Grenzen fuer Mehrdatei-Vorschlaege. Sie gelten fuer Entwurf, Bearbeitung und Uebernahme. */
export const changeLimits = {
  files: 12,
  fileBytes: 256 * 1024,
  totalBytes: 512 * 1024,
  task: 200,
  instruction: 4000,
  rationale: 2000,
  allowedPaths: 300,
} as const

export const changeDecision = z.enum(['pending', 'accept', 'reject'])
export type ChangeDecision = z.infer<typeof changeDecision>
export const changeKind = z.enum(['modify', 'create'])
export type ChangeKind = z.infer<typeof changeKind>
export const changeState = z.enum(['open', 'applied', 'rejected', 'undone'])
export type ChangeState = z.infer<typeof changeState>
export const changePath = z.string().min(1).max(2048)
export const changeHash = z.string().regex(/^[0-9a-f]{64}$/)
export const changeId = z.uuid()

export const changeStart = z.strictObject({
  project: z.uuid(),
  agent: z.uuid(),
  task: z.string().trim().min(1).max(changeLimits.task),
  instruction: z.string().trim().min(1).max(changeLimits.instruction),
  paths: z.array(changePath).min(1).max(changeLimits.files).optional(),
})
export type ChangeStartRequest = z.infer<typeof changeStart>

export const changeRef = z.strictObject({ project: z.uuid(), id: changeId })
export type ChangeRef = z.infer<typeof changeRef>

export const changeListRequest = z.strictObject({ project: z.uuid() })
export type ChangeListRequest = z.infer<typeof changeListRequest>

export const changeEditFile = changeRef.extend({
  path: changePath,
  text: z.string().max(changeLimits.fileBytes),
  rationale: z.string().trim().min(1).max(changeLimits.rationale),
})
export type ChangeEditFileRequest = z.infer<typeof changeEditFile>

export const changeSelectHunks = changeRef.extend({
  path: changePath,
  hunks: z.array(z.int().min(0).max(100000)).max(100000).nullable(),
})
export type ChangeSelectHunksRequest = z.infer<typeof changeSelectHunks>

export const changeFileDecision = changeRef.extend({
  path: changePath,
  decision: changeDecision,
})
export type ChangeFileDecisionRequest = z.infer<typeof changeFileDecision>

export const changeDecideAll = changeRef.extend({ decision: z.enum(['accept', 'reject']) })
export type ChangeDecideAllRequest = z.infer<typeof changeDecideAll>

export const changeUndoRequest = z.strictObject({
  project: z.uuid(),
  operation: z.uuid().optional(),
})
export type ChangeUndoRequest = z.infer<typeof changeUndoRequest>

export const changeCancelRequest = z.strictObject({ project: z.uuid() })
export type ChangeCancelRequest = z.infer<typeof changeCancelRequest>

export const changeRecoverRequest = z.strictObject({ project: z.uuid() })
export type ChangeRecoverRequest = z.infer<typeof changeRecoverRequest>

export type ChangeHunk = {
  index: number
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
  removed: string[]
  added: string[]
}

export type ChangeDependency = {
  from: string
  to: string
  required: boolean
  reason: string
}

export type ChangeWarning = {
  code: 'dependency' | 'external' | 'validation' | 'recovery'
  path?: string
  message: string
}

export type ChangeFileView = {
  path: string
  kind: ChangeKind
  originalVersion: string | null
  originalText: string
  proposedText: string
  effectiveText: string
  rationale: string
  decision: ChangeDecision
  selectedHunks: number[] | null
  hunks: ChangeHunk[]
  added: number
  removed: number
}

export type ChangeProposal = {
  id: string
  project: string
  task: string
  instruction: string
  agent: string
  agentName: string
  createdAt: string
  updatedAt: string
  state: ChangeState
  operation?: string
  appliedAt?: string
  undoneAt?: string
  files: ChangeFileView[]
  dependencies: ChangeDependency[]
  warnings: ChangeWarning[]
  added: number
  removed: number
  totalBytes: number
}

export type ChangeSummary = {
  id: string
  project: string
  task: string
  instruction: string
  agent: string
  agentName: string
  createdAt: string
  updatedAt: string
  state: ChangeState
  operation?: string
  fileCount: number
  newFiles: number
  added: number
  removed: number
  accepted: number
  rejected: number
  pending: number
  warningCount: number
}

export type ChangeGroup = {
  task: string
  agent: string
  agentName: string
  proposals: ChangeSummary[]
}

export type ChangeProblem = { file: string; message: string }
export type ChangeList = { groups: ChangeGroup[]; problems: ChangeProblem[] }

export type ChangeJournalFile = {
  path: string
  kind: ChangeKind
  decision: ChangeDecision
  added: number
  removed: number
  originalVersion: string | null
  writtenVersion: string | null
}

export type ChangeJournalView = {
  operation: string
  project: string
  proposal: string
  task: string
  agent: string
  agentName: string
  createdAt: string
  appliedAt?: string
  undoneAt?: string
  recoveredAt?: string
  state: 'applying' | 'applied' | 'undoing' | 'undone' | 'rolled_back' | 'recovery_failed'
  files: ChangeJournalFile[]
  error?: string
  undoable: boolean
}

export type ChangeApplyResult = {
  operation: string
  applied: string[]
  proposal: ChangeProposal
  journal: ChangeJournalView
}

export type ChangeUndoResult = {
  operation: string
  restored: string[]
  removed: string[]
  proposal?: ChangeProposal
  journal: ChangeJournalView
}

export type ChangeRecovery = {
  operation: string
  project: string
  state: 'rolled_back' | 'recovery_failed'
  error?: string
}

export interface ChangeApi {
  changeList(input: ChangeListRequest): Promise<ChangeList>
  getChangeProposal(input: ChangeRef): Promise<ChangeProposal>
  startChangeProposal(input: ChangeStartRequest): Promise<ChangeProposal>
  editChangeFile(input: ChangeEditFileRequest): Promise<ChangeProposal>
  selectChangeHunks(input: ChangeSelectHunksRequest): Promise<ChangeProposal>
  decideChangeFile(input: ChangeFileDecisionRequest): Promise<ChangeProposal>
  decideChangeProposal(input: ChangeDecideAllRequest): Promise<ChangeProposal>
  reopenChangeProposal(input: ChangeRef): Promise<ChangeProposal>
  applyChangeProposal(input: ChangeRef): Promise<ChangeApplyResult>
  cancelChangeApply(input: ChangeCancelRequest): Promise<void>
  changeHistory(input: ChangeListRequest): Promise<ChangeJournalView[]>
  undoChangeOperation(input: ChangeUndoRequest): Promise<ChangeUndoResult>
  recoverChanges(input: ChangeRecoverRequest): Promise<ChangeRecovery[]>
}

declare module './api' {
  interface Bridge extends ChangeApi {}
}
