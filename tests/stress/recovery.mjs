// Dropped connections, killed processes and restarts. Local sockets and generated data only.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chat } from '../../dist/core/chat.js'
import { exchange } from '../../dist/core/collab.js'
import { History } from '../../dist/core/history.js'
import { localChat } from '../../dist/core/local.js'
import { command } from '../../dist/core/providers.js'
import { TaskRunner } from '../../dist/core/runner.js'
import { createTeamServer, setup } from '../../dist/core/team-server.js'
import { plan } from '../../dist/shared/plan.js'
import { counts, median, mib, scaled, seed, temporary } from './data.mjs'

const [, , scenario, dir] = process.argv
const self = fileURLToPath(import.meta.url)
const allow = {
  online: 'allow',
  review: 'allow',
  context: 'allow',
  contact: 'allow',
  delegation: 'allow',
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(check, label, ms = 10000) {
  const end = performance.now() + ms
  while (!(await check())) {
    if (performance.now() > end) throw Error('Zeitlimit: ' + label)
    await wait(5)
  }
}
async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}
async function stop(server) {
  const closed = once(server, 'close')
  server.close()
  server.closeAllConnections()
  await closed
}
const connections = (server) =>
  new Promise((resolve, reject) => server.getConnections((e, n) => (e ? reject(e) : resolve(n))))
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
function healthy(h) {
  assert.equal(h.db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  assert.equal(h.db.prepare('PRAGMA foreign_key_check').all().length, 0)
  const n = (sql) => Number(h.db.prepare('SELECT count(*) n FROM ' + sql).get().n)
  assert.equal(n("runs WHERE state='running'"), 0)
  assert.equal(n("deliveries WHERE state IN ('queued','running')"), 0)
  assert.equal(n("tasks WHERE json_extract(data,'$.checkpoint.active')=1"), 0)
}

if (scenario === 'writer') await writer()
else {
  const report = {}
  for (const [name, fn] of Object.entries({ streams, team, processes, kills, restarts })) {
    const start = performance.now()
    report[name] = { ...(await fn()), sekunden: +((performance.now() - start) / 1000).toFixed(1) }
    console.log(name, JSON.stringify(report[name], null, 1))
  }
  if (process.env.NEXUS_REPORT)
    writeFileSync(process.env.NEXUS_REPORT, JSON.stringify(report, null, 2))
  console.log('Stress recovery OK')
}

/** A stand-in for Ollama that fails in turn. The fixed port of a real service is never used. */
async function streams() {
  const faults = ['ok', 'refused', 'cut', 'garbage', 'error', 'hang']
  let fault = 'ok'
  const server = createServer(async (req, res) => {
    for await (const _ of req);
    if (req.url === '/api/tags') {
      if (fault === 'refused') return req.socket.destroy()
      return res.end(JSON.stringify({ models: [{ name: 'mini', size: 1 }] }))
    }
    if (req.url === '/api/show')
      return res.end(
        JSON.stringify({
          details: { format: 'gguf' },
          capabilities: ['completion'],
          model_info: { architecture: 'test' },
        }),
      )
    if (fault === 'error') {
      res.statusCode = 500
      return res.end('Fehler')
    }
    res.write(JSON.stringify({ message: { content: 'Teil ' } }) + '\n')
    if (fault === 'cut') return setTimeout(() => req.socket.destroy(), 2)
    if (fault === 'garbage') return res.end('{"message":')
    if (fault === 'hang') return
    res.end(JSON.stringify({ message: { content: 'fertig' }, done: true }) + '\n')
  })
  const origin = await listen(server)
  const real = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const url = new URL(String(input))
    assert.equal(url.origin, 'http://127.0.0.1:11434')
    return real(origin + url.pathname, init)
  }
  const h = new History(':memory:')
  try {
    const position = h.team.save({ type: 'position', name: 'Test', unit: null, policy: allow })
    const id = h.team.save({
      type: 'agent',
      name: 'Lokal',
      provider: 'ollama',
      model: 'mini',
      instructions: '',
      position,
    })
    const room = h.bus.create(
      'Abbrüche',
      h.team.list().agents.filter((a) => a.id === id),
    )
    const chat = new Chat(
      h,
      (_p, prompt, signal, publish, model, report, level) =>
        localChat('ollama', model, prompt, signal, publish, report, level),
      () => {},
      () => true,
      () => true,
    )
    const rounds = Number(process.env.NEXUS_STRESS_STREAMS ?? 600)
    const heap = []
    const times = []
    const states = {}
    for (let i = 0; i < rounds; i++) {
      fault = faults[i % faults.length]
      const message = randomUUID()
      const start = performance.now()
      chat.start({ id: message, room, targets: [id], body: 'Frage ' + i, priority: 'normal' })
      if (fault === 'hang') {
        await wait(20)
        chat.stop()
      }
      await until(() => !chat.active, 'Chat nach ' + fault)
      times.push(performance.now() - start)
      const { state } = h.db.prepare('SELECT state FROM deliveries WHERE message=?').get(message)
      assert.equal(state, fault === 'ok' ? 'done' : fault === 'hang' ? 'stopped' : 'failed', fault)
      states[state] = (states[state] ?? 0) + 1
      if ((i + 1) % (rounds / 6) === 0) {
        global.gc?.()
        heap.push(mib(process.memoryUsage().heapUsed))
      }
    }
    assert.equal(counts(h).letters, rounds + rounds / faults.length)
    // Aborted streams must release their socket. Idle keep-alive sockets close by themselves.
    await until(async () => (await connections(server)) <= 1, 'offene Verbindungen')
    healthy(h)
    return {
      auftraege: rounds,
      zustaende: states,
      medianMs: +median(times).toFixed(1),
      maxMs: +Math.max(...times).toFixed(1),
      heapMiB: heap,
      offeneVerbindungen: await connections(server),
    }
  } finally {
    globalThis.fetch = real
    h.close()
    await stop(server)
  }
}

/** The server restarts between writes, and every third answer is lost after it was stored. */
async function team() {
  const temp = temporary('team')
  const active = join(temp.dir, 'team')
  const [key] = setup(active, 'Test', [{ name: 'Ada', role: 'Inhaber' }])
  let target = ''
  let drop = false
  const proxy = createServer(async (req, res) => {
    const chunks = []
    for await (const part of req) chunks.push(part)
    try {
      const answer = await fetch(target + req.url, {
        method: req.method,
        headers: { authorization: req.headers.authorization, 'content-type': 'application/json' },
        body: Buffer.concat(chunks),
      })
      const body = Buffer.from(await answer.arrayBuffer())
      if (drop) return req.socket.destroy()
      res.writeHead(answer.status, { 'content-type': 'application/json' })
      res.end(body)
    } catch {
      req.socket.destroy()
    }
  })
  let server
  try {
    const origin = await listen(proxy)
    const send = (command) => exchange({ origin, token: key, command })
    const ids = []
    let lost = 0
    let recognized = 0
    let unreachable = 0
    for (let restart = 0; restart < 15; restart++) {
      await assert.rejects(send({ action: 'read' }), /nicht erreichbar/)
      unreachable++
      server = createTeamServer(active)
      target = await listen(server)
      for (let i = 0; i < 6; i++) {
        const item = {
          id: randomUUID(),
          version: 0,
          kind: 'Dokument',
          title: 'Eintrag ' + ids.length,
          body: 'Text',
          done: false,
          owner: '',
        }
        drop = i % 3 === 2
        if (drop) {
          await assert.rejects(send({ action: 'write', item }), /möglicherweise schon gespeichert/)
          lost++
          drop = false
          // The client cannot know whether the write arrived. Repeating it must not add a copy.
          const state = await send({ action: 'write', item })
          assert.equal(state.items.filter((x) => x.id === item.id).length, 1)
          assert.equal(state.items.find((x) => x.id === item.id).version, 1)
          recognized++
        } else await send({ action: 'write', item })
        ids.push(item.id)
      }
      const state = await send({ action: 'read' })
      assert.deepEqual(state.items.map((x) => x.id).toSorted(), ids.toSorted())
      await stop(server)
      server = undefined
      target = 'http://127.0.0.1:1'
    }
    return {
      neustarts: 15,
      eintraege: ids.length,
      verloreneAntworten: lost,
      erkannteWiederholungen: recognized,
      nichtErreichbar: unreachable,
    }
  } finally {
    if (server) await stop(server)
    await stop(proxy)
    await temp.remove()
  }
}

/** A CLI stand-in with its own child process. Both have to end after an abort. */
async function processes() {
  const code =
    "const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});" +
    "process.stdout.write(process.pid+' '+c.pid+'\\n');setInterval(()=>{},1000)"
  const times = []
  for (let i = 0; i < 20; i++) {
    const control = new AbortController()
    let text = ''
    const running = command(
      process.execPath,
      ['-e', code],
      process.cwd(),
      '',
      control.signal,
      20000,
      (part) => (text += part),
    )
    running.catch(() => {})
    await until(() => text.includes('\n'), 'Start des Testprozesses')
    const pids = text.trim().split(' ').map(Number)
    assert.ok(pids.every(alive))
    const start = performance.now()
    control.abort()
    await assert.rejects(running, /Abgebrochen/)
    await until(() => !pids.some(alive), 'Ende von Prozess und Kindprozess')
    times.push(performance.now() - start)
  }
  return {
    abbrueche: times.length,
    medianMs: Math.round(median(times)),
    maxMs: Math.round(Math.max(...times)),
    verbliebeneProzesse: 0,
  }
}

/** Writes until it is killed and confirms every stored record on stdout afterwards. */
async function writer() {
  const h = new History(join(dir, 'nexus.sqlite'))
  const say = (kind, id) => process.stdout.write(kind + ' ' + id + '\n')
  const team = h.team.list()
  const agent = team.agents.find((a) => a.name === 'Agent 0')
  const room = h.bus.rooms().find((r) => r.members.some((m) => m.id === agent.id)).id
  // One card stays in the middle of a model call that never answers.
  const card = h.tasks.save({
    form: { title: 'Unterbrochen', criteria: 'Prüfbar', subtasks: 'Schritt eins', owner: agent.id },
  })
  const runner = new TaskRunner(
    h,
    () => new Promise(() => {}),
    () => {},
    () => true,
    () => true,
  )
  void runner.start({
    type: 'start',
    id: card.id,
    version: card.version,
    plan: JSON.stringify(plan(card, team, () => true)),
  })
  say('active', card.id)
  for (let i = 0; ; i++) {
    const letter = randomUUID()
    h.bus.post({ id: letter, room, targets: [agent.id], body: 'Frage ' + i, priority: 'normal' })
    say('letters', letter)
    const job = h.bus.claim(letter)
    if (i % 2) say('letters', h.bus.complete(job, agent, 'Antwort ' + i))
    say('tasks', h.tasks.save({ form: { title: 'Karte ' + i } }).id)
    const run = h.begin({ mode: 'direct', author: 'codex', prompt: 'Auftrag ' + i }, () => true)
    say('runs', run)
    if (i % 2) h.finish(run, 'done')
    say('notes', h.memory.edit({ type: 'save', form: { title: 'Notiz ' + i, body: 'Text' } }).id)
    await new Promise(setImmediate)
  }
}
async function kills() {
  const temp = temporary('kill')
  try {
    await seed(temp.dir, scaled(0.2))
    const file = join(temp.dir, 'nexus.sqlite')
    const known = { letters: new Set(), tasks: new Set(), runs: new Set(), notes: new Set() }
    const active = []
    const opened = []
    const rounds = 25
    for (let i = 0; i < rounds; i++) {
      const child = spawn(process.execPath, [self, 'writer', temp.dir], {
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      let out = ''
      let err = ''
      child.stdout.setEncoding('utf8').on('data', (s) => (out += s))
      child.stderr.setEncoding('utf8').on('data', (s) => (err += s))
      const closed = once(child, 'close')
      await until(() => out.includes('notes ') || child.exitCode !== null, 'Schreibprozess')
      assert.equal(child.exitCode, null, err)
      await wait(20 + ((i * 37) % 150))
      child.kill('SIGKILL')
      await closed
      const lines = out.split('\n')
      // The last piece may be cut off. Only complete lines are confirmed records.
      lines.pop()
      for (const line of lines) {
        const [kind, id] = line.split(' ')
        if (kind === 'active') active.push(id)
        else known[kind].add(id)
      }
      const start = performance.now()
      const h = new History(file)
      opened.push(performance.now() - start)
      try {
        healthy(h)
        for (const [table, ids] of Object.entries(known)) {
          const stored = new Set(
            h.db
              .prepare('SELECT id FROM ' + table)
              .all()
              .map((r) => r.id),
          )
          assert.deepEqual(
            [...ids].filter((id) => !stored.has(id)),
            [],
            table,
          )
        }
        assert.equal(h.tasks.get(active.at(-1)).state, 'Wartet auf Benutzer')
      } finally {
        h.close()
      }
    }
    // An interrupted card continues without a second copy of its step.
    const h = new History(file)
    try {
      const task = h.tasks.get(active.at(-1))
      const runner = new TaskRunner(
        h,
        async () => 'Fertig',
        () => {},
        () => true,
        () => true,
      )
      await runner.start({
        type: 'resume',
        id: task.id,
        version: task.version,
        plan: task.checkpoint.plan,
      })
      const done = h.tasks.get(task.id)
      assert.equal(done.readyForApproval, true)
      assert.equal(done.outputs.length, 1)
      return {
        abstuerze: rounds,
        bestaetigteDatensaetze: Object.values(known).reduce((n, s) => n + s.size, 0),
        verloren: 0,
        oeffnenMedianMs: +median(opened).toFixed(1),
        oeffnenMaxMs: +Math.max(...opened).toFixed(1),
        aufrufeNachFortsetzung: done.meter.calls,
      }
    } finally {
      h.close()
    }
  } finally {
    await temp.remove()
  }
}
async function restarts() {
  const temp = temporary('restart')
  try {
    await seed(temp.dir, scaled(1))
    const file = join(temp.dir, 'nexus.sqlite')
    let expected
    const times = []
    const heap = []
    for (let i = 0; i < 100; i++) {
      const start = performance.now()
      const h = new History(file)
      times.push(performance.now() - start)
      try {
        expected ??= counts(h)
        assert.deepEqual(counts(h), expected)
      } finally {
        h.close()
      }
      if ((i + 1) % 25 === 0) {
        global.gc?.()
        heap.push(mib(process.memoryUsage().heapUsed))
      }
    }
    return {
      neustarts: times.length,
      ersteHaelfteMs: +median(times.slice(0, 50)).toFixed(1),
      zweiteHaelfteMs: +median(times.slice(50)).toFixed(1),
      heapMiB: heap,
      datensaetze: expected,
    }
  } finally {
    await temp.remove()
  }
}
