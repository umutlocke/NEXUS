import { z } from 'zod'
import type { Room, Letter, Post } from './chat'

export const provider = z.enum(['codex', 'claude', 'ollama', 'studio'])
export type Provider = z.infer<typeof provider>
const label = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[^\r\n\t\0]+$/)
  .refine((value) => !/[\uD800-\uDFFF]/u.test(value))
export const modelId = z
  .string()
  .trim()
  .max(100)
  .regex(/^(?:[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\[1m\])?)?$/)
const permission = z.enum(['allow', 'ask', 'deny'])
export const policy = z.strictObject({
  online: permission,
  review: permission,
  context: permission,
  contact: permission.default('ask'),
})
export type Policy = z.infer<typeof policy>
export const initialPolicy: Policy = {
  online: 'ask',
  review: 'ask',
  context: 'ask',
  contact: 'ask',
}
export const rules = {
  online: 'Online-Modell aufrufen',
  review: 'Am Review teilnehmen',
  context: 'Frühere Nachrichten übertragen',
  contact: 'Mit anderen Profilen kommunizieren',
}
export const lifecycle = z.enum(['active', 'inactive', 'archived'])
export type Unit = { id: string; name: string; parent: string | null }
export type Position = {
  id: string
  name: string
  unit: string | null
  policy: Policy
  brief?: string
}
export const profileData = z.strictObject({
  name: label,
  provider,
  instructions: z
    .string()
    .trim()
    .max(2000)
    .refine((value) => !value.includes('\0')),
  model: modelId,
})
export type ProfileData = z.infer<typeof profileData>
export const maxProfiles = 50
export const profileImport = z.strictObject({
  type: z.literal('import-profiles'),
  profiles: z.array(profileData).min(1).max(maxProfiles),
})
export const teamAction = z.discriminatedUnion('type', [
  profileImport,
  z.strictObject({
    type: z.literal('unit'),
    id: z.uuid().optional(),
    name: label,
    parent: z.uuid().nullable(),
  }),
  z.strictObject({
    type: z.literal('position'),
    id: z.uuid().optional(),
    name: label,
    unit: z.uuid().nullable(),
    brief: z
      .string()
      .trim()
      .max(600)
      .refine((v) => !v.includes('\0'))
      .optional(),
    policy,
  }),
  z.strictObject({ type: z.literal('state'), id: z.uuid(), state: lifecycle }),
  z.strictObject({ type: z.literal('duplicate'), id: z.uuid(), name: label }),
  profileData.extend({
    type: z.literal('agent'),
    id: z.uuid().optional(),
    position: z.uuid().nullable(),
  }),
])
export type TeamAction = z.infer<typeof teamAction>
export type Agent = {
  id: string
  name: string
  position: string | null
  provider: Provider
  instructions: string
  model: string
  state: z.infer<typeof lifecycle>
}
export type Team = { units: Unit[]; positions: Position[]; agents: Agent[] }
export type Cast = Partial<Record<Provider, Agent & { role: string }>>
const sender = z.enum(['user', 'codex', 'claude', 'ollama', 'studio'])
export const contextLimit = 48000
const selection = z.strictObject({
  source: z.uuid(),
  senders: z
    .array(sender)
    .min(1)
    .max(3)
    .refine((items) => new Set(items).size === items.length),
})
import { contextNotes } from './memory'
export const request = z.strictObject({
  prompt: z.string().trim().min(1).max(12000),
  author: provider,
  mode: z.enum(['direct', 'review']),
  context: selection.optional(),
  knowledge: contextNotes.optional(),
  agents: z
    .strictObject({
      codex: z.uuid().optional(),
      claude: z.uuid().optional(),
      ollama: z.uuid().optional(),
      studio: z.uuid().optional(),
    })
    .optional(),
})
export type Request = z.infer<typeof request>
export const other = (p: Provider): Provider =>
  (({ codex: 'claude', claude: 'codex', ollama: 'studio', studio: 'ollama' }) as const)[p]
export type Status = {
  effort?: boolean
  models?: import('./models').Model[]
  ready: boolean
  label: string
  version: string
}
export type Run = Pick<Request, 'author' | 'mode'> & {
  cast?: Cast
  context?: Request['context']
  id: string
  created: number
  title: string
  state: 'running' | 'done' | 'failed' | 'stopped'
  error: string
}
export type Message = { sender: Provider | 'user'; body: string; created: number }
export type Snapshot = import('./skills').Runtime & {
  rejected?: string[]
  build: import('./beta').Build
  rooms: Room[]
  team: Team
  runs: Run[]
  activeTask?: string
  active: Provider | null
  preview: string
  providers: Record<Provider, Status>
}
export const terminalAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('open'), id: z.uuid(), shell: z.string().min(1).max(40) }),
  z.strictObject({ type: z.literal('write'), id: z.uuid(), data: z.string().min(1).max(65536) }),
  z.strictObject({
    type: z.literal('resize'),
    id: z.uuid(),
    cols: z.int().min(2).max(500),
    rows: z.int().min(1).max(250),
  }),
  z.strictObject({ type: z.literal('close'), id: z.uuid() }),
])
export type TerminalAction = z.infer<typeof terminalAction>
export type TerminalEvent = { id: string; data: string } | { id: string; exitCode: number }
import type { Task, Save } from './tasks'
import type { Action } from './plan'
import type { Edit, Note, Index } from './memory'
import type { ProjectApi } from './project'
export interface Bridge extends ProjectApi {
  onPreview(callback: (text: string) => void): () => void
  importNotes(text: string): Promise<number>
  exportNotes(refs: { id: string; version: number }[]): Promise<string>
  notes(input: { query?: string; archived?: boolean }): Promise<Index[]>
  readNote(input: { id: string; version?: number }): Promise<Note>
  editNote(input: Edit): Promise<Note | null>
  dashboard(): Promise<import('./dashboard').Dashboard>
  graph(): Promise<import('./graph').Atlas>
  pauseTask(id: string): Promise<void>
  decide(input: import('./tasks').Decision): Promise<Task>
  runTask(action: Action): Promise<void>
  tasks(): Promise<Task[]>
  saveTask(input: Save): Promise<Task>
  createRoom(input: { title: string; members: string[] }): Promise<string>
  readRoom(id: string): Promise<Letter[]>
  manualChat(input: import('./chat').ManualInput): Promise<{ id: string; copied: boolean }>
  post(input: Post): Promise<void>
  saveTeam(action: TeamAction): Promise<void>
  shells(): Promise<{ names: string[]; cwd: string }>
  terminal(action: TerminalAction): Promise<void>
  listen(fn: (event: TerminalEvent) => void): () => void
  snapshot(): Promise<Snapshot>
  messages(id: string): Promise<Message[]>
  refresh(): Promise<void>
  start(input: Request): Promise<string>
  stop(): Promise<void>
  subscribe(callback: () => void): () => void
}
