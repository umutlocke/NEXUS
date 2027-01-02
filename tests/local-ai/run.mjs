// Local benchmark for LM Studio. Without --belastungstest-freigegeben it only checks, no model call.
// Never loads, unloads or downloads a model and changes no setting in LM Studio.
import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus, release, totalmem } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import {
  ask,
  busy,
  danger,
  exceeded,
  load,
  median,
  monitor,
  nexusLimits,
  round,
} from './measure.mjs'
import { tasks } from './tasks.mjs'

const studio = 'http://127.0.0.1:1234'
export const folder = join(import.meta.dirname, 'ergebnisse')
// Longest task plus 4,000 tokens for the answer.
export const contextNeeded = 8192

/** Loaded local language models. Reading the list does not load anything. */
export async function loaded(origin = studio) {
  const response = await fetch(origin + '/api/v1/models', {
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw Error('Modellliste antwortet mit HTTP ' + response.status)
  const { models } = await response.json()
  return models
    .filter((m) => m.type === 'llm' && m.size_bytes > 0 && !m.remote_host && !m.remote_model)
    .flatMap((m) =>
      (m.loaded_instances ?? []).map((i) => ({
        id: i.id,
        key: m.key,
        quantization: m.quantization?.name ?? null,
        fileGiB: round(m.size_bytes / 1024 ** 3),
        context: i.config?.context_length ?? null,
        parallel: i.config?.parallel ?? null,
        config: i.config ?? {},
      })),
    )
}
export function choose(models, agents, wanted) {
  const list = wanted ? models.filter((m) => m.id === wanted) : models
  if (!list.length) throw Error('Kein passendes Modell geladen. Bitte selbst in LM Studio laden.')
  if (list.length > 1)
    throw Error(
      'Mehrere Modelle geladen. Eines mit --modell wählen: ' + list.map((m) => m.id).join(', '),
    )
  const [model] = list
  // Parallel requests may share one context, so the longest task has to fit once per agent.
  const needed = contextNeeded * agents
  if (!(model.context >= needed))
    throw Error(`Kontext von mindestens ${needed} Token nötig, gemeldet: ${model.context}`)
  // With fewer slots LM Studio queues the requests and the run would not be parallel.
  if (agents > 1 && !(model.parallel >= agents))
    throw Error(`LM Studio meldet ${model.parallel} gleichzeitige Anfragen, nötig sind ${agents}`)
  return model
}
/** Failed calls. An answer cut by the token limit of this benchmark is weak, but not unstable. */
const failures = (summary) => summary.errors - (summary.cuts ?? 0)
/** More agents only after a complete, error-free run of the same setup with one agent less. */
export function previous(results, model, agents) {
  if (agents === 1) return
  const found = results.find(
    (r) =>
      r.agents === agents - 1 &&
      r.model.id === model.id &&
      r.model.quantization === model.quantization &&
      r.model.context === model.context &&
      r.complete &&
      !failures(r.summary) &&
      r.load.ramFreeMin >= 3,
  )
  if (!found)
    throw Error(
      `Zuerst ein vollständiger, fehlerfreier Lauf mit ${agents - 1} Agent(en) und mindestens 3 GiB freiem Arbeitsspeicher.`,
    )
}

/**
 * How many agents the measured runs support. Needs every step up to that number and stops at the
 * first run that fails a rule. Without a measurement there is no advice.
 */
export function advise(results, model) {
  let best = null
  for (let agents = 1; agents <= 4; agents++) {
    const run = results
      .filter(
        (r) =>
          r.agents === agents &&
          r.model.id === model.id &&
          r.model.quantization === model.quantization &&
          r.model.context === model.context,
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1)
    const stay = (reason) => ({
      agents: best?.agents ?? 0,
      reason: `${agents} Agent(en): ${reason}`,
    })
    if (!run) return best ? stay('nicht gemessen') : null
    if (!run.complete || failures(run.summary)) return stay('Lauf unvollständig oder mit Fehlern')
    if (run.summary.limits.some((l) => l.over)) return stay('Zeitlimit von NEXUS überschritten')
    const { ramFreeMin, commitFreeMin } = run.load ?? {}
    if (!(ramFreeMin >= 3) || commitFreeMin < 3)
      return stay('weniger als 3 GiB Speicher frei oder nicht gemessen')
    if (best) {
      const before = best.run.summary,
        now = run.summary
      if (!(now.combinedTokensPerSecond >= 1.2 * before.combinedTokensPerSecond))
        return stay('weniger als 20 % mehr Durchsatz oder nicht messbar')
      if (now.quality < before.quality - 0.1) return stay('schlechtere Antworten')
    }
    best = { agents, run }
  }
  return { agents: best.agents, reason: 'mehr erlaubt NEXUS nicht' }
}

/** Seconds in which at least two answers were being written at the same time. */
export function overlap(calls) {
  const marks = calls
    .filter((c) => c.first !== null)
    .flatMap((c) => [
      [c.first, 1],
      [c.end, -1],
    ])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let active = 0,
    since = 0,
    sum = 0
  for (const [at, step] of marks) {
    if (active > 1) sum += at - since
    active += step
    since = at
  }
  return round(sum / 1000)
}
export function summarize(calls) {
  const one = (list) => ({
    calls: list.length,
    errors: list.filter((c) => c.error).length,
    cuts: list.filter((c) => c.cut).length,
    quality: round(list.reduce((a, c) => a + c.quality, 0) / list.length, 2),
    firstTokenMs: median(list.map((c) => c.firstTokenMs)),
    firstTextMs: median(list.map((c) => c.firstTextMs)),
    totalMs: median(list.filter((c) => !c.error).map((c) => c.totalMs)),
    tokensPerSecond: median(list.map((c) => c.tokensPerSecond)),
  })
  const seconds =
    (Math.max(...calls.map((c) => c.end)) - Math.min(...calls.map((c) => c.start))) / 1000
  const known = calls.every((c) => Number.isFinite(c.outputTokens))
  return {
    ...one(calls),
    seconds: round(seconds),
    combinedTokensPerSecond: known
      ? round(calls.reduce((a, c) => a + c.outputTokens, 0) / seconds, 2)
      : null,
    overlapSeconds: overlap(calls),
    limits: Object.entries(nexusLimits).map(([phase, limit]) => ({
      phase,
      limit,
      longest: Math.max(...calls.map((c) => c.phases[phase] ?? 0)),
      over: calls.filter((c) => exceeded(c.phases).includes(phase)).length,
    })),
    groups: Object.fromEntries(
      [...new Set(calls.map((c) => c.group))].map((g) => [
        g,
        one(calls.filter((c) => c.group === g)),
      ]),
    ),
  }
}

/** `guard` returns a reason to stop, `ready` a reason not to begin the next request. */
export async function benchmark({
  origin = studio,
  model,
  agents = 1,
  rounds = 3,
  list = tasks,
  seconds = 600,
  watch,
  ready = () => undefined,
  guard = () => undefined,
}) {
  const stop = new AbortController()
  const timer = setInterval(() => {
    const reason = guard()
    if (reason) stop.abort(Error(reason))
  }, 500)
  const calls = []
  // A fresh mark at the start keeps LM Studio from reusing the prompt of an earlier run.
  const send = async (task, agent, turn) => {
    const now = (await loaded(origin)).some((m) => m.id === model.id)
    if (!now)
      throw Error('Modell ist nicht mehr geladen. Der Lauf endet, damit nichts neu geladen wird.')
    const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(seconds * 1000)])
    const answer = await ask(origin, model.id, `[Prüflauf ${randomUUID()}]\n${task.prompt}`, signal)
    return {
      id: task.id,
      group: task.group,
      agent,
      turn,
      ...answer,
      quality: answer.error ? 0 : round(await task.score(answer.text), 2),
      load: watch ? load(watch.samples, answer.start, answer.end) : null,
    }
  }
  let reason = ready() ?? null,
    warmup = null
  try {
    if (!reason) {
      warmup = await send(
        { id: 'aufwärmen', group: '-', prompt: 'Antworte nur mit: bereit', score: () => 1 },
        0,
        0,
      )
      if (warmup.error) throw Error('Aufwärmen fehlgeschlagen: ' + warmup.error)
      await Promise.all(
        Array.from({ length: agents }, async (_, agent) => {
          for (let turn = 1; turn <= rounds; turn++)
            for (let i = 0; i < list.length; i++) {
              // Agents start at different tasks, otherwise they would all do the same at once.
              const task = list[(i + Math.floor((agent * list.length) / agents)) % list.length]
              stop.signal.throwIfAborted()
              calls.push(await send(task, agent + 1, turn))
            }
        }),
      )
    }
  } catch (error) {
    reason = error.message
    stop.abort(error)
  } finally {
    clearInterval(timer)
  }
  if (stop.signal.aborted) reason ??= stop.signal.reason.message
  return {
    agents,
    rounds,
    model,
    reason,
    complete: !reason && calls.length === agents * rounds * list.length,
    warmup,
    summary: calls.length ? summarize(calls) : null,
    load:
      watch && calls.length ? load(watch.samples, Math.min(...calls.map((c) => c.start))) : null,
    calls,
  }
}

const show = (value, unit = '') =>
  value === null || value === undefined ? 'nicht messbar' : String(value).replace('.', ',') + unit
const phaseNames = {
  connectMs: 'Bis der Dienst antwortet',
  firstContentMs: 'Danach bis zum ersten sichtbaren Text, samt Denkphase',
  idleMs: 'Längste Pause ohne sichtbaren Text',
  totalMs: 'Ganzer Aufruf',
}
const time = (ms) => (ms === null ? 'nicht messbar' : show(round(ms / 1000, 2), ' s'))
export function markdown(r) {
  const s = r.summary
  const head = `# ${r.model.id} · ${r.agents} Agent(en)\n\n${r.date} · ${r.model.quantization} · ${show(r.model.fileGiB, ' GiB')} · Kontext ${r.model.context} · ${r.rounds} Runden\n\n**Ergebnis:** ${r.complete ? 'vollständig' : 'abgebrochen, ' + r.reason}\n`
  if (!s) return head
  const row = (name, v) =>
    `| ${name} | ${v.calls} | ${v.errors} | ${show(v.quality)} | ${time(v.firstTokenMs)} | ${time(v.firstTextMs)} | ${time(v.totalMs)} | ${show(v.tokensPerSecond)} |`
  return `${head}
| Bereich | Aufrufe | Fehler | Qualität 0 bis 1 | Erstes Token | Erster Text | Gesamt | Token/s |
|---|---|---|---|---|---|---|---|
${Object.entries(s.groups)
  .map(([name, v]) => row(name, v))
  .join('\n')}
${row('**Alle**', s)}

Davon am Tokenlimit der Prüfung gekürzt: ${s.cuts}. Zeiten und Token/s sind Mediane. Fehler zählen bei der Qualität als 0.

| Gesamter Rechner | Wert |
|---|---|
| Durchsatz aller Agenten | ${show(s.combinedTokensPerSecond, ' Token/s')} |
| Zeit mit gleichzeitiger Ausgabe | ${show(s.overlapSeconds, ' s')} von ${show(s.seconds, ' s')} |
| CPU im Mittel, höchstens | ${show(r.load?.cpuMean, ' %')}, ${show(r.load?.cpuMax, ' %')} |
| GPU im Mittel, höchstens | ${show(r.load?.gpuMean, ' %')}, ${show(r.load?.gpuMax, ' %')} |
| RAM höchstens belegt, mindestens frei | ${show(r.load?.ramMax, ' GiB')}, ${show(r.load?.ramFreeMin, ' GiB')} |
| Zusagbarer Speicher, mindestens frei | ${show(r.load?.commitFreeMin, ' GiB')} |
| VRAM höchstens belegt, mindestens frei | ${show(r.load?.vramMax, ' GiB')}, ${show(r.load?.vramFreeMin, ' GiB')} |
| GPU-Temperatur höchstens | ${show(r.load?.heatMax, ' °C')} |
| Leerlauf vorher: CPU, GPU, RAM, VRAM | ${show(r.idle?.cpuMean, ' %')}, ${show(r.idle?.gpuMean, ' %')}, ${show(r.idle?.ramMax, ' GiB')}, ${show(r.idle?.vramMax, ' GiB')} |

| Zeitlimit in NEXUS | Grenze | Längster Wert | Aufrufe darüber |
|---|---|---|---|
${s.limits.map((l) => `| ${phaseNames[l.phase]} | ${time(l.limit)} | ${time(l.longest)} | ${l.over} |`).join('\n')}
${r.advice ? `\n**Empfehlung nach diesen Messungen:** ${r.advice.agents || 'kein'} Agent(en) gleichzeitig. ${r.advice.reason}.\n` : ''}`
}

async function main() {
  const { values } = parseArgs({
    options: {
      'belastungstest-freigegeben': { type: 'boolean', default: false },
      agenten: { type: 'string', default: '1' },
      runden: { type: 'string', default: '3' },
      modell: { type: 'string' },
    },
  })
  const agents = Number(values.agenten),
    rounds = Number(values.runden)
  // NEXUS allows four at most.
  if (![1, 2, 3, 4].includes(agents)) throw Error('--agenten erlaubt 1 bis 4')
  if (!(Number.isInteger(rounds) && rounds >= 1 && rounds <= 10))
    throw Error('--runden erlaubt 1 bis 10')
  const watch = monitor()
  try {
    await wait(6000)
    const idle = load(watch.samples)
    console.log('Leerlauf:', idle)
    console.log('Rechner frei:', busy(watch.samples) ?? 'ja')
    let model, earlier
    try {
      const models = await loaded()
      console.log('Geladene Modelle:', models)
      model = choose(models, agents, values.modell)
      mkdirSync(folder, { recursive: true })
      earlier = readdirSync(folder)
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(join(folder, f), 'utf8')))
      previous(earlier, model, agents)
    } catch (error) {
      const offline = error.message === 'fetch failed' || error.name === 'TimeoutError'
      console.log(
        'Nicht startbereit:',
        offline ? 'LM Studio antwortet nicht auf Port 1234' : error.message,
      )
      process.exitCode = 1
      return
    }
    if (!values['belastungstest-freigegeben']) {
      console.log('Startbereit. Ohne --belastungstest-freigegeben erfolgt kein Modellaufruf.')
      return
    }
    const result = {
      date: new Date().toISOString(),
      system: {
        cpu: cpus()[0].model,
        threads: cpus().length,
        ramGiB: round(totalmem() / 1024 ** 3),
        windows: release(),
        node: process.version,
      },
      idle,
      ...(await benchmark({
        model,
        agents,
        rounds,
        watch,
        ready: () => busy(watch.samples),
        guard: () => danger(watch.samples),
      })),
    }
    result.advice = advise([...earlier, result], model)
    const name = `${result.date.slice(0, 19).replace(/\D/g, '')}-${model.id.replace(/[^a-z0-9.-]+/gi, '_')}-${agents}`
    writeFileSync(join(folder, name + '.json'), JSON.stringify(result, null, 1) + '\n')
    writeFileSync(join(folder, name + '.md'), markdown(result))
    console.log(markdown(result))
    if (!result.complete) process.exitCode = 1
  } finally {
    watch.stop()
  }
}
if (import.meta.main) await main()
