import { z } from 'zod'
export const id = z.uuid()
export const path = z.string().max(2048)
export const file = z.strictObject({ id, path })
export type Ref = z.infer<typeof file>
export type Project = { id: string; root: string; writable: boolean }
export type Entry = { name: string; folder: boolean }
export type Source = { text: string; version: string; undo: boolean }
export const changeFile = file.extend({
  version: z.string().regex(/^[0-9a-f]{64}$/),
  text: z.string().max(262144).optional(),
})
export type Change = z.infer<typeof changeFile>
export interface ProjectApi {
  permitProject(id: string): Promise<Project[]>
  writeSource(input: Change): Promise<Source>
  createSource(input: Ref): Promise<Source>
  projects(): Promise<Project[]>
  pickProject(): Promise<Project[]>
  forgetProject(id: string): Promise<Project[]>
  entries(ref: Ref): Promise<Entry[]>
  source(ref: Ref): Promise<Source>
}
