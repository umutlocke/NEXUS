import type { Steps } from '../shared/plan'
import type { Task } from '../shared/tasks'

/** Recorded when the replacement works because the working profile could not be reached. */
export const unreachable = 'Arbeitsprofil nicht erreichbar'

const parse = (text: string): Steps => JSON.parse(text)
/** People, roles, steps and replacement. Leaves out what only depends on who can be reached. */
const core = (text: string) =>
  JSON.stringify(parse(text).map(({ offline: _o, alternative: _a, route: _r, ...step }) => step))
/**
 * True if the saved results belong to this plan. After an outage the working profile may be
 * offline or back again. That must not lose the results or the replacement.
 */
export function continues({ plan, outage }: NonNullable<Task['checkpoint']>, current: string) {
  return plan === current || (!!outage && core(plan) === core(current))
}
/** The working profile of the open step that failed last. */
export function failed({ checkpoint, outputs }: Task) {
  return checkpoint?.outage ? parse(checkpoint.plan)[outputs?.length ?? 0]?.agent : undefined
}
