import { tiers, calculation, complexity, distance, eligible, routeStep } from './router'
import { local } from './models'
import { z } from 'zod'
import { rightKeys, type Team, type Provider, type Policy } from './api'
import type { Runtime } from './skills'
import { selectSkillsForTask, type SkillSelection } from './skill-selection'
import type { Form } from './tasks'
export const taskAction = z.strictObject({
  id: z.uuid(),
  version: z.int().positive(),
  type: z.enum(['start', 'resume']),
  plan: z.string().max(80000),
})
export type Action = z.infer<typeof taskAction>
const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu))
export type SkillStep = {
  line: string
  agent: { provider: Provider; model: string; instructions: string }
  role: { name: string; brief?: string; policy: Policy }
}
/** Gemeinsame Auswahl für Vorschau und Ausführung. Nur aktive und passende Skills werden gewählt. */
export function skillSelectionForStep(t: Form, step: SkillStep, runtime: Runtime = {}): SkillSelection {
  const allowedRights = rightKeys.filter((right) => step.role.policy[right] === 'allow')
  return selectSkillsForTask(runtime.skills ?? [], {
    title: t.title,
    description: t.description,
    criteria: t.criteria,
    line: step.line,
    auto: !!t.suggest,
    manualIds: t.skillIds ?? [],
    excludedIds: t.skillExclusions ?? [],
    provider: step.agent.provider,
    model: step.agent.model,
    ...(runtime.providers ? { providers: runtime.providers } : {}),
    allowedRights,
    role: {
      name: step.role.name,
      ...(step.role.brief ? { brief: step.role.brief } : {}),
      instructions: step.agent.instructions,
    },
  })
}
export function plan(t: Form, team: Team, ready: (p: Provider) => boolean, runtime: Runtime = {}) {
  if (t.routing?.vote && !t.reviewer) throw Error('Für die Abstimmung ein Prüfprofil wählen.')
  if (calculation(t, runtime) !== undefined) return []
  const lines = t.subtasks
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  if (lines.length > 8) throw Error('Maximal acht Unteraufgaben pro Lauf.')
  if (!lines.length) lines.push(t.title)
  const pool = team.agents.flatMap((agent) => {
    const role = team.positions.find((r) => r.id === agent.position)
    return role &&
      (local(agent.provider) ? !!agent.model : role.policy.online !== 'deny') &&
      agent.state === 'active' &&
      eligible(t, agent, runtime) &&
      ready(agent.provider)
      ? [{ agent, role }]
      : []
  })
  const steps = lines.map((line) => {
    const terms = words(line + ' ' + t.title + ' ' + t.description)
    const target = complexity(t, line)
    const ranked = pool
      .filter((x) => x.agent.id !== t.reviewer && (!t.owner || x.agent.id === t.owner))
      .map((x) => {
        const tokens = words([x.agent.name, x.role.name, x.agent.instructions].join(' '))
        return { ...x, score: [...tokens].filter((w) => terms.has(w)).length }
      })
      .sort(
        (a, b) => distance(t, a.agent, target) - distance(t, b.agent, target) || b.score - a.score,
      )
    if (!ranked.length)
      throw Error('Kein zulässiges Profil. Auswahl, Rechte und Verfügbarkeit prüfen.')
    const { agent, role } = ranked[0]
    return { agent, role, line, review: false }
  })
  if (t.reviewer) {
    const reviewer = pool.find((x) => x.agent.id === t.reviewer)
    if (!reviewer) throw Error('Prüfprofil nicht verfügbar.')
    steps.push({
      ...reviewer,
      line: 'Prüfe alle Beiträge anhand der Kriterien. Benenne Widersprüche und fasse das Ergebnis zusammen.',
      review: true,
    })
  }
  return steps.map((step) => {
    const selected = skillSelectionForStep(t, step, runtime).selected
    const config = t.routing
    const rank = (id: string) =>
      tiers.indexOf(config?.pool.find((p) => p.id === id)?.tier ?? 'medium')
    const next =
      config?.vote === 'switch' &&
      !step.review &&
      !t.owner &&
      step.role.policy.delegation !== 'deny'
        ? pool
            .filter(
              (x) =>
                x.agent.id !== t.reviewer &&
                rank(x.agent.id) > rank(step.agent.id) &&
                (x.agent.provider !== step.agent.provider || x.agent.model !== step.agent.model) &&
                (['context', 'contact', 'review'] as const).every(
                  (k) => x.role.policy[k] !== 'deny',
                ),
            )
            .sort((a, b) => rank(a.agent.id) - rank(b.agent.id))[0]
        : undefined
    return {
      ...step,
      ...(next
        ? {
            alternative: {
              ...next,
              level: routeStep(t, next.agent, step.line, false, runtime).level,
            },
          }
        : {}),
      ...(t.routing ? { route: routeStep(t, step.agent, step.line, step.review, runtime) } : {}),
      ...(selected.length
        ? {
            skills: selected.map(({ id, version, revision }) => ({ id, version, revision })),
          }
        : {}),
    }
  })
}
export type Steps = ReturnType<typeof plan>
