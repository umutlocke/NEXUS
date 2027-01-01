import { z } from 'zod'
import { clearName, clearText } from './text'
import type { Provider, Right } from './api'

/** Ein Skill besteht aus einer JSON-Kopfzeile und einem Markdown-Inhalt. */
export const skillId = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/)
export const skillVersion = z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/)
export const skillMaxBytes = 8192
export const skillMaxBody = 4000
export const skillMaxPackageBytes = 5 * 1024 * 1024
export const skillMaxItems = 500

const providerNames = ['codex', 'claude', 'ollama', 'studio', 'openai', 'anthropic', 'compatible'] as const satisfies readonly Provider[]
const rightNames = [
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
] as const satisfies readonly Right[]

function wellFormed(value: string) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      i++
    } else if (code >= 0xdc00 && code <= 0xdfff) return false
  }
  return true
}
const cleanText = (value: string) => wellFormed(value) && clearText(value)
const cleanName = (value: string) => wellFormed(value) && clearName(value)
const badText = 'Ungültige Steuer- oder Tarnzeichen im Text.'
const text = (min: number, max: number, name = false) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine(name ? cleanName : cleanText, badText)

export const skillCategory = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine(cleanName, badText)
export const skillScope = z.enum(['global', 'project'])
export const skillProject = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/i)
export const skillCompatibility = z
  .strictObject({
    /** Leer oder nicht gesetzt bedeutet: für alle Anbieter geeignet. */
    providers: z.array(z.enum(providerNames)).max(providerNames.length).optional(),
    /** Benötigte Rechte. Sie werden nur angezeigt und nie erhöht. */
    rights: z.array(z.enum(rightNames)).max(rightNames.length).optional(),
    /** Informative Werkzeugnamen. Skills rufen keine Werkzeuge selbst auf. */
    tools: z
      .array(z.string().trim().min(1).max(32).regex(/^[a-z][a-z0-9-]*$/))
      .max(8)
      .optional(),
  })
  .superRefine((value, ctx) => {
    for (const key of ['providers', 'rights', 'tools'] as const) {
      const list = value[key]
      if (list && new Set(list).size !== list.length)
        ctx.addIssue({ code: 'custom', path: [key], message: 'Doppelte Angabe.' })
    }
  })

/** Strenger Kopf. Neue Felder sind optional, bestehende Dateien bleiben gültig. */
export const skillMetaBase = z.strictObject({
  id: skillId,
  name: text(1, 64, true),
  description: text(1, 200, true),
  version: skillVersion,
  keywords: z.array(text(2, 40, true)).max(12),
  category: skillCategory.optional(),
  purpose: text(0, 300).optional(),
  scope: skillScope.optional(),
  project: skillProject.optional(),
  compatibility: skillCompatibility.optional(),
})
const scopeCheck = (value: { scope?: string; project?: string }, ctx: z.RefinementCtx) => {
  if (value.scope === 'project' && !value.project)
    ctx.addIssue({
      code: 'custom',
      path: ['project'],
      message: 'Projektbezogener Skill braucht eine Projektkennung.',
    })
  if (value.scope !== 'project' && value.project)
    ctx.addIssue({
      code: 'custom',
      path: ['project'],
      message: 'Projektkennung nur bei projektbezogenem Skill zulässig.',
    })
}
export const meta = skillMetaBase.superRefine(scopeCheck)
export const skillBody = text(1, skillMaxBody)
export const skillData = skillMetaBase.extend({ body: skillBody }).superRefine(scopeCheck)

export type SkillMeta = z.infer<typeof skillMetaBase>
export type SkillData = z.infer<typeof skillData>
export type Skill = SkillMeta & {
  body: string
  revision: string
  /** Herkunft und Status werden zur Laufzeit ergänzt; Dateien enthalten sie nicht. */
  origin?: 'bundled' | 'own'
  status?: 'active' | 'disabled' | 'archived'
}
export type Runtime = {
  skills?: Skill[]
  providers?: Record<import('./api').Provider, import('./api').Status>
}

export function applies(s: Skill, line: string) {
  return s.keywords.some((k) => line.toLowerCase().includes(k.toLowerCase()))
}

function canonicalMeta(input: SkillMeta): SkillMeta {
  const { body: _body, ...data } = input as SkillMeta & { body?: string }
  const parsed = meta.parse(data)
  const out: SkillMeta = {
    id: parsed.id,
    name: parsed.name,
    description: parsed.description,
    version: parsed.version,
    keywords: [...parsed.keywords],
  }
  if (parsed.category !== undefined) out.category = parsed.category
  if (parsed.purpose !== undefined) out.purpose = parsed.purpose
  if (parsed.scope !== undefined) out.scope = parsed.scope
  if (parsed.project !== undefined) out.project = parsed.project
  if (parsed.compatibility !== undefined) {
    const compatibility: NonNullable<SkillMeta['compatibility']> = {}
    if (parsed.compatibility.providers) compatibility.providers = [...parsed.compatibility.providers]
    if (parsed.compatibility.rights) compatibility.rights = [...parsed.compatibility.rights]
    if (parsed.compatibility.tools) compatibility.tools = [...parsed.compatibility.tools]
    out.compatibility = compatibility
  }
  return out
}

/** Baut die kanonische SKILL.md-Datei. Prüft Grenzen vor dem Schreiben. */
export function buildSkillText(input: SkillData): string {
  const parsed = skillData.parse(input)
  const head = canonicalMeta(parsed as SkillMeta)
  const text = JSON.stringify(head) + '\n\n' + parsed.body.trim() + '\n'
  if (new TextEncoder().encode(text).length > skillMaxBytes)
    throw Error('Skill ist zu groß (maximal 8192 Bytes).')
  return text
}

export type ParsedSkill = { meta: SkillMeta; body: string; text: string; data: SkillData }

/** Liest eine einzelne SKILL.md als unzuverlässige Eingabe. */
export function parseSkillText(raw: string): ParsedSkill {
  if (typeof raw !== 'string') throw Error('Skill ist kein Text.')
  if (raw.includes('\0')) throw Error('Skill enthält unzulässige Nullzeichen.')
  const text = raw.replaceAll('\r\n', '\n').trim()
  if (!text) throw Error('Skill ist leer.')
  if (new TextEncoder().encode(text).length > skillMaxBytes)
    throw Error('Skill ist zu groß (maximal 8192 Bytes).')
  const [head, ...lines] = text.split('\n')
  let data: unknown
  try {
    data = JSON.parse(head)
  } catch {
    throw Error('JSON-Kopfzeile ist ungültig.')
  }
  const checked = meta.safeParse(data)
  if (!checked.success) {
    const issue = checked.error.issues[0]
    throw Error('Ungültige Kopfzeile: ' + (issue?.path.join('.') || 'Eingabe') + ' – ' + issue?.message)
  }
  const body = lines.join('\n').trim()
  if (body.includes('\0')) throw Error('Skill enthält unzulässige Nullzeichen.')
  const full = skillData.safeParse({ ...checked.data, body })
  if (!full.success) {
    const issue = full.error.issues[0]
    throw Error('Ungültiger Skill: ' + (issue?.path.join('.') || 'Inhalt') + ' – ' + issue?.message)
  }
  const canonical = JSON.stringify(canonicalMeta(checked.data)) + '\n\n' + body + '\n'
  if (new TextEncoder().encode(canonical).length > skillMaxBytes)
    throw Error('Skill ist zu groß (maximal 8192 Bytes).')
  return {
    meta: checked.data,
    body,
    text: canonical.trim(),
    data: full.data,
  }
}

/** Vergleicht zwei Fassungen zeilenweise (gleiche, entfernte und neue Zeilen). */
export type DiffLine = { kind: 'same' | 'del' | 'add'; text: string }
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.replaceAll('\r\n', '\n').split('\n')
  const b = after.replaceAll('\r\n', '\n').split('\n')
  if (a.length > 600 || b.length > 600) {
    return [
      ...a.map((text) => ({ kind: 'del' as const, text })),
      ...b.map((text) => ({ kind: 'add' as const, text })),
    ]
  }
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
  const result: DiffLine[] = []
  let i = 0,
    j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      result.push({ kind: 'same', text: a[i] })
      i++
      j++
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      result.push({ kind: 'del', text: a[i] })
      i++
    } else {
      result.push({ kind: 'add', text: b[j] })
      j++
    }
  }
  while (i < a.length) result.push({ kind: 'del', text: a[i++] })
  while (j < b.length) result.push({ kind: 'add', text: b[j++] })
  return result
}

/** Kontext für die vorbereitete Auswahl-Schnittstelle (K11). */
export type SkillContext = {
  line?: string
  project?: string | null
  provider?: Provider
  allowedRights?: readonly Right[]
}
export type SkillMatch = { id: string; version: string; revision: string; reasons: string[] }

/** Prüft Anbieter, Rechte, Projektgrenze und optional Schlüsselwörter. Rechte bleiben unverändert. */
export function skillCompatible(skill: Skill, context: SkillContext = {}) {
  const compatibility = skill.compatibility
  if (
    compatibility?.providers?.length &&
    context.provider &&
    !compatibility.providers.includes(context.provider)
  )
    return false
  if (
    compatibility?.rights?.length &&
    context.allowedRights &&
    !compatibility.rights.every((right) => context.allowedRights!.includes(right))
  )
    return false
  if (skill.scope === 'project' && (!context.project || context.project !== skill.project))
    return false
  return true
}

/** Kandidaten für K11. Gibt Herkunft der Auswahlgründe und die feste Fassung mit. */
export function matchSkills(catalog: Skill[], context: SkillContext = {}): SkillMatch[] {
  return catalog
    .filter((skill) => skillCompatible(skill, context))
    .filter((skill) => context.line === undefined || applies(skill, context.line))
    .map((skill) => {
      const reasons = ['Schlüsselwort']
      if (skill.scope === 'project') reasons.push('Projekt ' + skill.project)
      else reasons.push('global')
      return { id: skill.id, version: skill.version, revision: skill.revision, reasons }
    })
}

export function selectSkills(
  ids: string[] = [],
  automatic = false,
  line: string,
  catalog: Skill[] = [],
  context: SkillContext = {},
) {
  if (ids.some((id) => !catalog.some((s) => s.id === id)))
    throw Error('Skill fehlt. Auswahl prüfen.')
  const automaticIds = automatic
    ? new Set(matchSkills(catalog, { ...context, line }).map((match) => match.id))
    : new Set<string>()
  const selected = catalog.filter((s) => ids.includes(s.id) || automaticIds.has(s.id))
  if (selected.length > 5) throw Error('Maximal fünf Skills pro Schritt.')
  return selected.map(({ id, version, revision }) => ({ id, version, revision }))
}
