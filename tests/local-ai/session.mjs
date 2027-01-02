// Whole measuring session for local agents: idle, model, NEXUS window, agents, contexts, release.
// Nothing is measured with a model unless --startfreigabe is given. --probelauf rehearses every
// step with an artificial service. Loads one model for the session and unloads it at the end.
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus, homedir, release as windows, totalmem } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs, promisify } from 'node:util'
import { History } from '../../dist/core/history.js'
import { mention } from '../../dist/shared/routing.js'
import { allow, mib, temporary } from '../stress/data.mjs'
import { alive, ended, launch, started, until } from '../stress/window.mjs'
import { fakeStudio } from './fake.mjs'
import { ask, busy, danger, load, median, monitor, round } from './measure.mjs'
import { advise, benchmark, folder, loaded, markdown, previous } from './run.mjs'
import { tasks } from './tasks.mjs'

const identifier = 'nexus-messung'
const longAnswer = 'Schreibe einen sehr langen Aufsatz über die Geschichte der Seefahrt.'

/** First moment after `from` at which three samples in a row are back at the earlier level. */
export function settled(samples, from, before) {
  const calm = (s) =>
    (s.gpu === null || s.gpu <= (before.gpuMean ?? 0) + 10) &&
    (s.vram === null || s.vram <= (before.vramMax ?? Infinity) + 0.3)
  const list = samples.filter((s) => s.at >= from)
  const at = list.findIndex((_, i) => i + 2 < list.length && list.slice(i, i + 3).every(calm))
  return at < 0 ? null : round((list[at].at - from) / 1000)
}
/** Made-up report that fills most of a context, with one fact to find in the middle. */
export function filler(context) {
  const places = ['Nord', 'Süd', 'Ost', 'West']
  // The rest stays free for thinking and the answer. One token is about 2.5 characters here.
  const size = Math.max(1000, (context - 4500) * 2.5)
  const lines = []
  for (let i = 1, length = 0; length < size; i++) {
    lines.push(`Eintrag ${i}: Halle ${places[i % 4]} meldet ${(i * 7) % 13} Störungen.`)
    length += lines.at(-1).length + 1
  }
  lines.splice(lines.length >> 1, 0, 'Das Kennwort der Messung lautet Ahornblatt.')
  return lines.join('\n') + '\n\nWie lautet das Kennwort? Antworte nur: Kennwort: <Wort>'
}

const center = (list) => round(median(list), 1)
const high = (list) => (list.length ? round(Math.max(...list), 1) : null)
/** Operates the NEXUS window about once per second and notes every delay. */
async function operate(app, page) {
  await app.evaluate(() => {
    const state = (globalThis.probe = { gaps: [], last: performance.now() })
    state.timer = setInterval(() => {
      const now = performance.now()
      state.gaps.push(now - state.last)
      state.last = now
    }, 5)
  })
  await page.evaluate(() => {
    const state = (window.comfort = { on: true, views: [], reads: [], frames: [], blocked: [] })
    const watch = new PerformanceObserver((list) =>
      state.blocked.push(...list.getEntries().map((e) => e.duration)),
    )
    watch.observe({ entryTypes: ['longtask'] })
    let last = performance.now()
    const frame = (now) => {
      state.frames.push(now - last)
      last = now
      if (state.on) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    const press = (name) =>
      Array.from(document.querySelectorAll('button'))
        .find((b) => b.textContent.trim() === name)
        .click()
    state.done = (async () => {
      while (state.on) {
        for (const [name, ready] of [
          ['Neuer Auftrag', () => document.querySelector('.bench:not([hidden])')],
          ['Leitstand', () => !document.querySelector('.bench:not([hidden])')],
        ]) {
          const start = performance.now()
          press(name)
          await window.when(ready, name)
          document.body.offsetHeight
          state.views.push(performance.now() - start)
        }
        const start = performance.now()
        await window.nexus.snapshot()
        state.reads.push(performance.now() - start)
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
      watch.disconnect()
    })()
  })
  return async () => {
    const seen = await page.evaluate(async () => {
      window.comfort.on = false
      await window.comfort.done
      const { views, reads, frames, blocked } = window.comfort
      return { views, reads, frames: frames.slice(1), blocked }
    })
    const gaps = await app.evaluate(() => {
      clearInterval(globalThis.probe.timer)
      return globalThis.probe.gaps
    })
    return {
      rounds: seen.reads.length,
      viewMs: center(seen.views),
      viewMaxMs: high(seen.views),
      snapshotMs: center(seen.reads),
      snapshotMaxMs: high(seen.reads),
      frameMs: center(seen.frames),
      frameMaxMs: high(seen.frames),
      blockedMaxMs: high(seen.blocked) ?? 0,
      mainGapMaxMs: high(gaps),
    }
  }
}
/** CPU of all NEXUS processes as a share of one core, and their memory. */
async function footprint(app, seconds) {
  const read = () =>
    app.evaluate(({ app }) =>
      app.getAppMetrics().map((p) => ({
        type: p.type,
        cpu: p.cpu.cumulativeCPUUsage ?? null,
        ram: p.memory.workingSetSize * 1024,
        own: (p.memory.privateBytes ?? 0) * 1024,
      })),
    )
  const sum = (list, key) => list.reduce((a, p) => a + p[key], 0)
  const before = await read()
  await wait(seconds * 1000)
  const after = await read()
  return {
    processes: after.length,
    cpuOneCorePercent: after.every((p) => p.cpu !== null)
      ? round((100 * (sum(after, 'cpu') - sum(before, 'cpu'))) / seconds, 2)
      : null,
    ramMiB: mib(sum(after, 'ram')),
    privateMiB: mib(sum(after, 'own')),
  }
}
/** Empty profile with four agents for the loaded model, each with its own room. */
function profile(dir) {
  const h = new History(join(dir, 'nexus.sqlite'))
  try {
    const position = h.team.save({
      type: 'position',
      name: 'Messung',
      unit: null,
      policy: allow,
    })
    const ids = Array.from({ length: 4 }, (_, i) =>
      h.team.save({
        type: 'agent',
        name: 'Lokal ' + (i + 1),
        provider: 'studio',
        position,
        model: identifier,
        instructions: 'Antworte auf Deutsch.',
      }),
    )
    const team = new Map(h.team.list().agents.map((a) => [a.id, a]))
    return ids.map((id, i) => ({
      id,
      name: team.get(id).name,
      room: h.bus.create('Messung ' + (i + 1), [team.get(id)]),
    }))
  } finally {
    h.close()
  }
}

const call = (page, name, input) =>
  page.evaluate(([name, input]) => window.nexus[name](input), [name, input])
const open = (page) =>
  call(page, 'snapshot').then((s) =>
    s.queue.jobs.filter((j) => j.state === 'wartet' || j.state === 'läuft'),
  )
async function post(page, agents, prompt) {
  const { settings } = (await call(page, 'snapshot')).queue
  await call(page, 'queueAction', { type: 'settings', ...settings, parallel: agents.length })
  for (const agent of agents)
    await call(page, 'post', {
      room: agent.room,
      id: randomUUID(),
      targets: [agent.id],
      priority: 'normal',
      body: `${mention(agent.name)} [Prüflauf ${randomUUID()}]\n${prompt}`,
    })
}

export async function session({ origin, lms, options, report, save, say, watch, pause }) {
  const { key, context, parallel, rounds, most, list, idle } = options
  const temp = temporary('local-ai')
  const guard = () => danger(watch.samples)
  const check = () => {
    const reason = guard()
    if (reason) throw Error(reason)
  }
  const since = () => performance.now()
  const host = 'tests/local-ai/host.cjs'
  let app
  const loadModel = async (context, parallel) => {
    const from = since()
    await lms(
      ...['load', key, '--gpu', 'max', '--context-length', String(context)],
      ...['--parallel', String(parallel), '--identifier', identifier, '-y'],
    )
    const model = (await loaded(origin)).find((m) => m.id === identifier)
    if (!model) throw Error('Das Modell ist nach dem Laden nicht sichtbar.')
    const seconds = round((since() - from) / 1000)
    await wait(pause)
    check()
    return { model, seconds, load: load(watch.samples, since() - pause) }
  }
  /** Waits up to a minute until the computer is back at the earlier level. */
  const released = async (from, before) => {
    for (let i = 0; i < 60 && settled(watch.samples, from, before) === null; i++) await wait(1000)
    return settled(watch.samples, from, before)
  }
  try {
    say('Leerlauf des Rechners')
    let from = since()
    await wait(idle)
    report.idle = load(watch.samples, from)
    const reason = busy(watch.samples)
    if (reason) throw Error(reason)
    save()

    say('NEXUS im Leerlauf')
    const agents = profile(temp.dir)
    let window = await launch(temp.dir, host)
    app = window.app
    await wait(pause)
    from = since()
    report.nexusIdle = await footprint(app, idle / 1000)
    report.nexusIdle.computer = load(watch.samples, from)
    let finish = await operate(app, window.page)
    await wait(idle)
    report.nexusIdle.comfort = await finish()
    await app.close()
    app = undefined
    save()

    say('Modell laden')
    report.estimate = (
      await lms('load', key, '--context-length', String(context), '--estimate-only')
    ).trim()
    report.beforeModel = load(watch.samples, since() - 3000)
    const first = await loadModel(context, parallel)
    report.model = first
    save()

    window = await launch(temp.dir, host)
    app = window.app
    const { page } = window
    await until(
      page,
      () => window.nexus.snapshot().then((s) => s.providers.studio.ready),
      'LM Studio in NEXUS',
    )
    await wait(pause)
    from = since()
    await wait(idle)
    report.modelIdle = load(watch.samples, from)

    report.runs = []
    for (let count = 1; count <= most; count++) {
      say(count + ' Agent(en)')
      try {
        previous(report.runs, first.model, count)
      } catch (error) {
        report.stoppedAt = { agents: count, reason: error.message }
        break
      }
      finish = await operate(app, page)
      const run = await benchmark({
        origin,
        model: first.model,
        agents: count,
        rounds,
        list,
        watch,
        guard,
      })
      const end = since()
      run.comfort = await finish()
      run.date = new Date().toISOString()
      run.idle = report.modelIdle
      run.releaseSeconds = await released(end, report.modelIdle)
      report.runs.push(run)
      save()
      check()
    }
    report.advice = advise(report.runs, first.model)

    // The same way as in daily use: queue, connection and time limits of NEXUS itself.
    report.nexusRuns = []
    for (let count = 1; count <= Math.min(report.runs.length, 2); count++) {
      say(count + ' Auftrag/Aufträge über NEXUS')
      from = since()
      await post(page, agents.slice(0, count), list[0].prompt)
      while ((await open(page)).length) {
        check()
        await wait(200)
      }
      report.nexusRuns.push({
        agents: count,
        seconds: round((since() - from) / 1000),
        load: load(watch.samples, from),
      })
      save()
    }
    say('Abbruch in NEXUS')
    await post(page, agents.slice(0, 1), longAnswer)
    await until(page, () => window.nexus.snapshot().then((s) => !!s.active), 'Auftrag startet')
    await wait(pause)
    from = since()
    await call(page, 'stop')
    report.stop = { releaseSeconds: await released(from, report.modelIdle) }
    // The service has to answer again after a stop.
    const again = await ask(
      origin,
      identifier,
      'Antworte nur mit: bereit',
      AbortSignal.timeout(6e5),
    )
    report.stop.answersAgain = !again.error
    report.errors = window.errors
    await app.close()
    app = undefined
    // Finished jobs leave the overview, so the result is read from the profile.
    const h = new History(join(temp.dir, 'nexus.sqlite'))
    try {
      report.nexusJobs = h.db
        .prepare('SELECT state,reason,attempts,calls,started,ended FROM jobs ORDER BY started')
        .all()
        .map(({ started, ended, ...job }) => ({ ...job, ms: ended - started }))
    } finally {
      h.close()
    }
    save()

    report.contexts = []
    for (const size of options.contexts) {
      say('Kontext ' + size)
      await lms('unload', identifier)
      await wait(pause)
      const before = load(watch.samples, since() - 2000)
      const state = await loadModel(size, 1)
      const stop = new AbortController()
      const timer = setInterval(() => guard() && stop.abort(Error(guard())), 500)
      const answer = await ask(
        origin,
        identifier,
        `[Prüflauf ${randomUUID()}]\n${filler(size)}`,
        AbortSignal.any([stop.signal, AbortSignal.timeout(6e5)]),
      )
      clearInterval(timer)
      report.contexts.push({
        context: size,
        loadSeconds: state.seconds,
        vramModelGiB: round(state.load.vramMax - before.vramMax),
        found: answer.text.includes('Ahornblatt'),
        error: answer.error,
        promptTokens: answer.promptTokens,
        firstTokenMs: answer.firstTokenMs,
        promptTokensPerSecond: answer.firstTokenMs
          ? round((answer.promptTokens * 1000) / answer.firstTokenMs)
          : null,
        tokensPerSecond: answer.tokensPerSecond,
        load: load(watch.samples, answer.start, answer.end),
      })
      save()
      check()
      // The next size needs more memory. Stop before the graphics card is full.
      if (state.load.vramFreeMin !== null && state.load.vramFreeMin < 1) break
    }
    report.complete = true
  } catch (error) {
    report.complete = false
    report.reason = error.message
  } finally {
    await app?.close().catch(() => {})
    const from = since()
    await lms('unload', identifier).catch(() => {})
    if (report.beforeModel) {
      report.unloadSeconds = await released(from, report.beforeModel)
      report.afterModel = load(watch.samples, since() - 3000)
    }
    for (const pid of started) if (alive(pid)) process.kill(pid, 'SIGKILL')
    await ended([...started])
    await temp.remove()
    save()
  }
  return report
}

async function main() {
  const { values } = parseArgs({
    options: {
      startfreigabe: { type: 'boolean', default: false },
      probelauf: { type: 'boolean', default: false },
      kurz: { type: 'boolean', default: false },
      modell: { type: 'string' },
      kontext: { type: 'string', default: '32768' },
      plaetze: { type: 'string', default: '4' },
      runden: { type: 'string', default: '3' },
      bis: { type: 'string', default: '4' },
    },
  })
  const { probelauf, kurz } = values
  const watch = monitor()
  const fake = probelauf ? await fakeStudio(1234) : null
  let server = false
  const studio = async (...args) =>
    (
      await promisify(execFile)(join(homedir(), '.lmstudio', 'bin', 'lms.exe'), args, {
        windowsHide: true,
        timeout: 600_000,
      })
    ).stdout
  const lms = fake?.lms ?? studio
  const report = {
    date: new Date().toISOString(),
    rehearsal: probelauf,
    system: {
      cpu: cpus()[0].model,
      threads: cpus().length,
      ramGiB: round(totalmem() / 1024 ** 3),
      windows: windows(),
      node: process.version,
    },
  }
  const begin = performance.now()
  const say = (text) => console.log(round((performance.now() - begin) / 1000) + ' s', text)
  try {
    await wait(6000)
    if (!probelauf && !values.startfreigabe) {
      console.log('Rechner:', load(watch.samples), 'Belegt:', busy(watch.samples) ?? 'nein')
      console.log('Ohne --startfreigabe wird nichts geladen und nichts gemessen.')
      return
    }
    if (!probelauf && !values.modell) throw Error('--modell fehlt')
    const name = report.date.slice(0, 19).replace(/\D/g, '') + (kurz ? '-kurz' : '-sitzung')
    const save = () => {
      if (probelauf) return
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, name + '.json'), JSON.stringify(report, null, 1) + '\n')
    }
    if (!fake) {
      // A service that was already running belongs to somebody else and stays on.
      server = !(await loaded().catch(() => null))
      if (server) await studio('server', 'start', '--port', '1234', '--bind', '127.0.0.1')
      if ((await loaded()).length) throw Error('In LM Studio ist bereits ein Modell geladen.')
    }
    await session({
      origin: fake?.origin ?? 'http://127.0.0.1:1234',
      lms,
      report,
      save,
      say,
      watch,
      pause: probelauf ? 1500 : 5000,
      options: {
        key: values.modell ?? 'probe',
        context: Number(values.kontext),
        parallel: Number(values.plaetze),
        rounds: kurz || probelauf ? 1 : Number(values.runden),
        most: kurz ? 1 : Number(values.bis),
        list: tasks,
        idle: probelauf ? 3000 : kurz ? 15_000 : 60_000,
        contexts: kurz ? [] : [8192, 16384, 32768, 65536, 131072],
      },
    })
    for (const run of report.runs ?? []) console.log(markdown(run))
    const { runs, ...rest } = report
    console.log(JSON.stringify({ ...rest, comfort: runs?.map((r) => r.comfort) }, null, 1))
    if (!report.complete) process.exitCode = 1
  } finally {
    if (server) await studio('server', 'stop').catch(() => {})
    fake?.close()
    watch.stop()
  }
}
if (import.meta.main) await main()
