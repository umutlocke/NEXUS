// Measures the main process side with growing data. No Electron, no provider, no network.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { History } from '../../dist/core/history.js'
import { Git } from '../../dist/core/git.js'
import { search } from '../../dist/core/results.js'
import { saveProfile, verifyProfile } from '../../dist/core/backup.js'
import { initial, view, display } from '../../dist/shared/views.js'
import { counts, median, mib, scaled, seed, temporary } from './data.mjs'

const [, , scenario, dir, room, factorText] = process.argv
const self = fileURLToPath(import.meta.url)
const child = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ['--expose-gc', self, ...args], {
      encoding: 'utf8',
      timeout: 240000,
    }),
  )
const file = dir && join(dir, 'nexus.sqlite')
const query = {
  query: '',
  agent: '',
  kind: '',
  project: '',
  from: 0,
  until: Number.MAX_SAFE_INTEGER,
}

if (!scenario) {
  const report = { node: process.version, platform: process.platform + ' ' + process.arch }
  report.scale = []
  for (const factor of [1, 2, 4]) {
    const temp = temporary('scale')
    try {
      const start = performance.now()
      const { long } = await seed(temp.dir, scaled(factor))
      const result = child('measure', temp.dir, long, String(factor))
      report.scale.push({ factor, seedMs: Math.round(performance.now() - start), ...result })
      if (factor === 4) {
        report.cycles = child('cycles', temp.dir, long)
        const heap = report.cycles.map((s) => s.heapMiB)
        // The first sample still contains warm-up. Growth over the rest would point to a leak.
        assert.ok(heap.at(-1) < heap[1] * 1.25 + 5, 'Heap wächst: ' + heap.join(', '))
      }
    } finally {
      await temp.remove()
    }
  }
  const temp = temporary('files')
  try {
    report.files = child('files', temp.dir)
    report.history = child('history', temp.dir)
  } finally {
    await temp.remove()
  }
  const names = Object.keys(report.scale[0].ms)
  console.table(Object.fromEntries(names.map((n) => [n, report.scale.map((s) => s.ms[n] + ' ms')])))
  console.table(report.scale.map(({ ms, ...rest }) => rest))
  console.table(report.cycles)
  console.table(report.files)
  console.table(report.history)
  if (process.env.NEXUS_REPORT)
    writeFileSync(process.env.NEXUS_REPORT, JSON.stringify(report, null, 2))
  console.log('Stress scale OK')
} else if (scenario === 'measure') {
  const size = scaled(Number(factorText))
  const ms = {}
  function measure(label, fn, times = 5) {
    const list = []
    let value
    for (let i = 0; i < times; i++) {
      const start = performance.now()
      value = fn()
      list.push(performance.now() - start)
    }
    ms[label] = +median(list).toFixed(1)
    return value
  }
  measure('Profil öffnen', () => new History(file).close())
  const h = new History(file)
  try {
    const before = counts(h)
    assert.equal(before.letters, size.letters)
    assert.equal(before.tasks, size.tasks)
    assert.equal(before.projects, size.projects)
    const snapshot = measure('Snapshot (nach jeder Änderung)', () => ({
      rooms: h.bus.rooms(),
      team: h.team.list(),
      runs: h.runs(),
    }))
    assert.equal(snapshot.team.agents.length, size.agents)
    assert.equal(measure('Projektliste', () => h.projects.list()).length, size.projects)
    assert.equal(measure('Aufgabenkarten', () => h.tasks.cards()).length, size.tasks)
    const letters = measure('Langen Chat lesen', () => h.bus.read(room))
    assert.equal(letters.length, size.letters / 2)
    const part = measure('Chatfenster lesen', () => h.bus.window({ room }))
    assert.equal(part.letters.at(-1).id, letters.at(-1).id)
    measure('Chatfenster in der Mitte', () =>
      h.bus.window({ room, anchor: letters[letters.length >> 1].id }),
    )
    measure('Leitstand', () => h.dashboard())
    const atlas = measure('Graph lesen', () => h.graph())
    measure('Graphansicht berechnen', () => display(view(atlas, initial).scene, []))
    measure('Verbrauch', () => h.usage.overview({ scope: 'all', hours: 0 }))
    const reader = new DatabaseSync(file, { readOnly: true })
    try {
      assert.equal(measure('Ergebnisse, erste Seite', () => search(reader, query)).rows.length, 25)
      const none = measure('Ergebnisse, kein Treffer', () =>
        search(reader, { ...query, query: 'nichtvorhanden' }),
      )
      assert.equal(none.rows.length, 0)
    } finally {
      reader.close()
    }
    measure('Notizsuche', () => h.memory.list({ query: 'Gruppe3 Wissen' }))
    const agent = letters[0].receipts[0].target
    measure('Chatnachricht speichern', () =>
      h.bus.post({
        id: randomUUID(),
        room,
        targets: [agent],
        body: 'Neu',
        priority: 'normal',
      }),
    )
    measure('Aufgabe speichern', () => h.tasks.save({ form: { title: 'Neu' } }))
    const payload = {
      snapshotMiB: mib(JSON.stringify(snapshot).length),
      chatMiB: mib(JSON.stringify(letters).length),
      windowMiB: mib(JSON.stringify(part).length),
      graphMiB: mib(JSON.stringify(atlas).length),
    }
    const start = performance.now()
    await saveProfile(file, join(dir, 'sicherung'), 'Test')
    await verifyProfile(join(dir, 'sicherung'))
    ms['Sichern und prüfen'] = Math.round(performance.now() - start)
    assert.equal(counts(h).letters, size.letters + 5)
    console.log(
      JSON.stringify({
        ms,
        databaseMiB: mib(statSync(file).size),
        ...payload,
        peakRssMiB: mib(process.resourceUsage().maxRSS * 1024),
      }),
    )
  } finally {
    h.close()
  }
} else if (scenario === 'cycles') {
  const h = new History(file)
  const samples = []
  try {
    for (let i = 1; i <= 60; i++) {
      h.bus.rooms()
      h.team.list()
      h.runs()
      h.tasks.cards()
      h.bus.read(room)
      h.dashboard()
      display(view(h.graph(), initial).scene, [])
      if (i % 10 === 0) {
        global.gc()
        const { heapUsed, rss, external } = process.memoryUsage()
        samples.push({
          cycles: i,
          heapMiB: mib(heapUsed),
          externalMiB: mib(external),
          rssMiB: mib(rss),
        })
      }
    }
    console.log(JSON.stringify(samples))
  } finally {
    h.close()
  }
} else if (scenario === 'files') {
  const h = new History(':memory:')
  try {
    const root = join(dir, 'gross')
    mkdirSync(join(root, 'voll'), { recursive: true })
    for (let i = 0; i < 2000; i++) writeFileSync(join(root, 'voll', 'Datei ' + i + '.txt'), 'Test')
    for (let i = 0; i < 200; i++) {
      mkdirSync(join(root, 'Ordner ' + i))
      for (let k = 0; k < 15; k++) writeFileSync(join(root, 'Ordner ' + i, k + '.txt'), 'Test')
    }
    const [project] = h.projects.add(root)
    const rows = []
    const time = async (label, fn) => {
      const start = performance.now()
      const value = await fn()
      rows.push({ label, ms: +(performance.now() - start).toFixed(1) })
      return value
    }
    const ref = { id: project.id, path: 'voll' }
    assert.equal(
      (await time('Ordner mit 2.000 Dateien', () => h.projects.entries(ref))).length,
      2000,
    )
    writeFileSync(join(root, 'voll', 'zu viel.txt'), '')
    await time('2.001 Dateien ablehnen', () =>
      assert.throws(() => h.projects.entries(ref), /Mehr als 2000/),
    )
    await time('200 Unterordner lesen', () => {
      for (let i = 0; i < 200; i++)
        assert.equal(h.projects.entries({ id: project.id, path: 'Ordner ' + i }).length, 15)
    })
    execFileSync('git', ['init', '-q', root])
    const git = new Git(h.projects)
    const status = await time('Git-Status mit 5.001 neuen Dateien', () => git.status(project.id))
    assert.equal(status.changes.length, 5001)
    console.log(JSON.stringify(rows))
  } finally {
    h.close()
  }
} else if (scenario === 'history') {
  // One card with many answers. Every change stores the whole card again.
  const h = new History(join(dir, 'karte.sqlite'))
  h.db.exec('PRAGMA synchronous=OFF')
  try {
    let task = h.tasks.save({ form: { title: 'Lange Karte' } })
    const rows = []
    for (let i = 1; i <= 1000; i++) {
      const start = performance.now()
      task = h.tasks.record(task, 'Beitrag ' + i, { kind: 'Beitrag', body: 'x'.repeat(4000) })
      const ms = performance.now() - start
      if ([1, 250, 500, 1000].includes(i))
        rows.push({ events: i, saveMs: +ms.toFixed(1), cardMiB: mib(JSON.stringify(task).length) })
    }
    assert.equal(h.tasks.get(task.id).events.length, 1001)
    console.log(JSON.stringify(rows))
  } finally {
    h.close()
  }
}
