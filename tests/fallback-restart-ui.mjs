// Kein Modellaufruf. Unterbricht den Ersatzlauf am laufenden Programm auf vier Arten und startet neu.
import { _electron } from 'playwright'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
import { truly } from './truly.mjs'

const folder = mkdtempSync(join(tmpdir(), 'nexus-fallback-ui-'))
const until = async (check, text) => {
  for (let i = 0; i < 150; i++) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 100))
  }
  assert.fail(text)
}
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
let current
const ends = {
  Absturz: async (app) => {
    // app.process() can be a shell around Electron.
    const pid = await app.evaluate(() => process.pid)
    process.kill(pid, 'SIGKILL')
    await until(() => !alive(pid), 'NEXUS läuft noch')
  },
  Beenden: async (app) => {
    const closed = app.waitForEvent('close')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    await closed
  },
  Pause: async (app, page) => {
    await page.getByRole('button', { name: /^Pausieren/ }).click()
    await page.getByRole('button', { name: 'Mit Ausfallprofil fortsetzen' }).waitFor()
    await app.close()
  },
  Notstopp: async (app, page) => {
    await page.evaluate(() => window.nexus.halt())
    await page.getByRole('button', { name: 'Mit Ausfallprofil fortsetzen' }).waitFor()
    await app.close()
  },
}
/** `offline` is the state of the working profile before the first run and after the restart. */
async function check(name, end, { before = false, after = false } = {}) {
  const profile = mkdtempSync(join(folder, 'p-'))
  const offline = join(profile, 'offline')
  const log = join(profile, 'calls.txt')
  writeFileSync(log, '')
  const calls = () => readFileSync(log, 'utf8').split('\n').filter(Boolean)
  const reach = (off) => (off ? writeFileSync(offline, '') : rmSync(offline, { force: true }))
  const db = new History(join(profile, 'nexus.sqlite'))
  const allow = 'allow'
  const position = db.team.save({
    type: 'position',
    name: 'Team',
    unit: null,
    policy: { online: allow, delegation: allow, review: allow, contact: allow, context: allow },
  })
  const [owner, backup] = [
    ['ollama', 'Alpha'],
    ['codex', 'Delta'],
  ].map(([provider, name]) =>
    db.team.save({ type: 'agent', provider, name, position, model: 'mini', instructions: '' }),
  )
  const { id } = db.tasks.save({
    form: {
      title: 'Ausfallprobe',
      owner,
      criteria: 'Einmal prüfen',
      routing: {
        localOnly: false,
        fallback: backup,
        pool: [owner, backup].map((x) => ({ id: x, tier: 'low', effort: false })),
      },
    },
  })
  db.close()
  const open = async () => {
    const app = await _electron.launch({
      args: ['tests/fallback-host.cjs', '--smoke', '--user-data-dir=' + profile],
      env: { ...process.env, NEXUS_TEST_OFFLINE: offline, NEXUS_TEST_CALLS: log },
    })
    current = { app }
    const page = await app.firstWindow()
    page.setDefaultTimeout(15000)
    // The lock of an emergency stop outlives the restart.
    if (await page.evaluate(async () => (await window.nexus.snapshot()).emergency.since))
      await page.getByRole('button', { name: 'Notstopp aufheben' }).click()
    await truly(page, async () => (await window.nexus.snapshot()).providers.codex.ready)
    await page.getByRole('button', { name: 'Aufgaben', exact: true }).click()
    await page.locator('.taskCard').filter({ hasText: 'Ausfallprobe' }).click()
    return { app, page }
  }
  const resume = (page) => page.getByRole('button', { name: 'Mit Ausfallprofil fortsetzen' })
  const answer = (app, text) => app.evaluate((_e, t) => globalThis.calls.at(-1).resolve(t), text)
  const asked = (app) => app.evaluate(() => globalThis.asked.at(-1))

  reach(before)
  current = await open()
  let { app, page } = current
  await page.getByRole('button', { name: 'Plan starten', exact: true }).click()
  await until(() => calls().length === 1, 'Kein erster Aufruf')
  const expected = before ? ['codex'] : ['ollama', 'codex']
  if (!before) {
    await app.evaluate(() => globalThis.calls.at(-1).fail('Verbindung getrennt'))
    await resume(page).click()
    await until(() => calls().length === 2, 'Kein Ersatzaufruf')
  }
  assert.deepEqual(calls(), expected)
  await end(app, page)
  current = undefined

  reach(after)
  current = await open()
  ;({ app, page } = current)
  await resume(page).waitFor()
  // Opening alone asks nobody.
  assert.deepEqual(calls(), expected)
  await resume(page).click()
  await until(() => calls().length === expected.length + 1, 'Kein Aufruf nach dem Fortsetzen')
  assert.match(await asked(app), /Ersatz jetzt einsetzen: Delta/)
  await answer(app, 'Ersatz hat geantwortet')
  await page.locator('.execution > p').filter({ hasText: 'Ersatz hat geantwortet' }).waitFor()
  assert.deepEqual(calls(), [...expected, 'codex'])
  const task = await page.evaluate((x) => window.nexus.readTask(x), id)
  assert.equal(task.outputs[0].name, 'Delta')
  assert.equal(task.meter.calls, calls().length)
  await app.close()
  current = undefined
  console.log('OK · ' + name)
}
try {
  for (const [name, end] of Object.entries(ends)) await check(name + ' im Ersatzlauf', end)
  await check('Absturz, Arbeitsprofil danach nicht erreichbar', ends.Absturz, { after: true })
  await check('Absturz, Arbeitsprofil war nur vorher nicht erreichbar', ends.Absturz, {
    before: true,
  })
  console.log('K09c UI OK')
} finally {
  await current?.app.close().catch(() => {})
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  } catch {
    console.warn('Testprofil noch in Benutzung: ' + folder)
  }
}
