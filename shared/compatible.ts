import { z } from 'zod'
export const geminiBase = 'gemini-api:generate'
export const openRouterBase = 'https://openrouter.ai/api/v1'
export const routingNotice =
  'OpenRouter leitet Eingaben an weitere Modellanbieter weiter. Der ausführende Anbieter kann wechseln.'
export const compatibleSettings = z
  .strictObject({
    base: z
      .string()
      .trim()
      .max(300)
      .regex(/^https?:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?(?:\/[a-zA-Z0-9_-]+)*\/v1\/?$/)
      .or(z.literal(geminiBase)),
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
