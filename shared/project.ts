import { z } from 'zod'
export const id = z.uuid()
export const path = z.string().max(2048)
export const file = z.strictObject({ id, path })
export type Ref = z.infer<typeof file>
export type Project = { id: string; root: string; writable: boolean }
export type Entry = { name: string; folder: boolean }
export type Source = { text: string; version: string; undo: boolean }
export const changeFile = file.extend({
  version: z.string().regex(/^[0-9a-f]{64}$/),
  text: z.string().max(262144).optional(),
})
export type Change = z.infer<typeof changeFile>
export const proposeFile = file.extend({
  version: changeFile.shape.version,
  agent: z.uuid(),
  instruction: z.string().trim().min(1).max(2000),
})
export type Proposal = z.infer<typeof proposeFile>
export type GitChange = {
  path: string
  original?: string
  kind: 'changed' | 'renamed' | 'unmerged' | 'untracked'
  index: string
  worktree: string
}
export type GitStatus = {
  branch: string | null
  detached: boolean
  commit: string | null
  upstream: string | null
  ahead: number
  behind: number
  changes: GitChange[]
}
export type GitDiffSide = 'worktree' | 'index' | 'new'
export type GitDiff = {
  path: string
  side: GitDiffSide
  text: string
  binary: boolean
  truncated: boolean
}
export const gitDiffRequest = z.strictObject({
  id,
  path: z.string().min(1).max(4096),
  side: z.enum(['worktree', 'index', 'new']),
})
export type GitDiffRequest = z.infer<typeof gitDiffRequest>
export interface ProjectApi {
  gitStatus(id: string): Promise<GitStatus>
  gitDiff(input: GitDiffRequest): Promise<GitDiff>
  proposeFile(input: Proposal): Promise<string>
  permitProject(id: string): Promise<Project[]>
  writeSource(input: Change): Promise<Source>
  createSource(input: Ref): Promise<Source>
  projects(): Promise<Project[]>
  pickProject(): Promise<Project[]>
  forgetProject(id: string): Promise<Project[]>
  entries(ref: Ref): Promise<Entry[]>
  source(ref: Ref): Promise<Source>
}
