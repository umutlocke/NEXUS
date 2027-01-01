import { enterComposer } from './enter-composer.mjs'
// Zwei bereits gebaute Programme, ein neuer lokaler Profilordner, kein Modellaufruf.
import { _electron } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { verifyProfile } from '../dist/core/backup.js'
import { schema } from '../dist/core/schema.js'
import {
  assertKept,
  dump,
  endProgram,
  readSchema,
  refused,
  seedCrash,
  seedRows,
  shape,
  wait,
} from './fixtures/upgrade.mjs'

const [old, current, previous = '0.8.2'] = process.argv.slice(2)
if (
  ![
    '0.8.2',
    '0.9.0-beta.1',
    '0.9.0-beta.2',
    '0.9.0-beta.3',
    '0.9.0-beta.4',
    '0.9.0-beta.5',
    '0.9.0-beta.6',
    // Also for later builds of main. They still carry this version, but a newer schema.
    '0.9.0-beta.7',
  ].includes(previous)
)
  throw Error('Ausgangsversion nicht unterstützt.')
let previousReport
if (!old || !current) throw Error('Pfade zur alten und neuen Programmdatei angeben.')
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const root = realpathSync.native(await mkdtemp(join(tmpdir(), 'nexus-upgrade-')))
const profile = join(root, 'profil')
const project = join(root, 'projekt')
const file = join(profile, 'nexus.sqlite')
const fresh = join(root, 'neu')
// NEXUS lists the programs it has started and updates that list on every start.
const stable = ({ processes, ...rest }) => rest
// What a profile shows after the start, if it is not the composer.
const views = new Map()
for (const dir of [profile, project]) mkdirSync(dir)
await writeFile(join(project, 'datei.txt'), 'Nur im Projekt')

async function run(path, expected, action, dir = profile) {
  const app = await _electron.launch({
    executablePath: resolve(path),
    args: [
      '--smoke',
      '--user-data-dir=' + dir,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
  try {
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), expected)
    assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
    const page = await app.firstWindow()
    const view = views.get(dir)
    if (!view) await enterComposer(page)
    await page.locator(view ?? '.composer textarea').waitFor()
    return await action(page, app)
  } finally {
    await app.close()
  }
}
const snapshot = (page) =>
  page.evaluate(async () => {
    const api = window.nexus
    const { team, rooms } = await api.snapshot()
    const matches = await api.notes({ query: 'Umstieg' })
    const id = matches[0].id
    return {
      team,
      rooms,
      tasks: await api.tasks(),
      matches,
      first: await api.readNote({ id, version: 1 }),
      latest: await api.readNote({ id }),
    }
  })
/**
 * Newer versions may add fields, but every older value must still be there. Undefined stands for
 * a function the older version does not have.
 */
function contains(now, before, path = '') {
  if (before === undefined) return
  if (before === null || typeof before !== 'object') return assert.deepEqual(now, before, path)
  assert.equal(Array.isArray(now), Array.isArray(before), path)
  if (Array.isArray(before)) assert.equal(now.length, before.length, path)
  for (const key of Object.keys(before)) contains(now[key], before[key], path + '/' + key)
}
/** What a user sees in the filled profile, read through the version that is running. */
const everything = (page, ids) =>
  page.evaluate(async ({ runs, room }) => {
    const api = window.nexus
    const { team, rooms, runs: list } = await api.snapshot()
    return {
      team,
      rooms,
      runs: list,
      messages: await Promise.all(runs.map((id) => api.messages(id))),
      letters: await api.readRoom(room),
      tasks: await api.tasks(),
      notes: await api.notes({}),
      archive: await api.notes({ archived: true }),
      projects: await api.projects?.(),
      rights: await api.projectRights?.(),
      rule: (await api.usageOverview?.({ scope: 'all', hours: 24 }))?.rule,
      queue: (await api.snapshot()).queue?.settings,
      local: { theme: localStorage.getItem('theme'), skill: localStorage.getItem('skill-draft') },
    }
  }, ids)
const baseline = await run(old, previous, async (page) => {
  if (previous !== '0.8.2') {
    await page.getByRole('button', { name: 'Beta-Test', exact: true }).click()
    const beta = page.getByRole('dialog')
    await beta.getByLabel('Start und Anmeldung').selectOption('Bestanden')
    await beta.getByRole('button', { name: 'Bericht ansehen' }).click()
    previousReport = await beta.locator('pre').textContent()
    assert.match(previousReport, /Start und Anmeldung \| Bestanden/)
    await beta.getByRole('button', { name: 'Beta-Test schließen' }).click()
  }
  await page.evaluate(async () => {
    const api = window.nexus
    await api.saveTeam({
      type: 'position',
      name: 'Testrolle',
      unit: null,
      policy: { online: 'deny', review: 'deny', context: 'deny', contact: 'deny' },
    })
    const position = (await api.snapshot()).team.positions[0].id
    await api.saveTeam({
      type: 'agent',
      provider: 'codex',
      name: 'Testprofil',
      instructions: '',
      model: '',
      position,
    })
    const agent = (await api.snapshot()).team.agents[0].id
    const room = await api.createRoom({ title: 'Testraum', members: [agent] })
    await api.saveTask({ form: { title: 'Testkarte', owner: agent, room } })
    const first = await api.editNote({ type: 'save', form: { title: 'Notiz', body: 'Vorher' } })
    await api.editNote({
      type: 'save',
      base: { id: first.id, version: first.version },
      form: { title: 'Notiz', body: 'Umstieg', grants: [agent] },
    })
  })
  return snapshot(page)
})
assert.equal(baseline.rooms.length, 1)
assert.equal(baseline.tasks.length, 1)
assert.equal(baseline.first.body, 'Vorher')
assert.equal(baseline.latest.grants.length, 1)

// Fill everything else the older version can store. Nothing here starts a model.
const extra = await run(old, previous, async (page, app) => {
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
    dialog.showMessageBoxSync = () => 1
  }, project)
  return page.evaluate(async () => {
    const api = window.nexus
    const { team, rooms } = await api.snapshot()
    const [agent] = team.agents
    const [room] = rooms
    const position = team.positions[0].id
    await api.saveTeam({ type: 'unit', name: 'Entwicklung ä', parent: null })
    await api.saveTeam({
      type: 'agent',
      provider: 'claude',
      name: 'Archivprofil',
      instructions: 'Kurz antworten.\nZweite Zeile 🚀',
      model: '',
      position,
    })
    const second = (await api.snapshot()).team.agents.find((a) => a.name === 'Archivprofil')
    await api.saveTeam({ type: 'state', id: second.id, state: 'inactive' })
    await api.saveTeam({ type: 'state', id: second.id, state: 'archived' })
    const [card] = await api.tasks()
    await api.saveTask({
      form: {
        title: 'Folgekarte',
        description: 'Beschreibung ä 🚀',
        state: 'Geplant',
        priority: 'Hoch',
        due: '2026-12-31',
        depends: [card.id],
        criteria: 'Ergebnis prüfen',
      },
    })
    await api.editNote({
      type: 'save',
      form: { title: 'Abgelegt', body: 'Archivierter Eintrag', tags: ['alt'], archived: true },
    })
    localStorage.setItem('theme', 'light')
    localStorage.setItem('skill-draft', 'Eigener Entwurf ä')
    const [opened] = (await api.pickProject?.()) ?? []
    if (opened)
      await api.saveProjectRight?.({
        project: opened.id,
        role: position,
        action: 'online',
        policy: 'deny',
      })
    await api.saveUsageRule?.({ scope: 'all', hours: 24, calls: 7, tokens: 0, usd: 0 })
    await api.bookmark?.({ kind: 'Aufgabe', id: card.id, saved: true })
    if (opened) await api.assignProject?.({ kind: 'Aufgabe', id: card.id, project: opened.id })
    await api.queueAction?.({ type: 'settings', parallel: 2, rounds: 5, seconds: 600, retries: 0 })
    return { agent, room: room.id, project: opened?.id }
  })
})
const ids = { ...seedRows(file, extra), room: extra.room }
const filled = await run(old, previous, (page) => everything(page, ids))
assert.equal(filled.runs.length, 4)
assert.equal(filled.letters.length, 60)
assert.equal(filled.tasks.length, 3)
assert.equal(filled.notes.length + filled.archive.length, 2)
assert.equal(filled.team.agents.length, 2)
const from = readSchema(file)
const before = dump(file)
const lastBackup = 'vor-schema-' + schema
const backups = () =>
  existsSync(join(profile, 'backups')) ? readdirSync(join(profile, 'backups')).sort() : []
const earlier = backups()

// Both versions at once: the second start ends by itself and leaves the open profile alone.
await run(old, previous, async (page) => {
  const second = spawn(resolve(current), ['--smoke', '--user-data-dir=' + profile], {
    stdio: 'ignore',
  })
  try {
    const ended = await Promise.race([once(second, 'exit').then(() => true), wait(20000)])
    assert.ok(ended, 'Die neue Version läuft neben der alten.')
  } finally {
    await endProgram(second)
  }
  contains(await everything(page, ids), filled)
})
assert.equal(readSchema(file), from)
// That start may have cleared the list of ended programs. The copy has to match this exact state.
const last = dump(file)
assert.deepEqual(stable(last), stable(before))
assert.deepEqual(backups(), earlier)

await run(current, version, async (page) => {
  contains(await snapshot(page), {
    ...baseline,
    rooms: filled.rooms,
    team: filled.team,
    tasks: filled.tasks,
  })
  const now = await everything(page, ids)
  contains(now, filled)
  // Rights the older version did not know stay forbidden.
  now.team.positions.forEach((position, i) => {
    for (const [right, value] of Object.entries(position.policy))
      assert.equal(value, filled.team.positions[i].policy[right] ?? 'deny', right)
  })
  await page.getByRole('button', { name: 'Leitstand', exact: true }).click()
  await page.getByRole('region', { name: 'Leitstand' }).getByText('Testkarte').waitFor()
  const summary = await page.evaluate(() => window.nexus.dashboard())
  assert.deepEqual(summary.cards.map((c) => c.id).sort(), filled.tasks.map((t) => t.id).sort())
  assert.equal(summary.usage.plans, 0)
  assert.equal(summary.activity.messages, 0)
})
// The current version opens the last view again.
views.set(profile, '.dash')

// The files of the closed profile. Every old row is still there, and the tables match a new profile.
const after = dump(file)
assertKept(before, after)
assert.equal(readSchema(file), schema)
await run(current, version, (page) => page.evaluate(() => window.nexus.snapshot()), fresh)
assert.deepEqual(shape(file), shape(join(fresh, 'nexus.sqlite')))
assert.deepEqual(readdirSync(project), ['datei.txt'])
assert.equal(await readFile(join(project, 'datei.txt'), 'utf8'), 'Nur im Projekt')

// The copy made before the upgrade is complete and carries the older state.
const upgraded = from < schema
assert.deepEqual(backups(), upgraded ? [...earlier, lastBackup].sort() : earlier)
const saved = join(profile, 'backups', lastBackup)
if (upgraded) {
  const manifest = await verifyProfile(saved)
  assert.equal(manifest.schema, from)
  assert.equal(manifest.app, version)
  assert.deepEqual(dump(join(saved, 'nexus.sqlite')), last)
}

// A restart changes nothing and makes no further copy. The copy can be restored in the program.
const target = join(root, 'ziel')
mkdirSync(target)
await run(current, version, async (page, app) => {
  contains(await everything(page, ids), filled)
  const choose = (...folders) =>
    app.evaluate(({ dialog }, list) => {
      dialog.showOpenDialogSync = () => [list.shift()]
    }, folders)
  const act = (action) => page.evaluate((a) => window.nexus.profileBackup(a), action)
  await choose(target)
  const { path } = await act('save')
  await choose(path, target)
  assert.equal((await act('restore')).action, 'restore')
  if (!upgraded) return
  await choose(saved, root)
  assert.equal((await act('restore')).action, 'restore')
})
assert.deepEqual(stable(dump(file)), stable(after))
assert.deepEqual(backups(), upgraded ? [...earlier, lastBackup].sort() : earlier)
const restored = [target, root].flatMap((dir) =>
  readdirSync(dir)
    .filter((name) => name.startsWith('NEXUS-Profil-'))
    .map((name) => join(dir, name)),
)
assert.equal(restored.length, upgraded ? 2 : 1)
for (const dir of restored) {
  assertKept(before, dump(join(dir, 'nexus.sqlite')))
  await run(
    current,
    version,
    async (page) => {
      // Display settings belong to the window and are not part of a copy.
      const { local, ...rest } = filled
      contains(await everything(page, ids), rest)
    },
    dir,
  )
}
// Way back: the older version opens the copy it has written itself.
if (upgraded) {
  const back = join(root, 'zurück')
  mkdirSync(back)
  copyFileSync(join(saved, 'nexus.sqlite'), join(back, 'nexus.sqlite'))
  const { local, ...rest } = filled
  await run(old, previous, async (page) => contains(await everything(page, ids), rest), back)
}

// The older version meets the newer profile. Since schema 1 it refuses, before that it opens it.
let downgrade = 'entfällt'
if (upgraded) {
  const newer = join(root, 'neuer')
  mkdirSync(newer)
  const copy = join(newer, 'nexus.sqlite')
  copyFileSync(file, copy)
  const { local, ...rest } = filled
  if (!from) {
    await run(old, previous, async (page) => contains(await everything(page, ids), rest), newer)
    downgrade = 'öffnet ohne Warnung'
  } else if (process.platform === 'win32') {
    assert.match(await refused(resolve(old), newer), /neueren NEXUS-Version/)
    downgrade = 'abgewiesen'
  } else downgrade = 'nicht geprüft'
  assertKept(after, dump(copy))
  assert.equal(readSchema(copy), schema)
  await run(current, version, async (page) => contains(await everything(page, ids), rest), newer)
  assertKept(after, dump(copy))
}

// The older version ended in the middle of work. Nothing may be lost or sent again.
const crashed = join(root, 'absturz')
mkdirSync(crashed)
copyFileSync(upgraded ? join(saved, 'nexus.sqlite') : file, join(crashed, 'nexus.sqlite'))
const broken = seedCrash(join(crashed, 'nexus.sqlite'), extra)
const open = dump(join(crashed, 'nexus.sqlite'))
await run(
  current,
  version,
  async (page) => {
    const state = await page.evaluate(() => window.nexus.snapshot())
    assert.equal(state.runs.find((r) => r.id === broken.run).state, 'stopped')
    assert.equal(state.active ?? false, false)
  },
  crashed,
)
assertKept(open, dump(join(crashed, 'nexus.sqlite')))

await run(current, version, async (page) => {
  if (previousReport && previous === version) {
    // The same version continues its own list.
    await page.getByRole('button', { name: 'Beta-Test', exact: true }).click()
    const beta = page.getByRole('dialog')
    await beta.getByText('1 von 11 bewertet').waitFor()
    await beta.getByRole('button', { name: 'Beta-Test schließen' }).click()
  } else if (previousReport) {
    await page.getByRole('button', { name: 'Beta-Test', exact: true }).click()
    const beta = page.getByRole('dialog')
    await beta.getByText('0 von 11 bewertet').waitFor()
    await beta.getByRole('button', { name: 'Berichte vergleichen' }).click()
    const load = (side) =>
      beta.locator('input[aria-label="Datei ' + side + '"]').setInputFiles({
        name: 'Vorversion.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from(previousReport),
      })
    await load('B')
    await beta.getByText(/Unterschiedliche Versionen/).waitFor()
    await load('A')
    await beta.getByText(/Beide Berichte sind identisch/).waitFor()
    await beta.getByText('1 von 11 gemeinsam bestanden').waitFor()
    await beta.getByRole('button', { name: 'Zur Testliste' }).click()
    await beta.getByText('0 von 11 bewertet').waitFor()
    await beta.getByRole('button', { name: 'Beta-Test schließen' }).click()
  }
  await page.evaluate(async ({ id, version }) => {
    await window.nexus.editNote({
      type: 'save',
      base: { id, version },
      form: { title: 'Notiz', body: 'Umstieg abgeschlossen' },
    })
  }, baseline.latest)
})
await run(current, version, async (page) => {
  const after = await snapshot(page)
  assert.equal(after.latest.version, 3)
  assert.equal(after.latest.body, 'Umstieg abgeschlossen')
  assert.deepEqual(after.first, baseline.first)
  contains(after.team, filled.team)
  contains(after.tasks, filled.tasks)
  contains(after.rooms, filled.rooms)
})
rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
console.log(
  'Profilwechsel ' +
    previous +
    ' (Schema ' +
    from +
    ') → ' +
    version +
    ' (Schema ' +
    schema +
    ') · Inhalte, Sicherung, Wiederherstellung, Abbruch und erneuter Start OK · Altversion mit neuem Profil: ' +
    downgrade,
)
