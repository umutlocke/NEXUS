// Long run of the real app with simulated answers. Memory, handles and processes must not keep growing.
// NEXUS_SOAK_MINUTES sets the duration, NEXUS_SOAK_LOG a file that receives every sample at once.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createTeamServer, setup } from '../../dist/core/team-server.js'
import { mention } from '../../dist/shared/routing.js'
import { History } from '../../dist/core/history.js'
import { connect, median, mib, scaled, seed, temporary } from './data.mjs'
import { active, alive, ended, idle, launch, started } from './window.mjs'

const minutes = Number(process.env.NEXUS_SOAK_MINUTES ?? 3)
const pause = Number(process.env.NEXUS_SOAK_PAUSE ?? 5000)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const temp = temporary('soak')
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
    },
  })
/** Open handles of the main process and the number of all its descendants. */
async function system(pid) {
  if (process.platform !== 'win32') {
    const { stdout } = await promisify(execFile)('ps', ['-A', '-o', 'pid=,ppid='])
    return { handles: null, processes: below(stdout, pid) }
  }
  const { stdout } = await promisify(execFile)(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `"H $((Get-Process -Id ${pid}).HandleCount)"; Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }`,
    ],
    { windowsHide: true, maxBuffer: 8 * 1048576 },
  )
  return { handles: Number(/^H (\d+)/m.exec(stdout)[1]), processes: below(stdout, pid) }
}
function below(text, root) {
  const rows = [...text.matchAll(/^\s*(\d+)\s+(\d+)\s*$/gm)].map((m) => [+m[1], +m[2]])
  const found = new Set([root])
  for (let size = 0; size !== found.size;) {
    size = found.size
    for (const [pid, parent] of rows) if (found.has(parent)) found.add(pid)
  }
  return found.size - 1
}

await seed(temp.dir, scaled(1))
connect(temp.dir, scaled(1))
const source = join(temp.dir, 'quelle')
const work = join(temp.dir, 'arbeit')
mkdirSync(join(source, 'src'), { recursive: true })
for (let i = 0; i < 300; i++) writeFileSync(join(source, 'src', i + '.txt'), 'Zeile\n'.repeat(50))
git(source, 'init', '-q', '-b', 'main')
git(source, 'add', '-A')
git(source, 'commit', '-q', '-m', 'Basis')
git(temp.dir, 'clone', '-q', source, work)
git(work, 'config', 'user.name', 'Test')
git(work, 'config', 'user.email', 'test@example.invalid')

// Every third request to the team server loses its answer.
const [key] = setup(join(temp.dir, 'team'), 'Test', [{ name: 'Ada', role: 'Inhaber' }])
const server = createTeamServer(join(temp.dir, 'team'))
server.listen(0, '127.0.0.1')
await once(server, 'listening')
let requests = 0
const proxy = createServer(async (req, res) => {
  const chunks = []
  for await (const part of req) chunks.push(part)
  const answer = await fetch('http://127.0.0.1:' + server.address().port + req.url, {
    method: req.method,
    headers: { authorization: req.headers.authorization, 'content-type': 'application/json' },
    body: Buffer.concat(chunks),
  })
  const text = await answer.text()
  if (++requests % 3 === 0) return req.socket.destroy()
  res.writeHead(answer.status, { 'content-type': 'application/json' })
  res.end(text)
})
proxy.listen(0, '127.0.0.1')
await once(proxy, 'listening')
const origin = 'http://127.0.0.1:' + proxy.address().port

const samples = []
let reloaded
const done = {
  zyklen: 0,
  laeufe: 0,
  chats: 0,
  abbrueche: 0,
  terminals: 0,
  commits: 0,
  klone: 0,
  teamVerluste: 0,
}
try {
  const { app, page, errors, pid } = await launch(temp.dir)
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const pick = (dir) =>
      app.evaluate(({ dialog }, dir) => {
        dialog.showMessageBoxSync = () => 1
        dialog.showOpenDialogSync = () => [dir]
      }, dir)
    const call = (name, input) =>
      page.evaluate(([name, input]) => window.nexus[name](input), [name, input])
    const show = async (name) => {
      await page.getByRole('button', { name, exact: true }).first().click()
      await wait(400)
    }
    await pick(work)
    const project = (await call('pickProject')).find((p) => p.root.endsWith('arbeit')).id
    await call('permitProject', project)
    const item = {
      id: randomUUID(),
      version: 0,
      kind: 'Dokument',
      title: 'Dauerlauf',
      body: '',
      done: false,
      owner: '',
    }
    const signIn = async () => {
      for (let i = 0; ; i++) {
        try {
          return await call('teamConnect', { origin, token: key })
        } catch (error) {
          if (i > 3) throw error
        }
      }
    }
    await signIn()
    const task = await call('saveTask', { form: { title: 'Dauerlauf' } })
    const { queue, rooms: known } = await call('snapshot')
    await call('queueAction', { type: 'settings', ...queue.settings, parallel: 4 })
    const rooms = known.filter((r) => r.title !== 'Langer Chat').slice(0, 4)

    const cycle = async (n) => {
      for (const view of ['Leitstand', 'Graph', 'Wissen', 'Neuer Auftrag']) await show(view)
      const start = (prompt) => call('start', { prompt, author: 'codex', mode: 'direct' })
      await start('Auftrag ' + n)
      await idle(page)
      await start('Abbruch ' + n)
      await idle(page)
      await start('Hängt ' + n)
      await active(page)
      await call('stop')
      await idle(page)
      done.laeufe += 3
      done.abbrueche += 2
      // Four messages in different rooms are answered at the same time.
      for (const { id: room, members } of rooms) {
        const [{ id, name }] = members
        const body = mention(name) + ' Langsam ' + n
        await call('post', { room, id: randomUUID(), targets: [id], priority: 'normal', body })
      }
      await idle(page)
      done.chats += rooms.length
      // The same entries are changed again, so growing data does not look like a leak.
      const card = await call('readTask', task.id)
      await call('saveTask', {
        id: card.id,
        version: card.version,
        form: { title: 'Dauerlauf ' + (n % 2) },
      })
      const [shell] = (await call('shells')).names.filter((s) => s !== 'Git Bash')
      const id = randomUUID()
      await call('terminal', { type: 'open', id, shell })
      await call('terminal', { type: 'write', id, data: 'echo Test\r' })
      await wait(1500)
      await call('terminal', { type: 'close', id })
      done.terminals++
      const file = 'src/' + (n % 300) + '.txt'
      writeFileSync(join(work, file), 'Stand ' + n + '\n')
      await call('gitStatus', project)
      await call('gitDiff', { id: project, path: file, side: 'worktree' })
      await call('gitStage', { id: project, paths: [file] })
      const { reference } = await call('gitCommitPreview', project)
      await call('gitCommit', {
        id: project,
        reference,
        message: 'Stand ' + n,
        foreign: false,
        sensitive: false,
      })
      await call('gitBranches', project)
      await call('gitFetch', project)
      done.commits++
      for (let i = 0; i < 3; i++) {
        const next = { ...item, body: 'Stand ' + n + '/' + i }
        const space = await call('teamExchange', { action: 'write', item: next })
          .catch(() => {
            done.teamVerluste++
            return call('teamExchange', { action: 'write', item: next })
          })
          .catch(() => call('teamExchange', { action: 'write', item: next }))
        assert.equal(space.items.length, 1)
        assert.equal(space.items[0].version, item.version + 1)
        item.version++
      }
      if (n % 10 === 0) {
        const target = join(temp.dir, 'klon-' + n)
        mkdirSync(target)
        await pick(target)
        await call('pickCloneTarget')
        const list = await call('cloneRepo', { source, target })
        const added = list.find((p) => p.root.endsWith('klon-' + n))
        await call('forgetProject', added.id)
        await rm(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
        done.klone++
      }
      done.zyklen++
    }

    let previous
    const sample = async () => {
      await cdp.send('HeapProfiler.collectGarbage')
      const { metrics } = await cdp.send('Performance.getMetrics')
      const value = (name) => metrics.find((m) => m.name === name).value
      const main = await app.evaluate(({ app }) => {
        process.getBuiltinModule('v8').setFlagsFromString('--expose-gc')
        process.getBuiltinModule('vm').runInNewContext('gc')()
        const all = app.getAppMetrics()
        const memory = (type) =>
          all.filter((m) => m.type === type).reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024
        const { user, system } = process.cpuUsage()
        return {
          heap: process.memoryUsage().heapUsed,
          extern: process.memoryUsage().external,
          rss: memory('Browser'),
          fensterRss: memory('Tab'),
          gpuRss: memory('GPU'),
          cpu: (user + system) / 1e6,
          aktiv: process.getActiveResourcesInfo().length,
        }
      })
      const start = performance.now()
      await page.evaluate(() => window.nexus.snapshot())
      const snapshotMs = +(performance.now() - start).toFixed(1)
      const row = {
        minute: +((performance.now() - begin) / 60000).toFixed(1),
        zyklen: done.zyklen,
        hauptHeapMiB: mib(main.heap),
        hauptExternMiB: mib(main.extern),
        hauptRssMiB: Math.round(main.rss),
        fensterHeapMiB: mib(value('JSHeapUsedSize')),
        fensterRssMiB: Math.round(main.fensterRss),
        gpuRssMiB: Math.round(main.gpuRss),
        domKnoten: value('Nodes'),
        listener: value('JSEventListeners'),
        ressourcen: main.aktiv,
        ...(await system(pid)),
        snapshotMs,
        dbMiB: mib(statSync(join(temp.dir, 'nexus.sqlite')).size),
        hauptCpuProzent: previous
          ? +(
              (100 * (main.cpu - previous.cpu)) /
              ((performance.now() - previous.at) / 1000)
            ).toFixed(1)
          : null,
      }
      previous = { cpu: main.cpu, at: performance.now() }
      samples.push(row)
      if (process.env.NEXUS_SOAK_LOG)
        appendFileSync(process.env.NEXUS_SOAK_LOG, JSON.stringify(row) + '\n')
    }

    const begin = performance.now()
    const every = Math.max(15000, (minutes * 60000) / 200)
    let next = 0
    for (let n = 0; performance.now() - begin < minutes * 60000; n++) {
      await cycle(n)
      if (performance.now() - begin >= next) {
        await wait(1000)
        await sample()
        next = performance.now() - begin + every
      }
      await wait(pause)
    }
    await sample()
    // A reloaded window only holds what it shows. Anything missing afterwards had been left behind.
    // React keeps a second copy of every row once it has been updated, hence the extra cycles.
    await page.reload()
    await signIn() // NEXUS forgets the team login on every navigation
    for (let i = 0; i < 2; i++) await cycle(done.zyklen)
    await wait(1000)
    await sample()
    reloaded = samples.pop()
    assert.deepEqual(errors, [])
    done.gleichzeitig = await app.evaluate(() => globalThis.load.most)
    assert.equal(done.gleichzeitig, 4)
  } finally {
    await app.close()
  }
  const h = new History(join(temp.dir, 'nexus.sqlite'))
  try {
    const ends = (kind) =>
      Object.fromEntries(
        h.db
          .prepare('SELECT state,count(*) n FROM jobs WHERE kind=? GROUP BY state')
          .all(kind)
          .map((r) => [r.state, r.n]),
      )
    assert.deepEqual(ends('Chat'), { fertig: done.chats })
    assert.equal(ends('Auftrag').fertig, done.zyklen)
    assert.equal(
      Object.values(ends('Auftrag')).reduce((a, b) => a + b, 0),
      done.laeufe,
    )
  } finally {
    h.close()
  }
} finally {
  proxy.close()
  proxy.closeAllConnections()
  server.close()
  server.closeAllConnections()
  for (const pid of started) if (alive(pid)) process.kill(pid, 'SIGKILL')
  await ended([...started])
  await temp.remove()
}
// The first quarter is warm-up. After it, the second quarter is compared with the last one.
const quarter = Math.floor(samples.length / 4)
const part = (from) => samples.slice(from, from + Math.max(1, quarter))
const early = part(quarter)
const late = samples.slice(-Math.max(1, quarter))
const hours = (median(late.map((s) => s.minute)) - median(early.map((s) => s.minute))) / 60
const report = Object.keys(samples[0])
  .filter((name) => !['minute', 'zyklen'].includes(name) && samples.at(-1)[name] !== null)
  .map((name) => {
    const [a, b] = [early, late].map((list) => median(list.map((s) => s[name])))
    return {
      wert: name,
      zweitesViertel: a,
      letztesViertel: b,
      jeStunde: +((b - a) / hours).toFixed(2),
    }
  })
console.log(JSON.stringify({ minuten: minutes, ...done }))
console.table(report)
console.log('Fenster vor und nach dem Neuladen')
console.table([samples.at(-1), reloaded], ['fensterHeapMiB', 'domKnoten', 'listener'])
if (process.env.NEXUS_REPORT)
  writeFileSync(
    process.env.NEXUS_REPORT,
    JSON.stringify({ done, report, samples, reloaded }, null, 2),
  )
console.log('Stress soak OK')
