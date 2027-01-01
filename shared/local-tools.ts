import { z } from 'zod'
import { path } from './project'

// Only trusted main-process code selects the project and agent.
export const localTools = {
  'project.list': {
    input: z.strictObject({ path }),
    output: z
      .array(z.strictObject({ name: z.string().min(1).max(255), folder: z.boolean() }))
      .max(2000),
    rights: ['filesRead', 'context'],
    timeoutMs: 2000,
  },
  'project.stats': {
    input: z.strictObject({ path: path.min(1) }),
    output: z.strictObject({ lines: z.int().nonnegative(), bytes: z.int().nonnegative() }),
    rights: ['filesRead', 'context'],
    timeoutMs: 2000,
  },
} as const
export const localTool = z.enum(['project.list', 'project.stats'])
export type LocalTool = z.infer<typeof localTool>
