import { z } from 'zod'
export const palette = {
  Benutzer: '#b59868',
  Agent: '#448dc5',
  Position: '#f3b568',
  Abteilung: '#c07862',
  Aufgabe: '#66ddb1',
  Projekt: '#9b92ff',
  Chat: '#6f9fff',
  Wissen: '#56dfce',
  Dokument: '#f6c26c',
  Tag: '#dca4ff',
  Entscheidung: '#8ce890',
  Nachricht: '#779acb',
  System: '#a1aabc',
}
export type Kind = keyof typeof palette
export type Point = { id: string; name: string; kind: Kind; state?: string; info?: string }
export type Fact = {
  id: string
  at: number
  from: Point
  to: Point
  relation: string
  /** Only the beginning, if cut is set. The rest is loaded with the id. */
  text: string
  cut?: true
  channel?: string
  project?: string
  message?: string
  status?: string
}
export const preview = 80
export const factIds = z.array(z.string().max(160)).min(1).max(200)
export type Texts = Record<string, string>
export type Atlas = { points: Point[]; links: Fact[]; facts: Fact[] }
export function point(kind: Kind, key: string, name: string): Point {
  return { kind, id: kind + ':' + key, name }
}
export const user = point('Benutzer', 'user', 'Du')
export const workspace = point('Projekt', 'local', 'Lokaler Arbeitsbereich')
export const system = point('System', 'nexus', 'NEXUS')
