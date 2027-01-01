import { z } from 'zod'
import { routing } from './router'
import { skillId } from './skills'
export const stages = [
  'Backlog',
  'Geplant',
  'In Bearbeitung',
  'Wartet auf Agent',
  'Wartet auf Benutzer',
  'Im Review',
  'Blockiert',
  'Abgeschlossen',
  'Abgebrochen',
] as const
export const taskForm = z.strictObject({
  routing: routing.optional(),
  skillIds: z.array(skillId).max(5).optional(),
  skillExclusions: z
    .array(skillId)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length, 'Doppelte Skill-Kennung.')
    .optional(),
  suggest: z.boolean().optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(8000).default(''),
  state: z.enum(stages).default('Backlog'),
  priority: z.enum(['Hoch', 'Normal', 'Niedrig']).default('Normal'),
  due: z.union([z.literal(''), z.iso.date()]).default(''),
  depends: z.array(z.uuid()).max(50).default([]),
  reviewer: z.union([z.literal(''), z.uuid()]).default(''),
  calls: z.int().min(1).max(20).default(9),
  seconds: z.int().min(1).max(3600).default(600),
  tokens: z.int().min(0).max(10000000).default(0),
  usd: z.number().min(0).max(10000).default(0),
  owner: z.union([z.literal(''), z.uuid()]).default(''),
  room: z.union([z.literal(''), z.uuid()]).default(''),
  subtasks: z.string().max(3000).default(''),
  criteria: z.string().max(3000).default(''),
  artifacts: z.string().max(4000).default(''),
  result: z.string().max(48000).default(''),
  progress: z.int().min(0).max(100).default(0),
  accepted: z.boolean().default(false),
})
export const saveTask = z.strictObject({
  id: z.uuid().optional(),
  version: z.int().positive().optional(),
  form: taskForm,
})
export const decision = z.strictObject({
  id: z.uuid(),
  version: z.int().positive(),
  choice: z.enum(['Freigeben', 'Überarbeiten', 'Ablehnen']),
  note: z.string().trim().min(1).max(1000),
  confirmed: z.boolean(),
})
export type Decision = z.infer<typeof decision>
export type Form = z.infer<typeof taskForm>
export type Save = z.infer<typeof saveTask>
export type Usage = { tokens?: number; usd?: number }
export type Meter = Usage & { calls: number; ms: number }
export type Trace = {
  actor?: { id: string; name: string }
  kind?: 'Delegation' | 'Beitrag' | 'Review' | 'Rückfrage' | 'Entscheidung' | 'Benutzer'
  body?: string
}
export type Task = Form & {
  id: string
  version: number
  checkpoint?: { plan: string; active: boolean; inFlight?: number; outage?: string }
  pendingVote?: string
  retryStep?: number
  meter?: Meter
  readyForApproval?: boolean
  question?: string
  reviewed?: boolean
  outputs?: { id: string; name: string; line: string; text: string }[]
  updated: number
  events: (Trace & {
    time: number
    text: string
    title?: string
    state?: Form['state']
    meter?: Meter
  })[]
}
export type TaskCard = Pick<
  Task,
  'id' | 'version' | 'title' | 'description' | 'state' | 'priority' | 'owner' | 'due' | 'progress'
>
export function scope(t: Form) {
  return JSON.stringify([
    t.title,
    t.description,
    t.owner,
    t.subtasks,
    t.criteria,
    t.reviewer,
    t.depends,
    t.skillIds,
    t.skillExclusions,
    t.suggest,
    t.routing,
  ])
}
export function fields(t: Task): Form {
  return taskForm.parse(
    Object.fromEntries(
      Object.keys(taskForm.shape)
        .filter((k) => t[k as keyof Task] !== undefined)
        .map((k) => [k, t[k as keyof Task]]),
    ),
  )
}
