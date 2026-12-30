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
export type GitIndexDiff = {
  before: string[]
  after: string[]
  added: string[]
  removed: string[]
  foreign: string[]
  sensitive: string[]
}
export type GitStageResult = { status: GitStatus; index: GitIndexDiff; own: string[] }
export type GitCommitPreview = {
  reference: string
  paths: string[]
  foreign: string[]
  sensitive: string[]
  own: string[]
}
export type GitCommitResult = { status: GitStatus; commit: string; paths: string[] }
export type GitBranch = {
  name: string
  commit: string
  current: boolean
  upstream: string | null
}
export type GitBranches = {
  current: string | null
  detached: boolean
  commit: string | null
  branches: GitBranch[]
}
export type GitBranchResult = { status: GitStatus; branches: GitBranches }
export type GitSyncInfo = {
  branch: string | null
  detached: boolean
  commit: string | null
  remote: string | null
  url: string | null
  remoteError: string | null
  upstream: string | null
  upstreamBranch: string | null
  hasUpstream: boolean
  ahead: number
  behind: number
  clean: boolean
  fastForward: boolean
}
export type GitFetchResult = { status: GitStatus; info: GitSyncInfo }
export type GitPullResult = {
  status: GitStatus
  info: GitSyncInfo
  updated: boolean
  previous: string
  commit: string
}
export type GitConflictVersion = {
  present: boolean
  oid: string | null
  size: number
  binary: boolean
  text: string
  truncated: boolean
}
export type GitConflictWorktree = {
  present: boolean
  special: boolean
  size: number
  binary: boolean
  text: string
  truncated: boolean
  version: string | null
}
export type GitConflict = {
  path: string
  code: string
  base: GitConflictVersion
  local: GitConflictVersion
  remote: GitConflictVersion
  worktree: GitConflictWorktree
}
export const gitConflictRequest = z.strictObject({
  id,
  path: z.string().min(1).max(4096),
})
export type GitConflictRequest = z.infer<typeof gitConflictRequest>
export const conflictResolution = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), text: z.string().max(262144) }),
  z.strictObject({ type: z.literal('side'), side: z.enum(['local', 'remote']) }),
  z.strictObject({ type: z.literal('delete') }),
])
export type ConflictResolution = z.infer<typeof conflictResolution>
export type ConflictResolutionSource = 'text' | 'local' | 'remote' | 'delete'
export type ConflictAction = 'write' | 'delete'
export const gitResolvePreviewRequest = z.strictObject({
  id,
  path: z.string().min(1).max(4096),
  resolution: conflictResolution,
})
export type GitResolvePreviewRequest = z.infer<typeof gitResolvePreviewRequest>
export type GitResolvePreview = {
  reference: string
  path: string
  action: ConflictAction
  source: ConflictResolutionSource
  size: number
  binary: boolean
  text: string
  truncated: boolean
  version: string | null
}
export const gitResolveRequest = z.strictObject({
  id,
  path: z.string().min(1).max(4096),
  reference: z.uuid(),
})
export type GitResolveRequest = z.infer<typeof gitResolveRequest>
export type GitResolveResult = { status: GitStatus; path: string; action: ConflictAction }
export type GitPushCommit = { commit: string; subject: string }
export type GitPushPreview = {
  reference: string
  remote: string
  url: string
  branch: string
  remoteBranch: string
  upstream: string | null
  setUpstream: boolean
  ahead: number
  behind: number
  commits: GitPushCommit[]
}
export const gitPushRequest = z.strictObject({ id, reference: z.uuid() })
export type GitPushRequest = z.infer<typeof gitPushRequest>
export type GitPushResult = {
  status: GitStatus
  info: GitSyncInfo
  remote: string
  branch: string
  remoteBranch: string
  previous: string | null
  commit: string
}
export function validBranchName(name: string) {
  if (name.length < 1 || name.length > 200) return false
  if (name === '@' || name === 'HEAD') return false
  if (name.startsWith('-') || name.startsWith('/') || name.endsWith('/') || name.endsWith('.'))
    return false
  if (/[\x00-\x20\x7f~^:?*\[\\]/.test(name)) return false
  if (/[\u202a-\u202e\u2066-\u2069]/u.test(name) || /[\uD800-\uDFFF]/u.test(name)) return false
  if (name.includes('..') || name.includes('//') || name.includes('@{')) return false
  return name
    .split('/')
    .every((part) => part.length > 0 && !part.startsWith('.') && !part.endsWith('.lock'))
}
export const branchName = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine(validBranchName, 'Ungültiger Branchname.')
export const gitBranchRequest = z.strictObject({ id, name: branchName })
export type GitBranchRequest = z.infer<typeof gitBranchRequest>
const gitPaths = z
  .array(z.string().min(1).max(4096))
  .min(1)
  .max(1000)
  .refine((items) => new Set(items).size === items.length, 'Doppelte Pfade.')
export const gitStageRequest = z.strictObject({ id, paths: gitPaths })
export type GitStageRequest = z.infer<typeof gitStageRequest>
export const gitCommitRequest = z.strictObject({
  id,
  message: z
    .string()
    .trim()
    .min(1)
    .max(4000)
    .refine((text) => !/[\0\x01-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text), 'Ungültige Zeichen.'),
  reference: z.uuid(),
  foreign: z.boolean(),
  sensitive: z.boolean(),
})
export type GitCommitRequest = z.infer<typeof gitCommitRequest>
export const sensitiveName = (part: string) =>
  /^(?:node_modules|credentials|secrets?|id_(?:rsa|ed25519|ecdsa|dsa)(?:_sk)?|con|aux|nul|prn|com\d|lpt\d)(?:\.|$)|^(?:\.env(?:rc)?|\.npmrc|\.yarnrc(?:\.yml)?|\.pypirc|\.netrc|\.git-credentials|\.htpasswd|\.dockercfg|\.docker)(?:\.|$)|\.(?:pem|pfx|p12|p8|key|jks|keystore|ppk|kdbx|gpg|pgp|asc|ovpn|sqlite|db|asar)$/i.test(
    part,
  )
export const sensitivePath = (path: string) => path.split('/').some(sensitiveName)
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
  gitStage(input: GitStageRequest): Promise<GitStageResult>
  gitCommitPreview(id: string): Promise<GitCommitPreview>
  gitCommit(input: GitCommitRequest): Promise<GitCommitResult>
  gitBranches(id: string): Promise<GitBranches>
  gitCreateBranch(input: GitBranchRequest): Promise<GitBranchResult>
  gitSwitchBranch(input: GitBranchRequest): Promise<GitBranchResult>
  gitSync(id: string): Promise<GitSyncInfo>
  gitFetch(id: string): Promise<GitFetchResult>
  gitPull(id: string): Promise<GitPullResult>
  gitConflict(input: GitConflictRequest): Promise<GitConflict>
  gitResolvePreview(input: GitResolvePreviewRequest): Promise<GitResolvePreview>
  gitResolve(input: GitResolveRequest): Promise<GitResolveResult>
  gitPushPreview(id: string): Promise<GitPushPreview>
  gitPush(input: GitPushRequest): Promise<GitPushResult>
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
