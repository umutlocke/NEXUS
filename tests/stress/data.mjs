// Generated data only. Every profile lives in a temporary folder and is removed afterwards.
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../../dist/core/history.js'

export const base = { projects: 50, agents: 100, tasks: 1000, letters: 5000, runs: 500, notes: 250 }
export const scaled = (factor) =>
  Object.fromEntries(Object.entries(base).map(([key, n]) => [key, n * factor]))
export const mib = (bytes) => +(bytes / 1048576).toFixed(1)
export const median = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)]
export function temporary(name) {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-stress-' + name + '-'))
  return {
    dir,
    // A failed cleanup must not hide the error of the test itself.
    remove: () =>
      rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }).catch((e) =>
        console.warn('Testordner nicht entfernt: ' + dir + ' · ' + e.code),
      ),
  }
}
export const allow = {
  online: 'allow',
  review: 'allow',
  context: 'allow',
  contact: 'allow',
  delegation: 'allow',
}
/** Half of all chat messages go into one long room, the rest is spread over 20 rooms. */
export async function seed(dir, size) {
  const h = new History(join(dir, 'nexus.sqlite'))
  // Only while filling. Measurements open the profile again with the regular settings.
  h.db.exec('PRAGMA synchronous=OFF')
  try {
    for (let i = 0; i < size.projects; i++) {
      const root = join(dir, 'projekte', 'Projekt ' + i)
      mkdirSync(root, { recursive: true })
      h.projects.add(root)
    }
    const positions = Array.from({ length: 10 }, (_, i) =>
      h.team.save({ type: 'position', name: 'Position ' + i, unit: null, policy: allow }),
    )
    const ids = Array.from({ length: size.agents }, (_, i) =>
      h.team.save({
        type: 'agent',
        name: 'Agent ' + i,
        provider: i % 2 ? 'claude' : 'codex',
        position: positions[i % 10],
        model: '',
        instructions: 'Kurz antworten.',
      }),
    )
    const team = new Map(h.team.list().agents.map((a) => [a.id, a]))
    const agents = ids.map((id) => team.get(id))
    const rooms = Array.from({ length: 21 }, (_, i) => {
      const members = Array.from({ length: 4 }, (_, k) => agents[(i * 4 + k) % agents.length])
      return { id: h.bus.create(i ? 'Raum ' + i : 'Langer Chat', members), members }
    })
    // One question and one answer per step.
    for (let i = 0; i < size.letters / 2; i++) {
      const room = rooms[i % 2 ? 1 + (((i - 1) / 2) % 20) : 0]
      const agent = room.members[i % 4]
      const id = randomUUID()
      h.bus.post({
        id,
        room: room.id,
        targets: [agent.id],
        body: 'Frage ' + i + ' ' + 'Beispieltext '.repeat(30),
        priority: 'normal',
      })
      h.bus.complete(h.bus.claim(id), agent, 'Antwort ' + i + ' ' + 'Ergebnis '.repeat(60))
    }
    for (let i = 0; i < size.tasks; i++)
      h.tasks.save({
        form: {
          title: 'Karte ' + i,
          description: 'Beschreibung '.repeat(20),
          owner: ids[i % ids.length],
          result: 'Ergebnis '.repeat(200),
          artifacts: 'Dokument ' + (i % 100) + '.md #projekt',
        },
      })
    for (let i = 0; i < size.runs; i++) {
      const run = h.begin({ mode: 'direct', author: 'codex', prompt: 'Auftrag ' + i }, () => true)
      h.add(run, 'codex', 'Antwort '.repeat(100))
      h.finish(run, 'done')
      const call = h.usage.track({ source: 'Direkt', item: run }, async (...args) => {
        args[5]({ tokens: 100 })
        return 'OK'
      })
      await call('codex', '', new AbortController().signal, () => {}, '')
    }
    for (let i = 0; i < size.notes; i++)
      h.memory.edit({
        type: 'save',
        form: { title: 'Notiz ' + i, body: 'Wissen '.repeat(300), tags: ['Gruppe' + (i % 10)] },
      })
    return { long: rooms[0].id }
  } finally {
    h.close()
  }
}
/** Links notes and cards, adds group messages and task histories. The plain profile has none of these. */
export function connect(dir, size) {
  const h = new History(join(dir, 'nexus.sqlite'))
  h.db.exec('PRAGMA synchronous=OFF')
  try {
    const notes = []
    for (let i = 0; i < size.notes; i++)
      notes.push(
        h.memory.edit({
          type: 'save',
          form: {
            title: 'Verknüpft ' + i,
            body: 'Wissen '.repeat(300),
            tags: ['Gruppe' + (i % 10), 'Thema' + (i % 100)],
            visible: true,
            links: [...new Set([i - 1, i >> 1])]
              .filter((n) => n >= 0 && n < i)
              .map((n) => notes[n]),
          },
        }).id,
      )
    const cards = []
    for (let i = 0; i < size.tasks / 4; i++) {
      let task = h.tasks.save({
        form: {
          title: 'Abhängig ' + i,
          depends: i ? [...new Set([cards[i - 1], cards[i >> 1]])] : [],
        },
      })
      cards.push(task.id)
      for (let k = 0; k < 5; k++)
        task = h.tasks.record(task, 'Schritt ' + k, { kind: 'Beitrag', body: 'Text '.repeat(200) })
    }
    // One message to four members appears as four relations with the same text.
    for (const room of h.bus.rooms())
      for (let i = 0; i < size.letters / 100; i++)
        h.bus.post({
          id: randomUUID(),
          room: room.id,
          targets: room.members.map((m) => m.id),
          body: 'An alle ' + i + ' ' + 'Gruppentext '.repeat(80),
          priority: 'normal',
        })
  } finally {
    h.close()
  }
}
/** Counts that must survive every fault and restart. */
export function counts(h) {
  const n = (table) => Number(h.db.prepare('SELECT count(*) n FROM ' + table).get().n)
  return Object.fromEntries(
    ['projects', 'agents', 'tasks', 'letters', 'deliveries', 'runs', 'messages', 'notes'].map(
      (table) => [table, n(table)],
    ),
  )
}
