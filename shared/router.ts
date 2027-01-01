import { z } from 'zod'
import type { Agent } from './api'
import { local, paidApi, type Level } from './models'
import { matchSkills, type Runtime } from './skills'
import type { Form } from './tasks'

import { capabilities, reportsUsd, tiers } from './capabilities'
export { tiers }
export const routing = z.strictObject({
  localOnly: z.boolean(),
  fallback: z.uuid().optional(),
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
export function demand(t: Form, line: string, review: boolean, r: Runtime) {
  const text = [t.title, line === t.title ? '' : line, t.description, t.criteria].join(' ')
  if (t.skillIds?.some((id) => !r.skills?.some((s) => s.id === id)))
    throw Error('Skill fehlt. Auswahl prüfen.')
  const catalog = (r.skills ?? []).filter((s) => !t.skillExclusions?.includes(s.id))
  const chosen = catalog.filter((s) => t.skillIds?.includes(s.id))
  // An estimate. The final choice also depends on the profile and never exceeds five skills.
  const fitting = t.suggest
    ? matchSkills(catalog, { line }).filter((m) => !t.skillIds?.includes(m.id))
    : []
  const sizes = fitting.map((m) => catalog.find((s) => s.id === m.id)!.body.length)
  const size =
    text.trim().length +
    [...chosen.map((s) => s.body.length), ...sizes].slice(0, 5).reduce((n, x) => n + x, 0)
  const classify = (target: number, reason: string) => ({ target, reason, size })
  if (review) return classify(2, 'Abnahme')
  if (
    /architektur|architecture|sicherheit|security|migration|komplex|abhängigkeit|race condition|risiko|datenschutz|berechtigung/i.test(
      text,
    )
  )
    return classify(2, 'Architektur oder Risiko')
  if (size > 3000 || t.depends.length >= 3)
    return classify(2, 'Großer Kontext oder viele Abhängigkeiten')
  if (
    /code|entwick|modul|debug|implement|fehler|analys|planen|testfall|refactor|vergleich|programmier/i.test(
      text,
    )
  )
    return classify(1, 'Entwicklung oder Analyse')
  if (size > 500 || t.depends.length) return classify(1, 'Umfang oder Abhängigkeiten')
  return classify(
    0,
    /zusammenfass|übersetz|sortier|klassifiz/i.test(text)
      ? 'Kurze Textverarbeitung'
      : 'Kurzer Einzelauftrag',
  )
}
export function complexity(t: Form, line: string, review = false, r: Runtime = {}) {
  return demand(t, line, review, r).target
}
// Cost reporting is not a quote. Prefer no external call, then auditable usage.
export const costRank = (a: Agent) => (local(a.provider) ? 0 : reportsUsd(a.provider) ? 1 : 2)
export function eligible(t: Form, a: Agent, r: Runtime) {
  const p = a.provider
  if (paidApi(p)) return false
  if (r.providers && (!r.providers[p] || !capabilities(p, r.providers[p], a.model).available))
    return false
  if (!t.routing) return true
  if (t.routing.localOnly && !local(p)) return false
  if (t.usd && !reportsUsd(p)) return false
  return t.routing.pool.some((x) => x.id === a.id) || a.id === t.owner || a.id === t.reviewer
}
export function distance(t: Form, a: Agent, target: number) {
  if (!t.routing) return 0
  const tier = tiers.indexOf(t.routing.pool.find((x) => x.id === a.id)?.tier ?? 'medium')
  return tier === target ? 0 : tier > target ? tier - target : 3 + target - tier
}
export function routeStep(t: Form, a: Agent, line: string, review: boolean, r: Runtime) {
  const { target, reason, size } = demand(t, line, review, r)
  const status = r.providers?.[a.provider]
  const entry = t.routing?.pool.find((x) => x.id === a.id)
  const supported = entry?.effort && status ? capabilities(a.provider, status, a.model).levels : []
  const options: Level[] = [false, ...tiers, true]
  const levels = options.filter((v) => supported.includes(v))
  const level = levels.includes(tiers[target])
    ? tiers[target]
    : levels.includes(target > 0)
      ? target > 0
      : undefined
  const higher = level === undefined ? undefined : levels[levels.indexOf(level) + 1]
  const tier = entry?.tier ?? 'medium'
  return {
    level,
    higher,
    reason:
      (t.owner || review ? 'Fest · ' : '') +
      reason +
      ' · Ziel ' +
      tiers[target] +
      (tier !== tiers[target] ? ' · Profil ' + tier : '') +
      ' · ca. ' +
      size +
      ' Zeichen' +
      (review ? ' plus Beiträge' : '') +
      ' · ' +
      (local(a.provider)
        ? 'lokaler Dienst'
        : reportsUsd(a.provider)
          ? 'online, USD nach Aufruf'
          : 'online, Kosten unbekannt'),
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
