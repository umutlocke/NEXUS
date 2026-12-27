import { z } from 'zod'
import { permission, right, type Permission, type Right } from './api'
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
export const cloneRepo = z.strictObject({
  source: z.string().min(1).max(2048),
  target: z.string().min(1).max(2048),
})
export type CloneRequest = z.infer<typeof cloneRepo>
export type ProjectRight = { project: string; role: string; action: Right; policy: Permission }
export const projectRight = z.strictObject({
  project: id,
  role: z.uuid(),
  action: right,
  policy: permission.nullable(),
})
export type ProjectRightInput = z.infer<typeof projectRight>
export interface ProjectApi {
  cloneRepo(input: CloneRequest): Promise<Project[]>
  cancelClone(): Promise<void>
  pickCloneTarget(): Promise<string | null>
  gitStatus(id: string): Promise<GitStatus>
  gitDiff(input: GitDiffRequest): Promise<GitDiff>
  projectRights(): Promise<ProjectRight[]>
  saveProjectRight(input: ProjectRightInput): Promise<ProjectRight[]>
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
