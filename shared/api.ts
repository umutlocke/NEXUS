import { local, paidApi } from './models'
import { validLocalModelId } from './local-models'
import { z } from 'zod'
import { clearName, clearText, steeringCount } from './text'
import type { Room, Letter, Post, RoomPage, RoomWindow } from './chat'

export const provider = z.enum([
  'codex',
  'claude',
  'ollama',
  'studio',
  'openai',
  'anthropic',
  'compatible',
])
export type Provider = z.infer<typeof provider>
const label = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[^\r\n\t\0]+$/)
  .refine((value) => !/[\uD800-\uDFFF]/u.test(value) && clearName(value))
export const modelId = z
  .string()
  .trim()
  .max(100)
  .regex(/^(?:[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\[1m\])?)?$/)
export const profileModelId = z.string().trim().max(100)
/** Local providers accept their documented identifier formats; other providers keep modelId. */
export function validProfileModel(provider: Provider, model: string) {
  return local(provider)
    ? model === '' || validLocalModelId(provider, model)
    : modelId.safeParse(model).success
}
/** Validates and trims a model value for one provider outside the Zod profile schema. */
export function parseProfileModel(provider: Provider, model = '') {
  const value = profileModelId.parse(model)
  if (!validProfileModel(provider, value)) throw Error('Ungültige Modellkennung.')
  return value
}
export const permission = z.enum(['allow', 'ask', 'deny'])
export type Permission = z.infer<typeof permission>
export const rightKeys = [
  'online',
  'review',
  'context',
  'contact',
  'filesRead',
  'filesCreate',
  'filesEdit',
  'filesDelete',
  'terminal',
  'processes',
  'git',
  'installation',
  'delegation',
  'knowledge',
  'paidModels',
] as const
export const right = z.enum(rightKeys)
export type Right = (typeof rightKeys)[number]
export const policy = z.strictObject({
  online: permission,
  review: permission,
  context: permission,
  contact: permission.default('ask'),
  filesRead: permission.default('deny'),
  filesCreate: permission.default('deny'),
  filesEdit: permission.default('deny'),
  filesDelete: permission.default('deny'),
  terminal: permission.default('deny'),
  processes: permission.default('deny'),
  git: permission.default('deny'),
  installation: permission.default('deny'),
  delegation: permission.default('deny'),
  knowledge: permission.default('deny'),
  paidModels: permission.default('deny'),
})
export type Policy = z.infer<typeof policy>
export const initialPolicy: Policy = {
  online: 'ask',
  review: 'ask',
  context: 'ask',
  contact: 'ask',
  filesRead: 'deny',
  filesCreate: 'deny',
  filesEdit: 'deny',
  filesDelete: 'deny',
  terminal: 'deny',
  processes: 'deny',
  git: 'deny',
  installation: 'deny',
  delegation: 'deny',
  knowledge: 'deny',
  paidModels: 'deny',
}
export const rules: Record<Right, string> = {
  online: 'Internetzugriff für Online-Modelle',
  review: 'Am Review teilnehmen',
  context: 'Frühere Nachrichten übertragen',
  contact: 'Andere Agenten kontaktieren',
  filesRead: 'Dateien lesen',
  filesCreate: 'Dateien anlegen',
  filesEdit: 'Dateien bearbeiten',
  filesDelete: 'Dateien löschen',
  terminal: 'Terminal verwenden',
  processes: 'Programme starten',
  git: 'Git verwenden',
  installation: 'Abhängigkeiten installieren',
  delegation: 'Aufgaben delegieren',
  knowledge: 'Wissen bearbeiten',
  paidModels: 'Kostenpflichtige Modelle verwenden',
}
/** Rechte ohne zugehörige Agentenfunktion. Mit der ersten Prüfstelle hier entfernen. */
export const unusedRights: readonly Right[] = [
  'filesCreate',
  'filesDelete',
  'terminal',
  'processes',
  'git',
  'installation',
  'knowledge',
]
/** Abweichungen je Projekt gelten nur für Dateivorschläge. Chats und Aufgaben haben kein Projekt. */
export const proposalRights: readonly Right[] = ['online', 'context', 'filesRead', 'filesEdit']
export const rightsHint = 'Ändern unter „Agenten verwalten“ → „Positionen & Rechte“.'
export const lifecycle = z.enum(['active', 'inactive', 'archived'])
export type Unit = { id: string; name: string; parent: string | null }
export type Position = {
  id: string
  name: string
  unit: string | null
  policy: Policy
  brief?: string
}
const profileBase = z.strictObject({
  name: label,
  provider,
  instructions: z
    .string()
    .trim()
    .max(2000)
    .refine((value) => !value.includes('\0') && !steeringCount(value)),
  model: profileModelId,
})
const checkProfileModel = (
  profile: { provider: Provider; model: string },
  ctx: z.RefinementCtx,
) => {
  if (!validProfileModel(profile.provider, profile.model))
    ctx.addIssue({ code: 'custom', path: ['model'], message: 'Ungültige Modellkennung.' })
}
export const profileData = profileBase.superRefine(checkProfileModel)
/** Profile file entries may omit instructions; the provider rule stays identical. */
export const profileFileData = z
  .strictObject({ ...profileBase.shape, instructions: profileBase.shape.instructions.optional() })
  .superRefine(checkProfileModel)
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
  profileData.safeExtend({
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
const sender = z.enum([
  'user',
  'codex',
  'claude',
  'ollama',
  'studio',
  'openai',
  'anthropic',
  'compatible',
])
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
export const request = z
  .strictObject({
    prompt: z.string().trim().min(1).max(12000),
    author: provider,
    mode: z.enum(['direct', 'review']),
    context: selection.optional(),
    knowledge: contextNotes.optional(),
    vault: z
      .string()
      .trim()
      .min(1)
      .max(24000)
      // Only what the picker can show may be sent.
      .refine(clearText)
      .optional(),
    agents: z
      .strictObject({
        codex: z.uuid().optional(),
        claude: z.uuid().optional(),
        ollama: z.uuid().optional(),
        studio: z.uuid().optional(),
        openai: z.uuid().optional(),
        anthropic: z.uuid().optional(),
        compatible: z.uuid().optional(),
      })
      .optional(),
  })
  .refine((r) => !paidApi(r.author) || r.mode === 'direct', {
    message: 'API nur im Direktauftrag.',
  })
export type Request = z.infer<typeof request>
/** The same right covers earlier messages and notes. The question names what is sent. */
export const askText = (check: keyof Policy, vault?: string) =>
  check === 'context' && vault ? 'Obsidian-Notiz an lokales Modell übertragen' : rules[check]
export const other = (p: Provider): Provider =>
  (
    ({
      codex: 'claude',
      claude: 'codex',
      ollama: 'studio',
      studio: 'ollama',
      openai: 'openai',
      anthropic: 'anthropic',
      compatible: 'compatible',
    }) as const
  )[p]
// An explicit second profile fixes the destination across follow-ups and restarts.
// Legacy runs without a second profile retain their original default pair.
export const reviewOptions = (author: Provider) =>
  provider.options.filter((p) => p !== author && !paidApi(p) && !paidApi(author))
export function reviewer(author: Provider, cast?: Cast) {
  return reviewOptions(author).find((p) => cast?.[p]) ?? other(author)
}
export type Status = {
  effort?: boolean
  effortLevels?: Array<'low' | 'medium' | 'high'>
  customModel?: boolean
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
  emergency: import('./emergency').Emergency
  queue: import('./queue').QueueView
  active: Provider | null
  preview: string
  providers: Record<Provider, Status>
}
export const terminalAction = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('open'),
    id: z.uuid(),
    shell: z.string().min(1).max(40),
    project: z.uuid().optional(),
  }),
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
import type { ManifestApi } from './manifest'
import type { SkillApi } from './skill-editor'
import type { ExchangeApi } from './exchange'
export interface Bridge extends ProjectApi, ManifestApi, SkillApi, ExchangeApi {
  worktreeList(project: string): Promise<import('./worktrees').Worktree[]>
  worktreeCreate(
    input: import('./worktrees').WorktreeCreateRequest,
  ): Promise<import('./worktrees').Worktree[]>
  worktreeCompare(
    input: import('./worktrees').WorktreeCompareRequest,
  ): Promise<import('./worktrees').WorktreeCompare>
  worktreeAdopt(
    input: import('./worktrees').WorktreeAdoptRequest,
  ): Promise<import('./worktrees').WorktreeAdoptResult>
  worktreeRemovePreview(
    input: import('./worktrees').WorktreeRemovePreviewRequest,
  ): Promise<import('./worktrees').WorktreeRemovePreview>
  worktreeRemove(
    input: import('./worktrees').WorktreeRemoveRequest,
  ): Promise<import('./worktrees').WorktreeRemoveResult>
  teamConnect(login: import('./collab').Login): Promise<import('./collab').Space>
  teamExchange(command: import('./collab').Command): Promise<import('./collab').Space | null>
  teamDisconnect(): Promise<void>
  queueAction(action: import('./queue').QueueAction): Promise<void>
  /** False if nothing was shown, because the window is in front or the system has no alerts. */
  notify(kind: import('./alerts').AlertKind): Promise<boolean>
  /** Zoom of the whole window. Without a value it only reads. */
  scale(factor?: number): number
  resumeJob(id: string): Promise<void>
  halt(): Promise<void>
  releaseHalt(): Promise<void>
  inspectProcesses(): Promise<void>
  endLeftovers(): Promise<void>
  previewRemoval(days: import('./retention').Age): Promise<import('./retention').Removal>
  removeHistory(days: import('./retention').Age): Promise<import('./retention').Removal | null>
  setCompatible(config: import('./compatible').CompatibleSettings): Promise<void>
  setAnthropic(enabled: boolean): Promise<void>
  setOpenAI(enabled: boolean): Promise<void>
  secretStates(): Promise<import('./secrets').SecretState[]>
  saveSecret(slot: import('./secrets').Slot): Promise<import('./secrets').SecretState[]>
  removeSecret(slot: import('./secrets').Slot): Promise<import('./secrets').SecretState[]>
  profileBackup(
    action: import('./backup').ProfileAction,
  ): Promise<import('./backup').ProfileResult | null>
  onPreview(callback: (text: string) => void): () => void
  importNotes(text: string): Promise<number>
  exportNotes(refs: { id: string; version: number }[]): Promise<string>
  notes(input: { query?: string; archived?: boolean }): Promise<Index[]>
  readNote(input: { id: string; version?: number }): Promise<Note>
  editNote(input: Edit): Promise<Note | null>
  searchResults(input: import('./results').Search): Promise<import('./results').Matches>
  bookmark(input: import('./results').Bookmark): Promise<void>
  assignProject(input: import('./results').Assignment): Promise<void>
  rateCall(r: import('./ratings').Rating): Promise<void>
  usageOverview(query: import('./usage').UsageQuery): Promise<import('./usage').Overview>
  saveUsageRule(rule: import('./usage').Rule): Promise<void>
  geminiVersion(): Promise<string>
  dashboard(): Promise<import('./dashboard').Dashboard>
  graph(): Promise<import('./graph').Atlas>
  graphTexts(ids: string[]): Promise<import('./graph').Texts>
  pauseTask(id: string): Promise<void>
  decide(input: import('./tasks').Decision): Promise<Task>
  runTask(action: Action): Promise<void>
  taskCards(): Promise<import('./tasks').TaskCard[]>
  readTask(id: string): Promise<Task>
  tasks(): Promise<Task[]>
  saveTask(input: Save): Promise<Task>
  createRoom(input: { title: string; members: string[] }): Promise<string>
  readRoom(id: string): Promise<Letter[]>
  readWindow(input: RoomWindow): Promise<RoomPage>
  pinnedLetters(room: string): Promise<import('./chat').Pinned[]>
  findLetters(input: import('./chat').Lookup): Promise<import('./chat').Found>
  manualChat(input: import('./chat').ManualInput): Promise<{ id: string; copied: boolean }>
  post(input: Post): Promise<void>
  saveTeam(action: TeamAction): Promise<void>
  onboarding(
    action: import('./onboarding').OnboardingAction,
  ): Promise<import('./onboarding').Onboarding>
  shells(): Promise<import('./terminal').TerminalOptions>
  terminal(action: TerminalAction): Promise<void>
  listen(fn: (event: TerminalEvent) => void): () => void
  snapshot(): Promise<Snapshot>
  messages(id: string): Promise<Message[]>
  releasePage(channel: 'stable' | 'beta' | 'dev'): Promise<void>
  updateApp(input: import('./update').UpdateRequest): Promise<import('./update').UpdateResult>
  restartApp(): Promise<boolean>
  refresh(): Promise<void>
  start(input: Request): Promise<string>
  stop(): Promise<void>
  subscribe(callback: () => void): () => void
}
