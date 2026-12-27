import { z } from 'zod'
import type { Agent } from './api'
import { local, type Level } from './models'
import type { Runtime } from './skills'
import type { Form } from './tasks'

export const tiers = ['low', 'medium', 'high'] as const
export const routing = z.strictObject({
  localOnly: z.boolean(),
  vote: z.enum(['level', 'switch']).optional(),
  pool: z
    .array(z.strictObject({ id: z.uuid(), tier: z.enum(tiers), effort: z.boolean() }))
    .max(32)
    .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
})
export function calculation(t: Form, runtime: Runtime) {
  if (
    !t.routing ||
    t.owner ||
    t.reviewer ||
    t.description.trim() ||
    t.subtasks.trim() ||
    t.skillIds?.some((s) => s !== 'math') ||
    !runtime.skills?.some((s) => s.id === 'math')
  )
    return
  const m =
    /^(?:(?:was ist|berechne|rechne)\s+)?(-?\d{1,7})\s*([+\-×*x÷/])\s*(-?\d{1,7})\s*[?=]?$/i.exec(
      t.title.trim(),
    )
  if (!m) return
  const a = Number(m[1]),
    b = Number(m[3])
  const result =
    m[2] === '+' ? a + b : m[2] === '-' ? a - b : ['/', '÷'].includes(m[2]) ? a / b : a * b
  if (!Number.isFinite(result)) throw Error('Division durch null. Bitte Aufgabe prüfen.')
  return String(result)
}
export function complexity(t: Form, line: string, review = false) {
  const text = line + ' ' + t.description
  if (
    review ||
    text.length > 3000 ||
    t.depends.length >= 3 ||
    /architektur|sicherheit|migration|komplex|abhängigkeit|race condition|risiko/i.test(text)
  )
    return 2
  if (
    text.length > 500 ||
    t.depends.length ||
    /code|entwick|modul|debug|implement|fehler|analys|planen|testfall/i.test(text)
  )
    return 1
  return 0
}
export function eligible(t: Form, a: Agent, r: Runtime) {
  const p = a.provider
  if (local(p) && r.providers && !r.providers[p].models?.some((m) => m.name === a.model))
    return false
  if (!t.routing) return true
  if (t.routing.localOnly && !local(p)) return false
  if (t.usd && p !== 'claude') return false
  return t.routing.pool.some((x) => x.id === a.id) || a.id === t.owner || a.id === t.reviewer
}
export function distance(t: Form, a: Agent, target: number) {
  if (!t.routing) return 0
  const tier = tiers.indexOf(t.routing.pool.find((x) => x.id === a.id)?.tier ?? 'medium')
  return tier === target ? 0 : tier > target ? tier - target : 3 + target - tier
}
export function routeStep(t: Form, a: Agent, line: string, review: boolean, r: Runtime) {
  const target = complexity(t, line, review)
  const status = r.providers?.[a.provider]
  const entry = t.routing?.pool.find((x) => x.id === a.id)
  const values = local(a.provider)
    ? status?.models?.find((m) => m.name === a.model)?.levels
    : status?.effort
      ? [...tiers]
      : []
  const supported: Level[] = entry?.effort && values ? values : []
  const options: Level[] = [false, ...tiers, true]
  const levels = options.filter((v) => supported.includes(v))
  const level = levels.includes(tiers[target])
    ? tiers[target]
    : levels.includes(target > 0)
      ? target > 0
      : undefined
  const higher = level === undefined ? undefined : levels[levels.indexOf(level) + 1]
  const reason = review
    ? 'Abnahme'
    : target === 2
      ? 'Komplexität oder Risiko'
      : target === 1
        ? 'Mehrstufige Arbeit'
        : 'Kurzer Einzelauftrag'
  return {
    level,
    higher,
    reason: (t.owner || review ? 'Fest · ' : '') + reason + ' · Ziel ' + tiers[target],
  }
}
const request = z.strictObject({
  nexus: z.literal('raise'),
  reason: z.string().trim().min(1).max(180),
})
const ballot = z.strictObject({
  nexus: z.enum(['approve', 'decline']),
  reason: z.string().trim().min(1).max(180),
})
export function decision(text: string) {
  try {
    return ballot.parse(JSON.parse(text))
  } catch {
    return undefined
  }
}
export function proposal(text: string) {
  try {
    return request.parse(JSON.parse(text))
  } catch {
    return undefined
  }
}
