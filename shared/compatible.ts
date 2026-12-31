import { z } from 'zod'
export const compatibleSettings = z
  .strictObject({
    base: z
      .string()
      .trim()
      .max(300)
      .regex(/^https?:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?(?:\/[a-zA-Z0-9_-]+)*\/v1\/?$/),
    model: z
      .string()
      .trim()
      .max(78)
      .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*(?:\/[A-Za-z0-9][A-Za-z0-9._:-]*)*$/)
      .refine((s) => !s.includes('..')),
    key: z.boolean(),
  })
  .nullable()
export type CompatibleSettings = z.infer<typeof compatibleSettings>
