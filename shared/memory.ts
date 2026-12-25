import { z } from 'zod'
import type { Agent, Team } from './api'
export const scopes = [
  'Projekt',
  'Agent',
  'Position',
  'Organisation',
  'Präferenzen',
  'Entscheidung',
] as const
const ids = z
  .array(z.uuid())
  .max(80)
  .refine((a) => a.length === new Set(a).size, 'Doppelte Auswahl.')
export const entry = z.strictObject({
  title: z.string().trim().min(1).max(140),
  body: z.string().trim().min(1).max(64000),
  summary: z.string().trim().max(4000).default(''),
  source: z.string().trim().max(1200).default(''),
  tags: z.array(z.string().trim().min(1).max(48)).max(25).default([]),
  scope: z.enum(scopes).default('Projekt'),
  owner: z.union([z.literal(''), z.uuid()]).default(''),
  grants: ids.default([]),
  visible: z.boolean().default(false),
  links: ids.default([]),
  archived: z.boolean().default(false),
})
export type Entry = z.infer<typeof entry>
export type Note = Entry & { id: string; version: number; updated: number }
export type Index = Omit<Note, 'body' | 'summary' | 'source'>
export const lookup = z.strictObject({
  query: z.string().max(200).default(''),
  archived: z.boolean().default(false),
})
export const ref = z.strictObject({ id: z.uuid(), version: z.int().positive() })
export const editNote = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('save'), base: ref.optional(), form: entry }),
  z.strictObject({ type: z.literal('delete'), base: ref }),
])
export type Edit = z.infer<typeof editNote>
export const blank = (): Entry => ({
  ...entry.parse({ title: 'Neu', body: 'Neu' }),
  title: '',
  body: '',
})
export function inScope(n: Pick<Entry, 'scope' | 'owner'>, a: Agent, team: Team) {
  const position = team.positions.find((p) => p.id === a.position)
  return (
    !!position &&
    a.state === 'active' &&
    (n.scope === 'Agent'
      ? n.owner === a.id
      : n.scope === 'Position'
        ? n.owner === position.id
        : n.scope === 'Organisation'
          ? n.owner === position.unit
          : true)
  )
}
export function fields(n: Note): Entry {
  const { id, version, updated, ...form } = n
  return form
}
export const maxBytes = 5 * 1024 * 1024
export const exportRefs = z.array(ref).min(1).max(500)
export const fileSchema = z.strictObject({
  format: z.literal('nexus-knowledge-1'),
  items: z
    .array(
      entry
        .pick({
          title: true,
          body: true,
          source: true,
          summary: true,
          tags: true,
          links: true,
          scope: true,
        })
        .extend({ id: z.uuid() }),
    )
    .min(1)
    .max(500),
})
export const contextNotes = z
  .array(ref.extend({ summary: z.boolean() }))
  .min(1)
  .max(8)
  .refine((rows) => new Set(rows.map((n) => n.id)).size === rows.length)
export type Notes = z.infer<typeof contextNotes>
