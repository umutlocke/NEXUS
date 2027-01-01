import { expect, it } from 'vitest'
import { continues } from '../core/checkpoint'
import { rightKeys } from '../shared/api'

const policy = Object.fromEntries(rightKeys.map((key) => [key, 'deny']))

const plan = (skill: object) =>
  JSON.stringify([
    {
      agent: { id: 'a', provider: 'codex', model: 'm', instructions: '' },
      role: { id: 'r', name: 'R', policy },
      line: 'Schritt',
      review: false,
      skills: [{ id: 'review', version: '1.0.0', ...skill }],
    },
  ])
const from = (text: string) => ({ plan: text, active: false })

it('setzt nach einer Skill-Änderung mit gleicher Version nicht mit alten Ergebnissen fort', () => {
  expect(continues(from(plan({ revision: 'a' })), plan({ revision: 'a' }))).toBe(true)
  expect(continues(from(plan({ revision: 'a' })), plan({ revision: 'b' }))).toBe(false)
})
it('setzt Pläne ohne Revision aus der Zeit vor Schema 10 fort', () => {
  expect(continues(from(plan({})), plan({ revision: 'a' }))).toBe(true)
  expect(continues(from(plan({})), plan({ revision: 'a', version: '1.0.1' }))).toBe(false)
})
