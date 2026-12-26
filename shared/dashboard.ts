import type { Task } from './tasks'

export type Card = Pick<Task, 'id' | 'title' | 'state' | 'updated' | 'progress' | 'priority'> & {
  action?: 'Freigabe' | 'Rückfrage' | 'Pausiert'
}
export type Connection = { a: string; b: string; weight: number }
export type Activity = {
  messages: number
  issues: number
  rooms: { id: string; title: string; latest: number; count: number; issues: number }[]
  links: Connection[]
}
export type Dashboard = {
  activity: Activity
  cards: Card[]
  usage: {
    plans: number
    calls: number
    ms: number
    tokens: number
    usd: number
    missingTokens: number
    missingUsd: number
  }
}

export const groups = ['Alle', 'In Arbeit', 'Entscheidungen', 'Blockiert', 'Erledigt'] as const
export type Group = (typeof groups)[number]
export function group(card: Card): Group {
  switch (card.state) {
    case 'In Bearbeitung':
    case 'Wartet auf Agent':
    case 'Im Review':
      return 'In Arbeit'
    case 'Wartet auf Benutzer':
      return 'Entscheidungen'
    case 'Blockiert':
      return 'Blockiert'
    case 'Abgeschlossen':
      return 'Erledigt'
    default:
      return 'Alle'
  }
}
