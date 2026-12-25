import { z } from 'zod'

export const provider = z.enum(['codex', 'claude'])
export type Provider = z.infer<typeof provider>
const sender = z.enum(['user', 'codex', 'claude'])
export const contextLimit = 48000
const selection = z.strictObject({
  source: z.uuid(),
  senders: z
    .array(sender)
    .min(1)
    .max(3)
    .refine((items) => new Set(items).size === items.length),
})
export const request = z.strictObject({
  prompt: z.string().trim().min(1).max(12000),
  author: provider,
  mode: z.enum(['direct', 'review']),
  context: selection.optional(),
})
export type Request = z.infer<typeof request>
export const other = (p: Provider): Provider => (p === 'codex' ? 'claude' : 'codex')
export type Status = { ready: boolean; label: string; version: string }
export type Run = Pick<Request, 'author' | 'mode'> & {
  context?: Request['context']
  id: string
  created: number
  title: string
  state: 'running' | 'done' | 'failed' | 'stopped'
  error: string
}
export type Message = { sender: Provider | 'user'; body: string; created: number }
export type Snapshot = {
  runs: Run[]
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
export interface Bridge {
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
