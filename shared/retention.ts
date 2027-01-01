import { z } from 'zod'
/** Minimum age in days. 0 stands for everything. */
export const age = z.union([z.literal(365), z.literal(90), z.literal(30), z.literal(0)])
export type Age = z.infer<typeof age>
export type Removal = { runs: number; rooms: number; tasks: number }
export const describeRemoval = (r: Removal) =>
  [
    r.runs + (r.runs === 1 ? ' Auftrag' : ' Aufträge'),
    r.rooms + (r.rooms === 1 ? ' Chat' : ' Chats'),
    r.tasks + (r.tasks === 1 ? ' Aufgabe' : ' Aufgaben'),
  ].join(', ')
