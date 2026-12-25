import { z } from 'zod'

export const provider = z.enum(['codex', 'claude'])
export type Provider = z.infer<typeof provider>
export const request = z.strictObject({
  prompt: z.string().trim().min(1).max(12000),
  author: provider,
  mode: z.enum(['direct', 'review']),
})
export type Request = z.infer<typeof request>
export const other = (p: Provider): Provider => (p === 'codex' ? 'claude' : 'codex')
export type Status = { ready: boolean; label: string; version: string }
export type Run = Pick<Request, 'author' | 'mode'> & {
  id: string
  created: number
  title: string
  state: 'running' | 'done' | 'failed' | 'stopped'
  error: string
}
export type Message = { sender: Provider | 'user'; body: string; created: number }
export type Snapshot = { runs: Run[]; active: Provider | null; providers: Record<Provider, Status> }
export interface Bridge {
  snapshot(): Promise<Snapshot>
  messages(id: string): Promise<Message[]>
  refresh(): Promise<void>
  start(input: Request): Promise<string>
  stop(): Promise<void>
  subscribe(callback: () => void): () => void
}
