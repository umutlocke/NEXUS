import { z } from 'zod'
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
  title: z.string().trim().min(1).max(120),
  description: z.string().max(8000).default(''),
  state: z.enum(stages).default('Backlog'),
  priority: z.enum(['Hoch', 'Normal', 'Niedrig']).default('Normal'),
  due: z.union([z.literal(''), z.iso.date()]).default(''),
  depends: z.array(z.uuid()).max(50).default([]),
  reviewer: z.union([z.literal(''), z.uuid()]).default(''),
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
export type Form = z.infer<typeof taskForm>
export type Save = z.infer<typeof saveTask>
export type Task = Form & {
  id: string
  version: number
  reviewed?: boolean
  outputs?: { id: string; name: string; line: string; text: string }[]
  updated: number
  events: { time: number; text: string }[]
}
export function scope(t: Form) {
  return JSON.stringify([
    t.title,
    t.description,
    t.owner,
    t.subtasks,
    t.criteria,
    t.reviewer,
    t.depends,
  ])
}
export function fields(t: Task): Form {
  return taskForm.parse(
    Object.fromEntries(Object.keys(taskForm.shape).map((k) => [k, t[k as keyof Task]])),
  )
}
