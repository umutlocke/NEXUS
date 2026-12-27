import { z } from 'zod'
export const skillId = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/)
export const meta = z.strictObject({
  id: skillId,
  name: z.string().trim().min(1).max(64),
  description: z.string().trim().min(1).max(200),
  version: z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/),
  keywords: z.array(z.string().trim().min(2).max(40)).max(12),
})
export type Skill = z.infer<typeof meta> & { body: string; revision: string }
export type Runtime = {
  skills?: Skill[]
  providers?: Record<import('./api').Provider, import('./api').Status>
}
export function applies(s: Skill, line: string) {
  return s.keywords.some((k) => line.toLowerCase().includes(k.toLowerCase()))
}
export function selectSkills(
  ids: string[] = [],
  automatic = false,
  line: string,
  catalog: Skill[] = [],
) {
  if (ids.some((id) => !catalog.some((s) => s.id === id)))
    throw Error('Skill fehlt. Auswahl prüfen.')
  const selected = catalog.filter((s) => ids.includes(s.id) || (automatic && applies(s, line)))
  if (selected.length > 5) throw Error('Maximal fünf Skills pro Schritt.')
  return selected.map(({ id, version, revision }) => ({ id, version, revision }))
}
