import { z } from 'zod'
import { provider, type Provider } from './api'
import type { Project } from './project'

/** Kind of stored entry that can belong to a project. `Chat` is a room, not a single letter. */
export const scopeKinds = ['Aufgabe', 'Chat', 'Auftrag', 'Wissen'] as const
export const scopeKind = z.enum(scopeKinds)
export type ScopeKind = z.infer<typeof scopeKind>

/** `all` is the legacy unscoped mode, `none` is the unassigned area, a UUID is one project. */
export const scopeName = z.union([z.uuid(), z.literal('all'), z.literal('none')])
export type ScopeName = z.infer<typeof scopeName>
/** Internal context passed to core classes. `undefined` means unscoped (`all`). */
export type Scope = string | null | undefined

export const knowledgeShare = z.strictObject({
  note: z.uuid(),
  project: z.uuid(),
  approved: z.boolean(),
})
export type KnowledgeShareInput = z.infer<typeof knowledgeShare>

export const projectAgentInput = z.strictObject({
  project: z.uuid(),
  agent: z.uuid(),
  role: z.string().trim().max(80).default(''),
  assigned: z.boolean(),
})
export type ProjectAgentInput = z.infer<typeof projectAgentInput>

export const projectSetting = z.discriminatedUnion('key', [
  z.strictObject({
    project: z.uuid(),
    key: z.literal('defaultProvider'),
    value: z.union([provider, z.literal('')]),
  }),
  z.strictObject({
    project: z.uuid(),
    key: z.literal('defaultMode'),
    value: z.enum(['direct', 'review']),
  }),
  z.strictObject({
    project: z.uuid(),
    key: z.literal('knowledgeMode'),
    value: z.enum(['explicit', 'own-only']),
  }),
])
export type ProjectSettingInput = z.infer<typeof projectSetting>

export type ProjectSettings = {
  defaultProvider: '' | Provider
  defaultMode: 'direct' | 'review'
  knowledgeMode: 'explicit' | 'own-only'
}
export const defaultProjectSettings: ProjectSettings = {
  defaultProvider: '',
  defaultMode: 'review',
  knowledgeMode: 'explicit',
}

export type ProjectMember = { project: string; agent: string; name: string; role: string }
export type ShareableNote = { id: string; title: string; project: string | null }
export type ProjectShare = {
  note: string
  title: string
  project: string
  home: string | null
}
export type ProjectScopeInfo = {
  scope: ScopeName
  projects: Project[]
  members: ProjectMember[]
  settings: ProjectSettings
  shareable: ShareableNote[]
  shares: ProjectShare[]
}

export interface ProjectScopeApi {
  projectScope(): Promise<ProjectScopeInfo>
  setProjectScope(scope: ScopeName): Promise<ProjectScopeInfo>
  shareKnowledge(input: KnowledgeShareInput): Promise<ProjectScopeInfo>
  assignProjectAgent(input: ProjectAgentInput): Promise<ProjectMember[]>
  saveProjectSetting(input: ProjectSettingInput): Promise<ProjectSettings>
}
