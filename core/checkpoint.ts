import { policy } from '../shared/api'
import type { Steps } from '../shared/plan'
import type { Task } from '../shared/tasks'

/** Recorded when the replacement works because the working profile could not be reached. */
export const unreachable = 'Arbeitsprofil nicht erreichbar'

type Step = Steps[number]
function parse(text: string): Steps {
  const steps: unknown = JSON.parse(text)
  return Array.isArray(steps) ? steps : []
}
/** Rights an older version did not know get the value the upgrade gives them. */
const person = ({ agent, role }: Pick<Step, 'agent' | 'role'>) => [
  agent.id,
  agent.provider,
  agent.model,
  agent.instructions,
  role.id,
  role.name,
  policy.parse(role.policy),
]
/**
 * What the saved results depend on. Levels and reasons are left out, they are chosen again and
 * their wording changes between versions.
 */
const core = (steps: Steps, outage: boolean, revisions: boolean) =>
  JSON.stringify(
    steps.map((step) => [
      person(step),
      step.line,
      step.review,
      step.skills?.map((s) => [s.id, s.version, revisions && s.revision]),
      step.fallback && person(step.fallback),
      // After an outage the working profile may be offline or back again.
      outage || [!!step.offline, step.alternative && person(step.alternative)],
    ]),
  )
/** True if the saved results belong to this plan. */
export function continues({ plan, outage }: NonNullable<Task['checkpoint']>, current: string) {
  if (plan === current) return true
  const saved = parse(plan)
  // Before schema 10 a plan did not name the revision of a skill.
  const revisions = saved.some((step) => step.skills?.some((s) => s.revision))
  return (
    !!saved.length && core(saved, !!outage, revisions) === core(parse(current), !!outage, revisions)
  )
}
/** The working profile of the open step that failed last. */
export function failed({ checkpoint, outputs }: Task) {
  return checkpoint?.outage ? parse(checkpoint.plan)[outputs?.length ?? 0]?.agent : undefined
}
