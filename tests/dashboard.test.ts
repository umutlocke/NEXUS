import { expect, it, afterEach } from 'vitest'
import { History } from '../core/history'
import { group } from '../shared/dashboard'
import { stages } from '../shared/tasks'

const db = () => new History(':memory:')
let h: History
afterEach(() => h.close())
it('zeigt eine leere Datenbank ohne erfundene Messwerte', () => {
  h = db()
  expect(h.dashboard()).toMatchObject({ cards: [], usage: { plans: 0, calls: 0 } })
})
it('ordnet alle Aufgabenstatus zu und gibt keine Inhalte oder Ereignisse aus', () => {
  h = db()
  for (const state of stages) {
    h.tasks.save({
      form: {
        title: state,
        state,
        criteria: 'PRIVAT',
        result: 'PRIVAT',
        description: 'PRIVAT',
        accepted: true,
      },
    })
  }
  const data = h.dashboard()
  expect(data.cards.map(group).reverse()).toEqual([
    'Alle',
    'Alle',
    'In Arbeit',
    'In Arbeit',
    'Entscheidungen',
    'In Arbeit',
    'Blockiert',
    'Erledigt',
    'Alle',
  ])
  expect(JSON.stringify(data)).not.toContain('PRIVAT')
  expect(data.cards[0]).not.toHaveProperty('events')
})
it('unterscheidet Freigabe, Rückfrage und Pause ohne deren Inhalt', () => {
  h = db()
  for (const props of [
    { readyForApproval: true },
    { question: 'PRIVAT' },
    { checkpoint: { plan: 'PRIVAT', active: false } },
  ]) {
    const t = h.tasks.save({ form: { title: 'Prüfen', state: 'Wartet auf Benutzer' } })
    h.tasks.record({ ...t, ...props }, 'PRIVAT')
  }
  const { cards } = h.dashboard()
  expect(cards.map((c) => c.action)).toEqual(['Pausiert', 'Rückfrage', 'Freigabe'])
  expect(JSON.stringify(cards)).not.toContain('PRIVAT')
})
it('zählt je Karte nur den letzten Stand und trennt fehlende, laufende und bekannte Messungen', () => {
  h = db()
  for (const [i, meter] of [
    { calls: 2, ms: 450, tokens: 50, usd: 0.25 },
    { calls: 1, ms: 20, tokens: 10 },
    { calls: 1, ms: 10, tokens: 0, usd: 0 },
    { calls: 1, ms: 5, usd: 0 },
  ].entries()) {
    const t = h.tasks.save({ form: { title: 'Messung' } })
    const previous = h.tasks.record({ ...t, meter: { calls: 1, ms: 1, tokens: 5, usd: 1 } }, 'Alt')
    h.tasks.record(
      {
        ...previous,
        meter,
        checkpoint: i === 2 ? { active: true, plan: '', inFlight: 10 } : undefined,
      },
      'Neu',
    )
  }
  expect(h.dashboard().usage).toEqual({
    plans: 4,
    calls: 5,
    ms: 485,
    tokens: 60,
    usd: 0.25,
    missingTokens: 2,
    missingUsd: 2,
  })
})
