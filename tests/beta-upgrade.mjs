import { enterComposer } from './enter-composer.mjs'
// Zwei bereits gebaute Programme, ein neuer lokaler Profilordner, kein Modellaufruf.
import { _electron } from 'playwright'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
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
  ].includes(previous)
)
  throw Error('Ausgangsversion nicht unterstützt.')
let previousReport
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
    await enterComposer(page)
    await page.locator('.composer textarea').waitFor()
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
await run(current, version, async (page) => {
  assert.deepEqual(await snapshot(page), baseline)
  await page.getByRole('button', { name: 'Leitstand', exact: true }).click()
  await page.getByRole('region', { name: 'Leitstand' }).getByText('Testkarte').waitFor()
  const summary = await page.evaluate(() => window.nexus.dashboard())
  assert.equal(summary.cards.length, 1)
  assert.equal(summary.cards[0].id, baseline.tasks[0].id)
  assert.equal(summary.usage.plans, 0)
  assert.equal(summary.activity.messages, 0)
  if (previousReport) {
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
  assert.deepEqual(after.team, baseline.team)
  assert.deepEqual(after.tasks, baseline.tasks)
  assert.deepEqual(after.rooms, baseline.rooms)
})
console.log('Profilwechsel ' + previous + ' → ' + version + ' und erneuter Start OK')
