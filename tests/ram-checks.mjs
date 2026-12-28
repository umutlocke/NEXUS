import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { History } from '../dist/core/history.js'
import { command, parse } from '../dist/core/providers.js'
import { CliOutput } from '../dist/core/preview.js'
import { discover, localChat } from '../dist/core/local.js'
import { initial, view, display } from '../dist/shared/views.js'
import { point, user } from '../dist/shared/graph.js'
import { maxBytes } from '../dist/shared/memory.js'

function database(t) {
  const db = new History(':memory:')
  t.after(() => db.close())
  return db
}

test('Kartenliste enthält Suchfelder, aber keine Ergebnisse oder Verläufe', (t) => {
  const { tasks } = database(t)
  const task = tasks.save({
    form: { title: 'Eins', description: 'Suche', result: 'x'.repeat(48000) },
  })
  const next = tasks.save({ form: { title: 'Zwei' } })
  const cards = tasks.cards()
  assert.deepEqual(
    cards.map((c) => c.id),
    [next.id, task.id],
  )
  assert.equal(cards[1].description, 'Suche')
  assert.ok(JSON.stringify(cards).length < 1000)
  assert.ok(!('result' in cards[1]) && !('events' in cards[1]))
  assert.equal(tasks.get(task.id).result, task.result)
  const edit = { id: task.id, version: task.version, form: { title: 'Geändert' } }
  tasks.save(edit)
  assert.equal(tasks.cards()[1].version, task.version + 1)
  assert.throws(() => tasks.save(edit), /geändert/)
})

test('Neustart pausiert nur laufende Aufgaben und verrechnet offene Aufrufe einmal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-restart-'))
  const file = join(dir, 'tasks.sqlite')
  let db
  try {
    db = new History(file)
    const idle = db.tasks.save({ form: { title: 'Ruht' } })
    const task = db.tasks.save({ form: { title: 'Läuft' } })
    db.tasks.record(
      {
        ...task,
        meter: { calls: 1, ms: 0, tokens: 1, usd: 1 },
        checkpoint: { active: true, plan: 'Plan', inFlight: Date.now() - 500 },
      },
      'Start',
    )
    db.close()
    db = new History(file)
    assert.equal(db.tasks.get(idle.id).version, 1)
    const paused = db.tasks.get(task.id)
    assert.equal(paused.state, 'Wartet auf Benutzer')
    assert.deepEqual(paused.checkpoint, { active: false, plan: 'Plan' })
    assert.ok(paused.meter.ms >= 500)
    assert.equal(paused.meter.tokens, undefined)
    db.close()
    db = new History(file)
    assert.deepEqual(db.tasks.get(task.id), paused)
  } finally {
    db?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Abhängigkeiten bleiben aufgelöst und sperren das vorzeitige Wiederöffnen', (t) => {
  const db = database(t)
  const form = {
    title: 'Vorarbeit',
    state: 'Abgeschlossen',
    accepted: true,
    result: 'OK',
    criteria: 'OK',
  }
  const task = db.tasks.save({ form })
  db.tasks.save({ form: { ...form, title: 'Abnahme', depends: [task.id] } })
  const link = db.graph().links.find((l) => l.relation === 'Abhängig von')
  assert.equal(link.from.name, 'Abnahme')
  assert.equal(link.to.name, 'Vorarbeit')
  assert.throws(
    () =>
      db.tasks.save({
        id: task.id,
        version: task.version,
        form: { title: task.title },
      }),
    /abhängige Karte/,
  )
})

test('Zitat ist auf seinen Raum beschränkt, Zustellungen behalten Reihenfolge und Status', (t) => {
  const db = database(t)
  const members = ['A', 'B'].map((name) => ({
    name,
    id: randomUUID(),
    provider: 'codex',
    position: null,
  }))
  const room = db.bus.create('Team', members)
  const other = db.bus.create('Anderer Raum', members)
  const id = randomUUID()
  db.bus.post({ id, room, targets: members.map((m) => m.id), priority: 'normal', body: 'Frage' })
  const reply = db.bus.complete(db.bus.claim(id), members[0], 'Antwort')
  db.bus.fail(db.bus.claim(id), 'Test')
  assert.equal(db.bus.quote(room, reply).body, 'Antwort')
  assert.equal(db.bus.quote(other, reply), undefined)
  assert.deepEqual(
    db.bus.read(room)[0].receipts.map((r) => r.state),
    ['done', 'failed'],
  )
  assert.deepEqual(
    db.graph().facts.map((f) => [f.to.name, f.status]),
    [
      ['A', 'done'],
      ['B', 'failed'],
      ['Du', undefined],
    ],
  )
})

test('Graph erhält Reviewstatus und zeigt keine privaten Notizen', (t) => {
  const db = database(t)
  db.memory.edit({ type: 'save', form: { title: 'Privat', body: 'Geheim' } })
  db.memory.edit({ type: 'save', form: { title: 'Sichtbar', visible: true, body: 'Geheim' } })
  const run = db.begin({ author: 'codex', mode: 'review', prompt: 'Frage' }, () => true)
  db.add(run, 'codex', 'Entwurf')
  assert.equal(db.graph().facts[0].status, 'running')
  db.beginReview(run)
  const atlas = db.graph()
  assert.equal(atlas.facts[0].status, undefined)
  assert.equal(atlas.facts.at(-1).relation, 'Zur Prüfung')
  assert.equal(atlas.facts.at(-1).status, 'running')
  assert.doesNotMatch(JSON.stringify(atlas), /Privat|Geheim/)
  assert.match(JSON.stringify(atlas), /Sichtbar/)
  db.finish(run, 'failed')
  assert.equal(db.graph().facts.at(-1).status, 'failed')
})

test('Graph begrenzt die Darstellung und behält priorisierte Knoten', () => {
  const facts = Array.from({ length: 5000 }, (_, i) => ({
    id: String(i),
    at: i,
    from: user,
    to: point('Agent', String(i), String(i)),
    relation: 'Nachricht',
    text: '',
  }))
  const graph = view({ points: [], links: [], facts }, initial)
  const limited = display(graph.scene, ['Agent:4999'])
  assert.equal(limited.points.length, 500)
  assert.equal(limited.points.at(-1).id, 'Agent:4999')
  assert.equal(graph.facts.length, facts.length)
})

test('Wissensexport ist bytegleich mit formatiertem JSON und importierbar', (t) => {
  const { memory } = database(t)
  const save = (title, links = []) =>
    memory.edit({
      type: 'save',
      form: { title, body: 'Ä\n漢字\u2028Text "🧪"', links, tags: ['Test'] },
    })
  const first = save('Eins')
  const second = save('Zwei', [first.id, save('Privat').id])
  const notes = [first, second]
  const refs = notes.map(({ id, version }) => ({ id, version }))
  const items = notes.map(({ id, title, body, summary, tags, scope, source, links }) => ({
    id,
    title,
    body,
    summary,
    tags,
    scope,
    source,
    links: links.filter((key) => key === first.id),
  }))
  const json = memory.exportFile(refs)
  assert.equal(json, JSON.stringify({ format: 'nexus-knowledge-1', items }, null, 2))
  assert.equal(memory.importFile(json), 2)
  assert.throws(() => memory.exportFile([{ ...refs[0], version: 2 }]), /geändert/)
})

test('5 MiB sind erlaubt, ein weiteres Byte stoppt den Export vor dem nächsten Abruf', (t) => {
  const { memory } = database(t)
  const save = (body) => {
    const { id, version } = memory.edit({ type: 'save', form: { title: 'T', body } })
    return { id, version }
  }
  const refs = Array.from({ length: 86 }, () => save('Ä'.repeat(30100)))
  const small = save('a')
  const bytes = Buffer.byteLength(memory.exportFile([...refs, small]))
  const padding = 'a'.repeat(maxBytes - bytes + 1)
  assert.equal(Buffer.byteLength(memory.exportFile([...refs, save(padding)])), maxBytes)
  assert.throws(
    () => memory.exportFile([...refs, save(padding + 'x'), { id: randomUUID(), version: 1 }]),
    /5 MiB/,
  )
})

test('JSONL verarbeitet geteilte Pakete, CRLF und eine letzte Zeile ohne Umbruch', () => {
  const seen = []
  const stream = new CliOutput('claude', (text) => seen.push(text))
  const line = JSON.stringify({
    type: 'stream_event',
    event: {
      type: 'content_block_delta',
      delta: { type: 'text_delta', text: 'Grüße' },
    },
  })
  const end = JSON.stringify({
    type: 'result',
    subtype: 'success',
    result: 'Fertig',
    total_cost_usd: 0.03,
    usage: {
      input_tokens: 1,
      output_tokens: 2,
      cache_creation_input_tokens: 5,
      cache_read_input_tokens: 4,
    },
  })
  for (const c of line + '\r\n' + end) stream.push(c)
  let reading
  assert.equal(
    stream.finish((u) => {
      reading = u
    }),
    'Fertig',
  )
  assert.deepEqual(reading, { tokens: 12, usd: 0.03 })
  assert.deepEqual(seen, ['Grüße'])
  assert.throws(() => parse('claude', end + '\nkaputt'))
  assert.throws(() => parse('claude', end + '\n{"type":"result","is_error":true}'))
})

test('Codex bestätigt nur vollständige Antworten und verwirft ungültige Verbrauchswerte', () => {
  const item = '{"type":"item.completed","item":{"type":"agent_message","text":"OK"}}\n'
  const end = '{"type":"turn.completed","usage":{"input_tokens":3,"output_tokens":5}}'
  assert.throws(() => parse('codex', item))
  assert.throws(() => parse('codex', item + '{"type":"turn.failed"}\n' + end))
  assert.throws(() => parse('codex', item + '\n' + end))
  const stream = new CliOutput('codex')
  stream.push(item + end + '\nkaputt')
  assert.equal(
    stream.finish((u) => assert.deepEqual(u, {})),
    'OK',
  )
})

test('CLI erfasst im Streamingbetrieb kein Rohprotokoll und erzwingt das Ausgabelimit', async () => {
  const run = (size, callback) =>
    command(
      process.execPath,
      ['-e', 'process.stdout.write("x".repeat(' + size + '))'],
      process.cwd(),
      '',
      undefined,
      10000,
      callback,
      false,
    )
  let length = 0
  const result = await run(500000, (s) => {
    length += s.length
  })
  assert.equal(result.out, '')
  assert.equal(length, 500000)
  await assert.rejects(
    run(2000001, () => {}),
    /Ausgabelimit/,
  )
})

test('Lokale Dienste geben fehlerhafte und beendete Antwortstreams frei', async (t) => {
  let canceled = 0
  const body = (chunk) =>
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(chunk))
      },
      cancel() {
        canceled++
      },
    })
  const success = body(
    'data: {"choices":[{"delta":{"content":"OK"},"finish_reason":"stop"}]}\ndata: [DONE]\n',
  )
  const responses = [
    new Response(body('Fehler'), { status: 500 }),
    Response.json({ models: [{ type: 'llm', loaded_instances: [{ id: 'mini' }] }] }),
    new Response(success),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  await assert.rejects(discover('studio'), /nicht verfügbar/)
  assert.equal(
    await localChat('studio', 'mini', 'Test', new AbortController().signal, () => {}),
    'OK',
  )
  assert.equal(canceled, 2)
  assert.equal(success.locked, false)
})
