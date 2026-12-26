import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { History } from '../dist/core/history.js'
import { view, display, initial } from '../dist/shared/views.js'
const h = new History(':memory:')
function measure(label, fn) {
  const start = performance.now(),
    value = fn()
  console.log(label, Math.round(performance.now() - start) + ' ms')
  return value
}
try {
  measure('2000 Einträge importieren', () => {
    for (let batch = 0; batch < 4; batch++) {
      const items = Array.from({ length: 500 }, (_, i) => ({
        id: randomUUID(),
        title: 'Notiz ' + (batch * 500 + i),
        body: 'Testtext '.repeat(64),
        tags: ['Gruppe' + batch],
      }))
      assert.equal(h.memory.importFile(JSON.stringify({ format: 'nexus-knowledge-1', items })), 500)
    }
  })
  const found = measure('Volltextsuche', () => h.memory.list({ query: 'Gruppe2 Testtext' }))
  assert.equal(found.length, 500)
  measure('1000 Karten anlegen', () => {
    for (let i = 0; i < 1000; i++)
      h.tasks.save({ form: { title: 'Karte ' + i, artifacts: 'Dokument ' + i + '.md #projekt' } })
  })
  const summary = measure('Dashboard aus SQLite lesen', () => h.dashboard())
  assert.equal(summary.cards.length, 1000)
  assert.equal(summary.activity.messages, 0)
  assert.ok(JSON.stringify(summary).length < 250000)
  const data = measure('Graph aus SQLite lesen', () => h.graph())
  const graph = measure('Ansicht berechnen', () => display(view(data, initial).scene, []))
  assert.equal(graph.points.length, 500)
  assert.ok(graph.edges.length <= 3000)
  console.log('Load OK')
} finally {
  h.close()
}
