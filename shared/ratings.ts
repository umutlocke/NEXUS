import { z } from 'zod'
import type { Reading } from './usage'
const score = z.union([z.literal(-1), z.literal(0), z.literal(1)])
export const rating = z.strictObject({
  id: z.int().positive(),
  test: score,
  correction: score,
  verdict: score,
})
export type Rating = z.infer<typeof rating>
export type Group = Pick<Reading, 'provider' | 'model' | 'source'> &
  Record<
    | 'attempts'
    | 'completed'
    | 'failed'
    | 'stopped'
    | 'unreviewed'
    | 'positive'
    | 'negative'
    | 'passed'
    | 'rejected'
    | 'corrected'
    | 'unchanged',
    number
  > & { duration: number | null }
