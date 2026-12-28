// Run each operation in a fresh process. Only generated data enters the temporary database.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { History } from '../dist/core/history.js'
import { view, initial, display } from '../dist/shared/views.js'

const [, , scenario, path] = process.argv
const count = 1000
const mib = (bytes) => +(bytes / 1048576).toFixed(2)
if (!scenario) {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-ram-'))
  const file = join(dir, 'test.sqlite')
  try {
    const db = new History(file)
    try {
      for (let i = 0; i < count; i++)
        db.tasks.save({ form: { title: 'Karte ' + i, result: 'a'.repeat(32000) } })
      const agent = { id: randomUUID(), name: 'Test', provider: 'codex', position: null }
      const room = db.bus.create('Test', [agent])
      for (let i = 0; i < count; i++)
        db.bus.post({
          room,
          id: randomUUID(),
          targets: [agent.id],
          body: 'x'.repeat(8000),
          priority: 'normal',
        })
      for (let i = 0; i < 250; i++)
        db.memory.edit({ type: 'save', form: { title: 'Test ' + i, body: 'Ä'.repeat(60000) } })
    } finally {
      db.close()
    }
    const rows = []
    for (const name of ['start', 'board', 'graph', 'export']) {
      for (let i = 0; i < 3; i++)
        rows.push(
          JSON.parse(
            execFileSync(
              process.execPath,
              ['--expose-gc', fileURLToPath(import.meta.url), name, file],
              { encoding: 'utf8' },
            ),
          ),
        )
    }
    console.table(rows)
    const cycles = execFileSync(
      process.execPath,
      ['--expose-gc', fileURLToPath(import.meta.url), 'cycles', file],
      { encoding: 'utf8' },
    )
    console.table(JSON.parse(cycles))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
} else if (scenario === 'cycles') {
  const db = new History(path)
  function cycle() {
    const cards = db.tasks.cards ? db.tasks.cards() : db.tasks.list()
    assert.equal(cards.length, count)
    assert.equal(display(view(db.graph(), initial).scene, []).points.length, 500)
  }
  try {
    const samples = []
    for (let i = 1; i <= 25; i++) {
      cycle()
      if (i % 5 === 0) {
        global.gc()
        const { rss, heapUsed } = process.memoryUsage()
        samples.push({ cycles: i, heapAfterGCMiB: mib(heapUsed), rssMiB: mib(rss) })
      }
    }
    console.log(JSON.stringify(samples))
  } finally {
    db.close()
  }
} else {
  let db
  try {
    if (scenario !== 'start') db = new History(path)
    const refs =
      scenario === 'export' ? db.memory.list().map(({ id, version }) => ({ id, version })) : []
    global.gc()
    const before = process.memoryUsage()
    const t = performance.now()
    if (scenario === 'start') db = new History(path)
    else if (scenario === 'board') {
      // The original version supplied the entire task list for this screen.
      const cards = db.tasks.cards ? db.tasks.cards() : db.tasks.list()
      assert.equal(cards.length, count)
      assert.equal(cards[0].title, 'Karte 999')
    } else if (scenario === 'graph') {
      const data = db.graph()
      assert.equal(data.facts.length, 2 * count)
      assert.equal(display(view(data, initial).scene, []).points.length, 500)
    } else {
      assert.equal(refs.length, 250)
      assert.throws(() => db.memory.exportFile(refs), /5 MiB/)
    }
    const ms = +(performance.now() - t).toFixed(1)
    const after = process.memoryUsage()
    const peak = process.resourceUsage().maxRSS
    global.gc()
    console.log(
      JSON.stringify({
        scenario,
        ms,
        peakRSSMiB: mib(peak * 1024),
        rssDeltaMiB: mib(after.rss - before.rss),
        heapDeltaMiB: mib(after.heapUsed - before.heapUsed),
        heapAfterGCMiB: mib(process.memoryUsage().heapUsed),
      }),
    )
  } finally {
    db?.close()
  }
}
