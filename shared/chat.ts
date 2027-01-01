import { z } from 'zod'
import type { Agent } from './api'
export const members = z
  .array(z.uuid())
  .min(1)
  .max(8)
  .refine((ids) => new Set(ids).size === ids.length)
export const roomInput = z.strictObject({ title: z.string().trim().min(1).max(80), members })
export const chatInput = z.strictObject({
  room: z.uuid(),
  id: z.uuid(),
  body: z.string().trim().min(1).max(12000),
  targets: members,
  reply: z.uuid().optional(),
  /** Profiles that may read the quoted letter although they neither wrote nor received it. */
  share: members.optional(),
  priority: z.enum(['normal', 'high']),
  chain: z
    .strictObject({ maxCalls: z.int().min(2).max(8), seconds: z.int().min(30).max(900) })
    .optional(),
})
const manualText = z
  .string()
  .max(48000)
  .refine((s) => !!s.trim() && !s.includes('\0'))
export const manualInput = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('request'), room: z.uuid(), body: manualText }),
  z.strictObject({
    type: z.literal('response'),
    room: z.uuid(),
    request: z.uuid(),
    body: manualText,
  }),
])
/** `anchor` keeps one letter in the middle of the window. Without it the newest letters are read. */
export const roomWindow = z.strictObject({
  room: z.uuid(),
  thread: z.uuid().optional(),
  anchor: z.union([z.uuid(), z.literal('start')]).optional(),
})
export type RoomWindow = z.infer<typeof roomWindow>
/** Search inside one room or thread. */
export const letterQuery = z.strictObject({
  room: z.uuid(),
  thread: z.uuid().optional(),
  query: z.string().trim().min(2).max(200),
})
export type Lookup = z.infer<typeof letterQuery>
export const findLimit = 1000
/** Letters that contain the text, newest first. */
export type Found = { ids: string[]; more: boolean }
/** Letters read on each side of the anchor. */
export const windowSide = 60
export type ManualInput = z.infer<typeof manualInput>
export type Post = z.infer<typeof chatInput>
export type Member = Pick<Agent, 'id' | 'name' | 'position' | 'provider'>
export type Room = {
  id: string
  title: string
  members: Member[]
  created: number
  latest?: string | null
}
export type Receipt = {
  message: string
  target: string
  state: 'queued' | 'running' | 'done' | 'failed' | 'stopped' | 'paused'
  error: string
}
export type Letter = {
  plan?: { targets: string[]; maxCalls: number; seconds: number }
  id: string
  room: string
  sender: string
  name: string
  body: string
  created: number
  kind: 'message' | 'answer' | 'handoff' | 'manual' | 'external'
  model: string
  priority: Post['priority']
  reply: string | null
  task: string
  project: string
  attachments: string[]
  receipts: Receipt[]
}
/** A letter with everything its row needs, so the rest of the room can stay in the database. */
export type LetterRow = Letter & {
  quote: string | null
  quoteName: string | null
  quoteTime: number | null
  answered: boolean
  pinned: boolean
}
/** Pinned letters are the saved ones of the results view. Both show the same mark. */
export type Pinned = Pick<Letter, 'id' | 'name' | 'sender' | 'created' | 'body'>
export type RoomPage = { room: string; letters: LetterRow[]; older: boolean; newer: boolean }
