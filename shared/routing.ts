import type { Member, Letter } from './chat'

export const mention = (name: string) =>
  /^[\p{L}\p{N}_-]+$/u.test(name) ? '@' + name : '@{' + name.replaceAll('}', '}}') + '}'

export function route(body: string, members: Member[]) {
  const selected = new Set<string>()
  const pattern = /(?:^|\s)@(?:\{((?:[^}]|\}\})+)\}|([^\s]+))/gu
  const error = 'Unbekannte oder mehrdeutige Erwähnung. Bitte einen Namen anklicken.'
  if (/(?:^|\s)@(?=\s|$)/u.test(body)) return { error, targets: [] }
  for (const match of body.matchAll(pattern)) {
    const name = match[1]?.replaceAll('}}', '}') ?? match[2].replace(/[.,:!?;]+$/, '')
    const matches = members.filter((m) => m.name.toLowerCase() === name.toLowerCase())
    if (matches.length !== 1) return { error, targets: [] }
    selected.add(matches[0].id)
  }
  return { error: '', targets: selected.size ? [...selected] : members.map((m) => m.id) }
}

export function threadRoots(items: Letter[]) {
  const roots = new Map<string, string>()
  for (const m of items) roots.set(m.id, (m.reply && roots.get(m.reply)) || m.id)
  return roots
}
