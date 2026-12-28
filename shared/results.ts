import { z } from 'zod'
export const kinds = ['Auftrag', 'Chat', 'Aufgabe', 'Wissen'] as const
const ref = { kind: z.enum(kinds), id: z.uuid() }
export const bookmark = z.strictObject({ ...ref, saved: z.boolean() })
export type Bookmark = z.infer<typeof bookmark>
export const assignment = z.strictObject({ ...ref, project: z.union([z.uuid(), z.literal('')]) })
export const lookupResults = z.strictObject({
  query: z.string().max(200),
  saved: z.boolean().optional(),
  room: z.union([z.uuid(), z.literal('')]).optional(),
  agent: z.string().max(120),
  kind: z.union([z.enum(kinds), z.literal('')]),
  project: z.union([z.uuid(), z.literal(''), z.literal('none')]),
  from: z.int().nonnegative(),
  until: z.int().positive(),
  before: z.strictObject({ ...ref, time: z.int().nonnegative() }).optional(),
})
export type Search = z.infer<typeof lookupResults>
export type Assignment = z.infer<typeof assignment>
export type Hit = Assignment & {
  saved: boolean
  time: number
  title: string
  agent: string
  version: number
  room: string
  snippet: string
}
export type Matches = { rows: Hit[]; more: boolean }
