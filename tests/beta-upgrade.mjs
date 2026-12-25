// Zwei bereits gebaute Programme, ein neuer lokaler Profilordner, kein Modellaufruf.
import { _electron } from 'playwright'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const [old, current] = process.argv.slice(2)
if (!old || !current) throw Error('Pfade zur alten und neuen Programmdatei angeben.')
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const profile = await mkdtemp(join(tmpdir(), 'nexus-upgrade-'))

async function run(path, expected, action) {
  const app = await _electron.launch({
    executablePath: resolve(path),
    args: [
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
  try {
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), expected)
    assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
    const page = await app.firstWindow()
    await page.getByText('Woran möchtest du arbeiten?').waitFor()
    return await action(page)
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
const baseline = await run(old, '0.8.2', async (page) => {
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
await run(current, version, async (page) => {
  assert.deepEqual(await snapshot(page), baseline)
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
  assert.deepEqual(after.team, baseline.team)
  assert.deepEqual(after.tasks, baseline.tasks)
  assert.deepEqual(after.rooms, baseline.rooms)
})
console.log('Profilwechsel 0.8.2 → ' + version + ' und erneuter Start OK')
