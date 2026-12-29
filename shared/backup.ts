import { z } from 'zod'
export const profileAction = z.enum(['save', 'verify', 'restore'])
export type ProfileAction = z.infer<typeof profileAction>
/** Folders are chosen in native dialogs. The renderer never passes a path. */
export type ProfileResult = { action: ProfileAction; path: string; date: string; app: string }
