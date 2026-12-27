import { calculation, complexity, distance, eligible, routeStep } from './router'
import { local } from './models'
import { z } from 'zod'
import type { Team, Provider } from './api'
import { selectSkills, type Runtime } from './skills'
import type { Form } from './tasks'
export const taskAction = z.strictObject({
  id: z.uuid(),
  version: z.int().positive(),
  type: z.enum(['start', 'resume']),
  plan: z.string().max(80000),
})
export type Action = z.infer<typeof taskAction>
const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu))
export function plan(t: Form, team: Team, ready: (p: Provider) => boolean, runtime: Runtime = {}) {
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
    const selected = selectSkills(t.skillIds, t.suggest, step.line, runtime.skills)
    return {
      ...step,
      ...(t.routing ? { route: routeStep(t, step.agent, step.line, step.review, runtime) } : {}),
      ...(selected.length ? { skills: selected } : {}),
    }
  })
}
export type Steps = ReturnType<typeof plan>
