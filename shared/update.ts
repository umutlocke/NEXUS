import { z } from 'zod'
export const updateRequest = z.strictObject({
  channel: z.enum(['stable', 'beta']),
  action: z.enum(['check', 'install', 'cancel']),
})
export type UpdateRequest = z.infer<typeof updateRequest>
export type UpdateResult = { message: string; available?: string }
