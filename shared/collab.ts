import { z } from 'zod'
export const roles = ['Inhaber', 'Mitglied', 'Leser'] as const
const name = z.string().trim().min(1).max(64)
export const identity = z.strictObject({ name, role: z.enum(roles) })
export type Identity = z.infer<typeof identity>
export const kinds = ['Dokument', 'Aufgabe', 'Wissen', 'Ergebnis', 'Agentenprofil'] as const
export const draft = z.strictObject({
  id: z.uuid(),
  version: z.int().nonnegative(),
  kind: z.enum(kinds),
  title: z.string().trim().min(1).max(140),
  body: z.string().max(12000),
  done: z.boolean(),
  owner: z.string().max(64),
})
export type Draft = z.infer<typeof draft>
export const entry = draft.extend({ updated: z.int().positive(), editor: name })
export type Entry = z.infer<typeof entry>
const post = z.strictObject({ id: z.uuid(), text: z.string().trim().min(1).max(2000) })
export const snapshot = z.strictObject({
  messages: z.array(post.extend({ author: name, created: z.int().positive() })).max(100),
  space: name,
  me: identity,
  members: z.array(identity).min(1).max(100),
  items: z.array(entry).max(100),
})
export type Space = z.infer<typeof snapshot>
export const command = z.discriminatedUnion('action', [
  post.extend({ action: z.literal('post') }),
  z.strictObject({ action: z.literal('read') }),
  z.strictObject({ action: z.literal('write'), item: draft }),
  z.strictObject({ action: z.literal('remove'), id: z.uuid(), version: z.int().positive() }),
])
export const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
export const origin = z
  .string()
  .trim()
  .max(512)
  .refine((s) => {
    try {
      const u = new URL(s)
      return (
        !u.username &&
        !u.password &&
        !u.search &&
        !u.hash &&
        u.pathname === '/' &&
        (u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === '127.0.0.1'))
      )
    } catch {
      return false
    }
  })
export const access = z.strictObject({ origin, token, command })
export type Access = z.infer<typeof access>
export const connection = z.strictObject({ origin, token })
export type Login = z.infer<typeof connection>
export type Command = z.infer<typeof command>
export const unconfirmed =
  'Keine Antwort vom Teamserver. Die Änderung ist möglicherweise schon gespeichert. NEXUS prüft das beim nächsten Abgleich.'
/** Whether the server already holds this change of the signed-in member, for example after a lost answer. */
export function landed(space: Space, input: Command) {
  if (input.action === 'post')
    return space.messages.some(
      (m) => m.id === input.id && m.author === space.me.name && m.text === input.text.trim(),
    )
  if (input.action === 'remove') return !space.items.some((i) => i.id === input.id)
  if (input.action !== 'write') return false
  const parsed = draft.safeParse(input.item)
  const saved = space.items.find((i) => i.id === input.item.id)
  if (!parsed.success || !saved) return false
  const { version, ...wanted } = parsed.data
  return (
    saved.version === version + 1 &&
    saved.editor === space.me.name &&
    Object.entries(wanted).every(([key, value]) => saved[key as keyof Entry] === value)
  )
}
