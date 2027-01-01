import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
const profile = await mkdtemp(join(tmpdir(), 'nexus-board-'))
const db = new History(join(profile, 'nexus.sqlite'))
for (const [title, state, progress, priority] of [
  ['Schnittstellen prüfen', 'Geplant', 0, 'Hoch'],
  ['Testfälle entwerfen', 'In Bearbeitung', 45],
  ['Farbschema prüfen', 'Im Review', 85],
  ['Anforderungen klären', 'Abgeschlossen', 100],
]) {
  db.tasks.save({
    form: {
      title,
      state,
      progress,
      priority,
      criteria: 'Dokumentiert',
      result: 'Protokoll',
      accepted: true,
    },
  })
}
const sample = db.tasks.save({
  form: { title: 'Dokumentation abnehmen', criteria: 'Anleitung vorhanden' },
})
db.tasks.record(
  {
    ...sample,
    state: 'Wartet auf Benutzer',
    meter: { ms: 50, calls: 1 },
    readyForApproval: true,
    result: 'Anleitung erstellt',
  },
  'Prüfen',
)
const position = db.team.save({
  type: 'position',
  name: 'Planung',
  unit: null,
  policy: {
    online: 'allow',
    review: 'allow',
    contact: 'allow',
    context: 'allow',
    delegation: 'allow',
  },
})
const [owner, reviewer] = ['Atlas', 'Beta'].map((name) =>
  db.team.save({ type: 'agent', name, position, model: '', instructions: '', provider: 'codex' }),
)
db.tasks.save({
  form: {
    title: 'Testlauf prüfen',
    owner,
    reviewer,
    criteria: 'Zwei Beiträge',
    subtasks: 'Entwurf\nPrüfplan',
  },
})
const delta = db.team.save({
  type: 'agent',
  name: 'Delta',
  position,
  model: 'plus',
  instructions: '',
  provider: 'codex',
})
db.tasks.save({
  form: {
    title: 'Ausfallprobe',
    owner,
    criteria: 'Einmal prüfen',
    routing: {
      localOnly: false,
      fallback: delta,
      pool: [{ id: delta, tier: 'low', effort: false }],
    },
  },
})
db.close()
const app = await _electron.launch({
  args: [
    'tests/board-host.cjs',
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Aufgaben')
  await click('Neue Aufgabe')
  await page.getByLabel('Titel', { exact: true }).fill('Release planen')
  await click('Aufgabe speichern')
  const card = page.locator('.taskCard').filter({ hasText: 'Release planen' })
  await card.waitFor()
  await page.reload()
  await click('Aufgaben')
  await card.waitFor()
  if (process.env.NEXUS_BOARD_PREVIEW)
    await page.screenshot({ path: process.env.NEXUS_BOARD_PREVIEW })
  await click('Liste')
  await click('Kompakt')
  assert.equal(await page.locator('.taskList .compact').count(), 1)
  await click('Release planen')
  await page.getByTitle('Aufgabe schließen').click()
  await click('Board')
  await card.click()
  await page.locator('.taskDialog select').first().selectOption('Abgeschlossen')
  await click('Aufgabe speichern')
  await page.locator('.taskDialog [role=alert]').waitFor()
  await page.getByLabel('Akzeptanzkriterien').fill('Datum festgelegt')
  await page.getByLabel('Ergebnis', { exact: true }).fill('Montag')
  await page.getByLabel(/Alle Kriterien/).check()
  await click('Aufgabe speichern')
  await card.filter({ hasText: 'Abgeschlossen' }).waitFor()
  await page.getByLabel('Aufgaben suchen').fill('release')
  assert.equal(await page.locator('.taskCard').count(), 1)
  await page.getByLabel('Aufgaben suchen').fill('')
  const pending = page.locator('.taskCard').filter({ hasText: 'Dokumentation abnehmen' })
  await pending.click()
  await page.getByLabel('Entscheidungsgrund').fill('Schritte geprüft')
  assert.ok(await page.getByRole('button', { name: 'Freigeben', exact: true }).isDisabled())
  await page.getByLabel('Ergebnis und Kriterien geprüft').check()
  await click('Freigeben')
  await pending.filter({ hasText: 'Abgeschlossen' }).waitFor()
  const trial = page.locator('.taskCard').filter({ hasText: 'Testlauf prüfen' })
  await trial.click()
  await click('Plan starten')
  await page
    .getByText(/Aufruf 2 von 9/)
    .first()
    .waitFor()
  await click('Pausieren')
  await page.getByRole('button', { name: 'Fortsetzen', exact: true }).waitFor()
  await page.reload()
  await click('Aufgaben')
  await trial.click()
  // The interrupted online call may have used quota. Continuing asks first.
  await app.evaluate(({ dialog }) => {
    globalThis.asked = []
    dialog.showMessageBoxSync = (_win, options) => {
      globalThis.asked.push(options.detail)
      return 1
    }
  })
  await click('Fortsetzen')
  await page
    .locator('.execution > p')
    .filter({ hasText: 'Review über 2 Beiträge nach 4 Aufrufen' })
    .waitFor()
  const asked = await app.evaluate(() => globalThis.asked)
  assert.equal(asked.length, 1)
  assert.match(asked[0], /kann bereits Kontingent verbraucht haben/)
  await page.getByLabel('Entscheidungsgrund').fill('Ergänzen')
  await click('Überarbeiten')
  await trial.filter({ hasText: 'Geplant' }).waitFor()
  await click('Neue Aufgabe')
  await page.getByLabel('Titel', { exact: true }).fill('Kurztext')
  await page.getByLabel('Akzeptanzkriterien', { exact: true }).fill('Korrekt')
  await page.getByLabel('Prüfprofil', { exact: true }).selectOption(reviewer)
  await page.getByLabel('Automatische Modellwahl').check()
  await page.getByLabel('Nur lokal').uncheck()
  await page
    .getByRole('region', { name: 'Vorschau der Modellwahl' })
    .getByText(/noch kein Plan/)
    .waitFor()
  await page.getByLabel('Abstimmung vor Erhöhung').selectOption('switch')
  for (const name of ['Atlas', 'Delta']) {
    await page
      .locator('.routeOptions')
      .getByRole('checkbox', { name: new RegExp(name) })
      .check()
    await page.getByLabel('Leistung von ' + name).selectOption(name === 'Atlas' ? 'low' : 'high')
  }
  const preview = page.getByRole('region', { name: 'Vorschau der Modellwahl' })
  assert.match(await preview.innerText(), /2 reguläre Aufrufe · bis zu 2 zusätzliche/)
  assert.match(await preview.innerText(), /Kosten unbekannt/)
  assert.match(await preview.innerText(), /nach Zustimmung an Delta/)
  const fallback = page.getByLabel('Ausfallprofil', { exact: true })
  await fallback.selectOption({ index: 2 })
  assert.match(await preview.innerText(), /Bei Ausfall · Delta/)
  assert.doesNotMatch(await preview.innerText(), /nach Zustimmung an Delta/)
  await fallback.selectOption('')
  assert.match(await preview.innerText(), /nach Zustimmung an Delta/)
  await click('Aufgabe speichern')
  await page.locator('.taskCard').filter({ hasText: 'Kurztext' }).click()
  await page
    .getByText(/nach Zustimmung an Delta/)
    .first()
    .waitFor()
  await click('Plan starten')
  await page.locator('.execution > p').filter({ hasText: 'Wechsel geprüft' }).waitFor()
  const done = await page.evaluate(async () =>
    (await window.nexus.tasks()).find((t) => t.title === 'Kurztext'),
  )
  assert.equal(done.meter.calls, 4)
  assert.equal(done.outputs[0].name, 'Delta')
  await page.getByTitle('Aufgabe schließen').click()
  await page.locator('.taskCard').filter({ hasText: 'Ausfallprobe' }).click()
  await click('Plan starten')
  await page.getByRole('status').filter({ hasText: 'Kontingentgrenze' }).waitFor()
  const before = await page.evaluate(async () =>
    (await window.nexus.tasks()).find((t) => t.title === 'Ausfallprobe'),
  )
  assert.equal(before.meter.calls, 1)
  await click('Mit Ausfallprofil fortsetzen')
  await page.locator('.execution > p').filter({ hasText: 'Reserve bestätigt' }).waitFor()
  const after = await page.evaluate(async () =>
    (await window.nexus.tasks()).find((t) => t.title === 'Ausfallprobe'),
  )
  assert.equal(after.meter.calls, 2)
  assert.equal(after.outputs[0].name, 'Delta')
  assert.match(await app.evaluate(() => globalThis.asked.at(-1)), /Ersatz jetzt einsetzen: Delta/)
  console.log('Board UI OK')
} finally {
  await app.close()
}
