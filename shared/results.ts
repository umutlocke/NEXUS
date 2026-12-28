import { z } from 'zod'
export const kinds = ['Auftrag', 'Chat', 'Aufgabe', 'Wissen'] as const
const ref = { kind: z.enum(kinds), id: z.uuid() }
export const assignment = z.strictObject({ ...ref, project: z.union([z.uuid(), z.literal('')]) })
export const lookupResults = z.strictObject({
  query: z.string().max(200),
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
  time: number
  title: string
  agent: string
  version: number
  room: string
  snippet: string
}
export type Matches = { rows: Hit[]; more: boolean }
