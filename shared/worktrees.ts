import { z } from 'zod'
import { clearText } from './text'
import { branchName, id, type GitChange, type GitStatus } from './project'

export type WorktreeState = 'active' | 'creating' | 'removing' | 'aborted' | 'changed'

export type Worktree = {
  id: string
  project: string
  agent: string
  agentName: string
  task: string
  branch: string
  path: string
  state: WorktreeState
  files: GitChange[]
  error: string
  created: number
  updated: number
  commit: string | null
}

export const worktreeTask = z
  .string()
  .trim()
  .min(3, 'Aufgabe fehlt.')
  .max(200, 'Aufgabe zu lang.')
  .refine(
    (text) => clearText(text) && !/[\r\n]/.test(text) && !/[\uD800-\uDFFF]/u.test(text),
    'Ungültige Zeichen in der Aufgabe.',
  )

export const worktreeCreateRequest = z.strictObject({
  project: id,
  agent: z.uuid(),
  branch: branchName,
  task: worktreeTask,
})
export type WorktreeCreateRequest = z.infer<typeof worktreeCreateRequest>

export const worktreeCompareRequest = z.strictObject({
  project: id,
  from: z.uuid(),
  to: z.uuid().nullable(),
})
export type WorktreeCompareRequest = z.infer<typeof worktreeCompareRequest>

export const worktreeAdoptRequest = z.strictObject({ project: id, reference: z.uuid() })
export type WorktreeAdoptRequest = z.infer<typeof worktreeAdoptRequest>

export const worktreeRemovePreviewRequest = z.strictObject({ project: id, id: z.uuid() })
export type WorktreeRemovePreviewRequest = z.infer<typeof worktreeRemovePreviewRequest>

export const worktreeRemoveRequest = z.strictObject({
  project: id,
  id: z.uuid(),
  reference: z.uuid(),
})
export type WorktreeRemoveRequest = z.infer<typeof worktreeRemoveRequest>

export type WorktreeDiffFile = {
  path: string
  insertions: number | null
  deletions: number | null
  binary: boolean
}

export type WorktreeCompare = {
  reference: string
  from: {
    id: string
    branch: string
    agent: string
    agentName: string
    task: string
    commit: string
  }
  to: { kind: 'project' | 'worktree'; id: string | null; branch: string | null; commit: string }
  files: WorktreeDiffFile[]
  text: string
  truncated: boolean
  sourceChanges: GitChange[]
  targetChanges: GitChange[]
  conflict: boolean
  conflictFiles: string[]
  upToDate: boolean
  ready: boolean
  reason: string
}

export type WorktreeAdoptResult = {
  from: string
  to: { kind: 'project' | 'worktree'; id: string | null }
  commit: string
  branch: string | null
  worktrees: Worktree[]
}

export type WorktreeRemovePreview = {
  reference: string
  /** Ignored files and folders that disappear together with the worktree. */
  ignored: string[]
  id: string
  path: string
  branch: string
  agentName: string
  task: string
}

export type WorktreeRemoveResult = { removed: string; worktrees: Worktree[] }

/** Open files and state as stored by NEXUS. Only Git change records from our own status parser. */
export function worktreeFiles(raw: string): GitChange[] {
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.filter((item): item is GitChange => {
      if (!item || typeof item !== 'object') return false
      const change = item as Partial<GitChange>
      return (
        typeof change.path === 'string' &&
        ['changed', 'renamed', 'unmerged', 'untracked'].includes(String(change.kind)) &&
        typeof change.index === 'string' &&
        typeof change.worktree === 'string' &&
        (change.original === undefined || typeof change.original === 'string')
      )
    })
  } catch {
    return []
  }
}

export type WorktreeStatus = GitStatus
