// Zwei gebaute Programme, simulierte Anbieter, kein Modellaufruf. Die alte Version arbeitet wirklich
// und wird mitten in einer Aufgabe beendet. Die neue Version setzt diese Arbeit fort.
import { _electron } from 'playwright'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { schema } from '../dist/core/schema.js'
import { assertKept, dump, readSchema, wait } from './fixtures/upgrade.mjs'

const [old, current] = process.argv.slice(2)
if (!old || !current) throw Error('Pfade zur alten und neuen Programmdatei angeben.')
const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-upgrade-work-')))
const profile = join(root, 'profil')
const file = join(profile, 'nexus.sqlite')
const log = join(root, 'aufrufe.txt')
writeFileSync(log, '')
const calls = () => readFileSync(log, 'utf8').split('\n').filter(Boolean)
const until = async (check, text) => {
  for (let i = 0; i < 150; i++) {
    if (await check()) return
    await wait(100)
  }
  assert.fail(text)
}
let app, page
// No login, no settings and no installed program of the user is within reach.
const home = join(root, 'benutzer')
mkdirSync(home)
const keep = ['SystemRoot', 'windir', 'TEMP', 'TMP', 'DISPLAY', 'XAUTHORITY']
const clean = Object.fromEntries(
  Object.entries(process.env).filter(([key]) =>
    keep.some((k) => k.toLowerCase() === key.toLowerCase()),
  ),
)
const launch = (path, more) =>
  _electron.launch({
    args: ['tests/upgrade-work-host.cjs', '--smoke', '--user-data-dir=' + profile],
    env: {
      ...clean,
      PATH: '',
      HOME: home,
      USERPROFILE: home,
      APPDATA: home,
      LOCALAPPDATA: home,
      NEXUS_TEST_APP: archive(path),
      NEXUS_TEST_CALLS: log,
      NEXUS_TEST_PLAN: '[]',
      ...more,
    },
  })
/** The program code inside a packaged version. */
const archive = (path) =>
  [
    join(dirname(resolve(path)), 'resources', 'app.asar'),
    join(dirname(resolve(path)), '..', 'Resources', 'app.asar'),
  ].find((p) => existsSync(p)) ?? assert.fail('app.asar fehlt neben ' + path)
/** `answers` lists what happens to each call from this start on. Empty means a normal answer. */
async function open(path, answers = []) {
  app = await launch(path, { NEXUS_TEST_PLAN: JSON.stringify(answers) })
  page = await app.firstWindow()
  await page.waitForFunction(() => !!window.nexus)
  await until(
    () =>
      page.evaluate(async () => {
        await window.nexus.refresh()
        const { providers } = await window.nexus.snapshot()
        // Without a key the paid providers report their own state.
        return ['codex', 'claude', 'ollama', 'studio'].every(
          (p) => !providers[p] || providers[p].label === 'Simulation',
        )
      }),
    'Anbieter nicht ersetzt',
  )
}
const close = () => app.close()
async function kill() {
  const pid = await app.evaluate(() => process.pid)
  process.kill(pid, 'SIGKILL')
  await until(() => {
    try {
      process.kill(pid, 0)
      return false
    } catch {
      return true
    }
  }, 'Programm läuft noch')
}
const snapshot = () => page.evaluate(() => window.nexus.snapshot())
const tasks = () => page.evaluate(() => window.nexus.tasks())
const card = async (title) => (await tasks()).find((t) => t.title === title)
/** Starts or continues a card with the plan the running version makes itself. */
async function run(title, type = 'start') {
  const task = await card(title)
  const data = await snapshot()
  const plan = await app.evaluate((_e, { task, data }) => globalThis.steps(task, data), {
    task,
    data,
  })
  await page.evaluate((action) => window.nexus.runTask(action), {
    type,
    id: task.id,
    version: task.version,
    plan,
  })
  return card(title)
}
/** False if the older version does not know this kind of card. */
const save = (form) =>
  page.evaluate(
    (f) =>
      window.nexus.saveTask({ form: f }).then(
        () => true,
        (e) => {
          if (/Ungültige Eingabe/.test(e.message)) return false
          throw e
        },
      ),
    { criteria: 'Ergebnis liegt vor', ...form },
  )
const start = async (input) => {
  await page.evaluate((i) => window.nexus.start(i), input)
  let latest
  await until(async () => {
    latest = (await snapshot()).runs.find((r) => r.title === input.prompt)
    return latest && latest.state !== 'running'
  }, 'Auftrag nicht beendet')
  assert.equal(latest.state, 'done', latest.error)
  return latest
}
const used = async () =>
  page.evaluate(
    async () => (await window.nexus.usageOverview?.({ scope: 'all', hours: 0 }))?.totals,
  )

try {
  // ---- Nothing real may be reachable. Otherwise the test ends before NEXUS starts.
  app = await launch(old, { NEXUS_TEST_BARRIERS: '1' })
  assert.deepEqual(await app.evaluate(() => globalThis.held), [true, true, true, true])
  await app.close()

  // ---- Older version: profiles, finished work and a killed task.
  await open(old)
  const team = await page.evaluate(async () => {
    const api = window.nexus
    const allow = 'allow'
    const form = { type: 'position', name: 'Team', unit: null }
    const basic = { online: allow, review: allow, context: allow, contact: allow }
    await api
      .saveTeam({ ...form, policy: { ...basic, delegation: allow } })
      .catch(() => api.saveTeam({ ...form, policy: basic }))
    const position = (await api.snapshot()).team.positions[0].id
    // Version 0.8.2 has no local models yet.
    const local = (await api.snapshot()).providers.ollama ? 'ollama' : 'codex'
    for (const [provider, name] of [
      [local, 'Lokal'],
      ['codex', 'Arbeit'],
      ['claude', 'Prüfung'],
    ])
      await api.saveTeam({
        type: 'agent',
        provider,
        name,
        position,
        model: 'mini',
        instructions: '',
      })
    const { agents } = (await api.snapshot()).team
    return { local, ...Object.fromEntries(agents.map((a) => [a.name, a.id])) }
  })
  const pool = (...names) =>
    names.map((name, i) => ({ id: team[name], tier: i ? 'high' : 'low', effort: false }))
  const auto = { localOnly: false, pool: pool('Lokal', 'Arbeit') }
  const features = {
    review: await save({ title: 'Gemischtes Review', owner: team.Lokal, reviewer: team.Prüfung }),
    auto: await save({ title: 'Automatische Wahl', routing: auto }),
    autoReview: await save({
      title: 'Automatik mit Review',
      routing: auto,
      reviewer: team.Prüfung,
    }),
    fallback: await save({
      title: 'Ausfall offen',
      owner: team.Lokal,
      routing: { ...auto, fallback: team.Arbeit },
    }),
  }
  const title = 'Unterbrochen'
  const interrupted = features.fallback
    ? {
        owner: team.Lokal,
        reviewer: team.Prüfung,
        routing: { ...auto, fallback: team.Arbeit },
      }
    : features.auto
      ? { reviewer: team.Prüfung, routing: auto }
      : { owner: team.Lokal, reviewer: team.Prüfung }
  assert.ok(await save({ title, subtasks: 'Teil A\nTeil B', ...interrupted }))
  for (const name of ['Gemischtes Review', 'Automatik mit Review'])
    if (await card(name)) {
      const done = await run(name)
      assert.ok(done.readyForApproval, name + ' · ' + done.events.at(-1).text)
      assert.equal(done.outputs.at(-1).name, 'Prüfung')
    }
  const input = {
    author: 'codex',
    mode: 'review',
    prompt: 'Entwurf prüfen',
    agents: { codex: team.Arbeit, claude: team.Prüfung },
  }
  const reviewed = await start(input)
  const mixed = await start({
    ...input,
    author: 'ollama',
    prompt: 'Lokaler Entwurf',
    agents: { ollama: team.Lokal, codex: team.Arbeit },
  }).catch(() => undefined)
  await close()

  // Part A is answered. Part B hangs, with a replacement after its outage.
  await open(old, features.fallback ? ['', 'Ausfall', 'hängt'] : ['', 'hängt'])
  const first = calls().length
  const running = run(title).catch(() => {})
  await until(() => calls().length === first + 2, 'Teil B nicht begonnen')
  if (features.fallback) {
    await running
    run(title, 'resume').catch(() => {})
    await until(() => calls().length === first + 3, 'Ersatz nicht begonnen')
  }
  const usageBefore = await used()
  await kill()
  const worker = calls().at(-1)
  const from = readSchema(file)
  const before = dump(file)
  const made = calls().length

  // ---- Newer version: everything kept, nobody asked.
  await open(current)
  assert.equal(calls().length, made)
  const paused = await card(title)
  assert.equal(paused.state, 'Wartet auf Benutzer')
  assert.equal(paused.outputs.length, 1)
  assert.equal(!!paused.checkpoint.outage, features.fallback)
  assert.deepEqual(
    (await snapshot()).team.agents.map((a) => [a.name, a.id, a.provider, a.model]).sort(),
    [
      ['Arbeit', team.Arbeit, 'codex', 'mini'],
      ['Lokal', team.Lokal, team.local, 'mini'],
      ['Prüfung', team.Prüfung, 'claude', 'mini'],
    ],
  )
  if (usageBefore) assert.deepEqual(await used(), usageBefore)
  await close()
  assert.equal(readSchema(file), schema)
  assertKept(before, dump(file))

  // ---- The open step continues where it stopped. Part A is not asked again.
  await open(current)
  const done = await run(title, 'resume')
  assert.ok(done.readyForApproval, done.events.at(-1).text)
  assert.deepEqual(calls().slice(made), [worker, 'claude'])
  assert.deepEqual(
    done.outputs.map((o) => o.line),
    ['Teil A', 'Teil B', done.outputs[2].line],
  )
  assert.deepEqual(done.outputs[0], paused.outputs[0])
  assert.equal(done.meter.calls, paused.meter.calls + 2)
  if (features.fallback)
    assert.match(
      (await app.evaluate(() => globalThis.asked)).at(-1),
      /Ersatz jetzt einsetzen: Arbeit/,
    )
  const since = (await used()).calls
  assert.equal(since, (usageBefore?.calls ?? 0) + 2)

  // ---- Cards that were only planned before, and follow-up questions to the same reviewer.
  const planned = []
  if (features.auto) planned.push(['Automatische Wahl', ['ollama']])
  if (features.fallback) planned.push(['Ausfall offen', ['ollama']])
  for (const [name, expected] of planned) {
    const at = calls().length
    const result = await run(name)
    assert.ok(result.readyForApproval, name + ' · ' + result.events.at(-1).text)
    assert.deepEqual(calls().slice(at), expected, name)
  }
  for (const [source, pair] of [
    [reviewed, ['codex', 'claude']],
    ...(mixed ? [[mixed, ['ollama', 'codex']]] : []),
  ]) {
    const at = calls().length
    const messages = await page.evaluate((id) => window.nexus.messages(id), source.id)
    assert.deepEqual(
      messages.map((m) => m.sender),
      ['user', ...pair],
    )
    await start({
      author: source.author,
      mode: 'review',
      prompt: 'Nachfrage',
      context: { source: source.id, senders: [pair[0]] },
    })
    assert.deepEqual(calls().slice(at), pair)
  }
  await close()
  const known = Object.entries({
    'gemischtes Review im Board': features.review,
    'automatische Modellwahl': features.auto,
    Ausfallprofil: features.fallback,
    'gemischtes Review im Auftrag': !!mixed,
    Verbrauchserfassung: !!usageBefore,
  })
  console.log(
    'Arbeit über das Upgrade · Schema ' +
      from +
      ' → ' +
      schema +
      ' OK · ' +
      known
        .map(([name, has]) => name + ': ' + (has ? 'geprüft' : 'noch nicht vorhanden'))
        .join(', '),
  )
} finally {
  await Promise.race([app?.close().catch(() => {}), wait(5000)])
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
