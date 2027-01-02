import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, expect, it } from 'vitest'
import { LOCAL_TIMEOUT_DEFAULTS } from '../core/local-timeouts'
import { ask, busy, danger, exceeded, load, nexusLimits } from './local-ai/measure.mjs'
import { advise, benchmark, choose, loaded, markdown, overlap, previous } from './local-ai/run.mjs'
import { fakeStudio } from './local-ai/fake.mjs'
import { long, runCode, tasks } from './local-ai/tasks.mjs'

let server: Server | undefined
afterEach(() => {
  server?.closeAllConnections()
  server?.close()
  server = undefined
})
type Options = { finish?: string; delay?: number; drop?: number; usage?: boolean }
/** Artificial LM Studio. Answers known tasks with their sample solution. */
async function fake({ finish = 'stop', delay = 0, drop = Infinity, usage = true }: Options = {}) {
  const seen = { posts: 0, lists: 0, active: 0, most: 0, prompts: [] as string[] }
  server = createServer(async (request, response) => {
    if (request.method === 'GET') {
      const gone = ++seen.lists > drop
      response.end(
        JSON.stringify({
          models: [
            {
              type: 'llm',
              key: 'qwen/test',
              size_bytes: 2 ** 30,
              quantization: { name: 'Q4_K_M' },
              loaded_instances: gone
                ? []
                : [{ id: 'qwen/test', config: { context_length: 16384, parallel: 2 } }],
            },
            {
              type: 'llm',
              key: 'fern',
              size_bytes: 1,
              remote_host: 'x',
              loaded_instances: [{ id: 'fern' }],
            },
            { type: 'llm', key: 'aus', size_bytes: 1, loaded_instances: [] },
            { type: 'embedding', key: 'e', size_bytes: 1, loaded_instances: [{ id: 'e' }] },
          ],
        }),
      )
      return
    }
    let body = ''
    for await (const part of request) body += part
    const prompt: string = JSON.parse(body).messages[0].content
    seen.posts++
    seen.prompts.push(prompt)
    seen.most = Math.max(seen.most, ++seen.active)
    const send = (event: object) => response.write('data: ' + JSON.stringify(event) + '\n\n')
    send({ choices: [{ delta: { reasoning_content: 'denke' } }] })
    await new Promise((done) => setTimeout(done, delay))
    const text = tasks.find((t) => prompt.endsWith(t.prompt))?.sample ?? 'bereit'
    send({ choices: [{ delta: { content: text } }] })
    send({ choices: [{ delta: {}, finish_reason: finish }] })
    if (usage) send({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 21 } })
    response.end('data: [DONE]\n\n')
    seen.active--
  })
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done))
  return { origin: 'http://127.0.0.1:' + (server.address() as AddressInfo).port, seen }
}
const never = new AbortController().signal
const sample = (extra = {}) => ({
  at: 1,
  cpu: 5,
  ram: 10,
  ramFree: 20,
  commitFree: 9,
  gpu: 2,
  vram: 2,
  vramFree: 10,
  heat: 40,
  fullscreen: false,
  ...extra,
})

it('bewertet jede Musterlösung mit 1 und eine leere Antwort nicht als richtig', async () => {
  for (const task of tasks) {
    expect(await task.score(task.sample), task.id).toBe(1)
    expect(await task.score('Keine Ahnung.'), task.id).toBeLessThan(0.5)
  }
  expect(new Set(tasks.map((t) => t.group)).size).toBe(6)
  const sums = long.most.map((place: string) => (long.faults as Record<string, number>)[place])
  expect(sums[0], 'eindeutige Lösung').toBeGreaterThan(sums[1])
})
it('führt Modellcode ohne Dateien und weitere Programme aus', async () => {
  const code = (body: string) => '```js\nfunction f() { ' + body + ' }\n```'
  const escape = 'const p = this.constructor.constructor("return process")(); '
  expect(await runCode(code('return 1'), 'f', [[0, 1]])).toBe(1)
  expect(
    await runCode(code('return typeof process + typeof require'), 'f', [[0, 'undefinedundefined']]),
  ).toBe(1)
  const files = escape + 'return p.getBuiltinModule("fs").readdirSync(".").length > 0'
  expect(await runCode(code(files), 'f', [[0, true]])).toBe(0)
  const programs =
    escape + 'return p.getBuiltinModule("child_process").spawnSync(p.execPath).pid > 0'
  expect(await runCode(code(programs), 'f', [[0, true]])).toBe(0)
  expect(await runCode(code('for (;;) {}'), 'f', [[0, 1]])).toBe(0)
})
it('misst Denkbeginn, ersten Text und Tokenrate getrennt', async () => {
  const { origin } = await fake({ delay: 60 })
  const answer = await ask(origin, 'qwen/test', 'Test', never)
  expect(answer).toMatchObject({ error: null, text: 'bereit', promptTokens: 10, outputTokens: 21 })
  expect(answer.firstTextMs! - answer.firstTokenMs!).toBeGreaterThan(40)
  expect(answer.tokensPerSecond).toBeCloseTo(20000 / (answer.end - answer.first!), 0)
})
it('vergleicht jede Phase mit den Zeitlimits von NEXUS', async () => {
  const { discoveryMs: _, ...limits } = LOCAL_TIMEOUT_DEFAULTS
  expect(nexusLimits).toEqual(limits)
  const { origin } = await fake({ delay: 60 })
  const { phases } = await ask(origin, 'qwen/test', 'Test', never)
  // Thinking arrives at once but does not count as visible text.
  expect(phases.firstContentMs).toBeGreaterThan(40)
  expect(phases.totalMs).toBeGreaterThanOrEqual(phases.firstContentMs!)
  expect(exceeded(phases)).toEqual([])
  expect(exceeded({ ...phases, firstContentMs: 180_001, idleMs: null })).toEqual(['firstContentMs'])
  const stopped = await ask(origin, 'qwen/test', 'Test', AbortSignal.timeout(20))
  expect(stopped.phases.idleMs).toBeNull()
})
it('empfiehlt nur gemessene Agentenzahlen mit klarem Gewinn', () => {
  const model = { id: 'a', quantization: 'Q4', context: 32768 }
  const run = (agents: number, speed: number | null, extra = {}) => ({
    date: '2027-01-0' + agents,
    agents,
    model,
    complete: true,
    load: { ramFreeMin: 5, commitFreeMin: 5 },
    summary: { errors: 0, quality: 0.9, combinedTokensPerSecond: speed, limits: [{ over: 0 }] },
    ...extra,
  })
  const one = run(1, 20)
  expect(advise([], model)).toBeNull()
  expect(advise([one], model)).toEqual({ agents: 1, reason: '2 Agent(en): nicht gemessen' })
  expect(advise([one, run(2, 30)], model)).toMatchObject({ agents: 2 })
  expect(advise([one, run(2, 21)], model)).toMatchObject({ agents: 1 })
  expect(advise([one, run(2, null)], model)).toMatchObject({ agents: 1 })
  for (const load of [
    null,
    { ramFreeMin: 2, commitFreeMin: 5 },
    { ramFreeMin: 5, commitFreeMin: 2 },
  ])
    expect(advise([one, run(2, 30, { load })], model)).toMatchObject({ agents: 1 })
  const slow = { summary: { ...one.summary, limits: [{ over: 1 }] } }
  expect(advise([run(1, 20, slow)], model)).toMatchObject({ agents: 0 })
  expect(advise([run(2, 30)], model), 'ohne Lauf mit einem Agenten').toBeNull()
})
it('erfindet keine Werte bei fehlender Verbrauchsmeldung, Kürzung oder Abbruch', async () => {
  const { origin } = await fake({ usage: false })
  expect(await ask(origin, 'm', 'Test', never)).toMatchObject({
    outputTokens: null,
    tokensPerSecond: null,
  })
  server!.close()
  const short = await fake({ finish: 'length' })
  expect(await ask(short.origin, 'm', 'Test', never)).toMatchObject({
    error: 'Antwort am Tokenlimit gekürzt',
    tokensPerSecond: null,
  })
  const stopped = await ask(short.origin, 'm', 'Test', AbortSignal.abort(Error('Spiel')))
  expect(stopped).toMatchObject({
    error: 'Abgebrochen: Spiel',
    firstTokenMs: null,
    tokensPerSecond: null,
  })
  expect(load([])).toMatchObject({ cpuMean: null, gpuMax: null, vramMax: null })
})
it('nimmt nur geladene lokale Modelle mit genug Kontext und Plätzen', async () => {
  const { origin, seen } = await fake()
  const models = await loaded(origin)
  expect(models.map((m: { id: string }) => m.id)).toEqual(['qwen/test'])
  expect(seen.posts).toBe(0)
  expect(choose(models, 2).id).toBe('qwen/test')
  expect(() => choose([{ ...models[0], parallel: 1 }], 2)).toThrow('gleichzeitige Anfragen')
  expect(() => choose([{ ...models[0], context: 8192 }], 2)).toThrow('16384')
  expect(() => choose([], 1)).toThrow('Kein passendes Modell')
  expect(() => choose([...models, ...models], 1)).toThrow('Mehrere Modelle')
  expect(() => choose([{ ...models[0], context: 4096 }], 1)).toThrow('Kontext')
})
it('erlaubt zwei Agenten erst nach stabilem Lauf mit einem', () => {
  const model = { id: 'a', quantization: 'Q4', context: 8192 }
  const good = { agents: 1, model, complete: true, summary: { errors: 0 }, load: { ramFreeMin: 4 } }
  expect(() => previous([], model, 1)).not.toThrow()
  expect(() => previous([good], model, 2)).not.toThrow()
  for (const bad of [
    { complete: false },
    { summary: { errors: 1 } },
    { load: { ramFreeMin: 2 } },
    { model: { ...model, context: 16384 } },
  ])
    expect(() => previous([{ ...good, ...bad }], model, 2)).toThrow('Zuerst')
  expect(() => previous([good], model, 3)).toThrow('Zuerst')
})
it('wertet eine am Tokenlimit gekürzte Antwort nicht als Ausfall', async () => {
  const model = { id: 'a', quantization: 'Q4', context: 8192 }
  const run = (summary: object) => [
    { agents: 1, model, complete: true, summary, load: { ramFreeMin: 4 } },
  ]
  expect(() => previous(run({ errors: 2, cuts: 2 }), model, 2)).not.toThrow()
  expect(() => previous(run({ errors: 2, cuts: 1 }), model, 2)).toThrow('Zuerst')
  const { origin } = await fake({ finish: 'length' })
  const [loadedModel] = await loaded(origin)
  const result = await benchmark({ origin, model: loadedModel, rounds: 1, list: [tasks[0]] })
  expect(result.reason, 'das Aufwärmen muss vollständig sein').toContain('Aufwärmen')
})
it('lädt und entlädt im Probelauf nur das eigene Modell', async () => {
  const studio = await fakeStudio()
  try {
    expect(await loaded(studio.origin)).toEqual([])
    await studio.lms('load', 'probe', '--context-length', '8192', '--estimate-only')
    expect(await loaded(studio.origin), 'Schätzung lädt nichts').toEqual([])
    await studio.lms(
      ...['load', 'probe', '--context-length', '32768', '--parallel', '4'],
      ...['--identifier', 'nexus-messung'],
    )
    expect(await loaded(studio.origin)).toMatchObject([
      { id: 'nexus-messung', context: 32768, parallel: 4 },
    ])
    await studio.lms('unload', 'nexus-messung')
    expect(await loaded(studio.origin)).toEqual([])
  } finally {
    studio.close()
  }
})
it('misst zwei Agenten gleichzeitig und schreibt einen Bericht', async () => {
  const { origin, seen } = await fake({ delay: 30 })
  const [model] = await loaded(origin)
  const list = tasks.filter((t) => t.group !== 'Programmierung')
  const result = await benchmark({ origin, model, agents: 2, rounds: 1, list })
  expect(result).toMatchObject({ complete: true, reason: null, summary: { errors: 0, quality: 1 } })
  expect(result.calls).toHaveLength(list.length * 2)
  expect(seen.most).toBe(2)
  expect(result.summary!.overlapSeconds).toBeGreaterThan(0)
  expect(new Set(seen.prompts).size, 'keine wiederverwendeten Anfragen').toBe(seen.posts)
  const text = markdown({ date: 'heute', ...result })
  expect(text).toContain('| Langer Text | 2 | 0 | 1 |')
  expect(text).toContain('| GPU-Temperatur höchstens | nicht messbar |')
  expect(text).toContain('| Längste Pause ohne sichtbaren Text | 90 s |')
  expect(
    overlap([
      { first: 0, end: 1000 },
      { first: 1000, end: 2000 },
    ]),
  ).toBe(0)
})
it('stellt keine Anfrage, wenn der Rechner belegt oder das Modell entladen ist', async () => {
  const { origin, seen } = await fake({ drop: 3 })
  const [model] = await loaded(origin)
  const blocked = await benchmark({ origin, model, ready: () => 'Spiel aktiv' })
  expect(blocked).toMatchObject({ complete: false, reason: 'Spiel aktiv', summary: null })
  expect(seen.posts).toBe(0)
  const gone = await benchmark({ origin, model })
  expect(gone.complete).toBe(false)
  expect(gone.reason).toContain('nicht mehr geladen')
  expect(seen.posts).toBe(2)
})
it('bricht laufende Anfragen bei Gefahr ab', async () => {
  const { origin } = await fake({ delay: 3000 })
  const [model] = await loaded(origin)
  const result = await benchmark({ origin, model, guard: () => 'Spiel gestartet' })
  expect(result.complete).toBe(false)
  expect(result.reason).toContain('Spiel gestartet')
})
it('erkennt Spiele, Auslastung und knappen Speicher', () => {
  const six = (extra = {}) => Array.from({ length: 6 }, () => sample(extra))
  expect(busy(six())).toBeUndefined()
  expect(busy([])).toContain('noch nicht')
  expect(busy(six({ fullscreen: true }))).toContain('Spiel')
  expect(busy(six({ fullscreen: null }))).toContain('nicht erkennbar')
  expect(busy(six({ gpu: 60 }))).toContain('Grafikkarte')
  expect(busy(six({ gpu: null }))).toContain('nicht messbar')
  expect(danger(six())).toBeUndefined()
  expect(danger(six({ ramFree: 1 }))).toContain('Arbeitsspeicher')
  expect(danger([...six(), sample({ ramFree: 1 })])).toBeUndefined()
  expect(danger(six({ commitFree: 1 }))).toContain('zusagen')
  expect(busy(six({ commitFree: 1 }))).toContain('zusagen')
  expect(danger(six({ commitFree: null })), 'nur unter Windows messbar').toBeUndefined()
  expect(danger(six({ heat: 90 }))).toContain('86 Grad')
  expect(danger(six({ fullscreen: true }))).toContain('Spiel')
})
