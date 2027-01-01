import { enterComposer } from './enter-composer.mjs'
import { _electron } from 'playwright'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'

const base = await realpath(await mkdtemp(join(tmpdir(), 'nexus-onboarding-ui-')))
const shots = process.env.NEXUS_SHOTS
const titles = [
  'Willkommen bei NEXUS',
  'Vorlage',
  'Arbeitsbereich',
  'Projektordner',
  'KI-Anbieter',
  'Mitarbeiter und Rollen',
  'Rechte und Sicherheit',
  'Zusammenfassung',
]
async function withApp(id, action, ready = false) {
  const app = await _electron.launch({
    args: ['tests/onboarding-host.cjs', '--smoke', '--user-data-dir=' + join(base, id)],
    env: { ...process.env, NEXUS_READY: ready ? '1' : '' },
  })
  try {
    const page = await app.firstWindow()
    await enterComposer(page)
    page.setDefaultTimeout(10000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.locator('.composer textarea').waitFor()
    const button = (name) => page.getByRole('button', { name, exact: true })
    const click = (name) => button(name).click()
    const at = async (n) => {
      await page.locator('.setup h1').filter({ hasText: titles[n] }).waitFor()
      await page.getByText('Schritt ' + (n + 1) + ' von 8', { exact: true }).waitFor()
    }
    const jump = async (n) => {
      await page.locator('.setupSteps button').nth(n).click()
      await at(n)
    }
    const snapshot = () => page.evaluate(() => window.nexus.snapshot())
    const state = () => page.evaluate(() => window.nexus.onboarding({ type: 'read' }))
    const shot = async (name) => shots && page.screenshot({ path: join(shots, name + '.png') })
    await action({ app, page, button, click, at, jump, snapshot, state, shot })
    assert.equal(await app.evaluate(() => global.modelCalls), 0)
    assert.deepEqual(errors, [])
  } finally {
    await app.close()
  }
}
const nothing = async (snapshot) => {
  const { team, runs } = await snapshot()
  assert.deepEqual([team, runs], [{ units: [], positions: [], agents: [] }, []])
}

await withApp('empty', async ({ page, click, at, jump, snapshot, state, shot }) => {
  // The offer blocks nothing. The usual start page works beside it.
  await page.getByRole('region', { name: 'Einrichtung' }).waitFor()
  await page.locator('.composer textarea').fill('Entwurf neben der Einrichtung')
  await shot('banner')
  await click('Einrichtung starten')
  await at(0)
  await shot('willkommen')
  // Every step can be passed without any input.
  await click('Los geht’s')
  await at(1)
  await click('Ohne Vorlage weiter')
  for (let n = 2; n < 7; n++) {
    await at(n)
    await click('Schritt überspringen')
  }
  await at(7)
  assert.equal(await page.getByText(/^Übersprungen\. Es/).count(), 5)
  await nothing(snapshot)
  // Leaving in every step keeps the place.
  for (let n = 0; n < 8; n++) {
    await jump(n)
    await click('Später fortsetzen')
    await page
      .locator('.setupBanner')
      .getByText('Schritt ' + (n + 1) + ' von 8')
      .waitFor()
    assert.equal(
      (await state()).step,
      ['welcome', 'template', 'organization', 'projects', 'providers', 'team', 'rights', 'summary'][
        n
      ],
    )
    await click('Einrichtung fortsetzen')
    await at(n)
  }
  assert.equal((await state()).draft.skipped.length, 5)
  await jump(0)
  await click('Einrichtung überspringen')
  await page.locator('.composer textarea').waitFor()
  assert.equal(
    await page.locator('.composer textarea').inputValue(),
    'Entwurf neben der Einrichtung',
  )
  assert.equal(await page.locator('.setupBanner').count(), 0)
})
await withApp('empty', async ({ page, app, click, at, snapshot, state, jump, shot }) => {
  // Skipped before, so it stays quiet after a restart but remains available.
  await page.locator('aside').getByText('Einrichtung', { exact: true }).waitFor()
  assert.equal(await page.locator('.setupBanner').count(), 0)
  await click('Einrichtung')
  await at(0)
  await click('Los geht’s')
  await page.getByLabel('Softwareunternehmen').check()
  await shot('vorlage')
  await click('Weiter')
  await at(2)
  await page.getByLabel('Name des Arbeitsbereichs').fill('Werkbank')
  await page.getByLabel('Name der Organisation').fill('Muster GmbH')
  await click('Abteilung hinzufügen')
  await click('Weiter')
  // The missing name is explained at the field, which gets the focus.
  await page.getByText('Gib der Abteilung einen Namen.').waitFor()
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-invalid') === 'true')
  await page.keyboard.type('Betrieb')
  await page.getByLabel('Gehört zu').last().selectOption({ label: 'Entwicklung' })
  await shot('arbeitsbereich')
  await click('Weiter')
  await at(3)
  await click('Ordner auswählen')
  await page.getByText('Noch kein Ordner gewählt.').waitFor()
  await app.evaluate((_, path) => (global.folder = path), join(base, 'fehlt'))
  await click('Ordner auswählen')
  await page.locator('.setupFoot [role=alert]').waitFor()
  const folder = join(base, 'projekt')
  await mkdir(folder)
  await app.evaluate((_, path) => (global.folder = path), folder)
  await click('Ordner auswählen')
  await page.getByText(folder, { exact: true }).waitFor()
  assert.equal(await page.locator('.setupFoot [role=alert]').count(), 0)
  assert.deepEqual(await page.evaluate(() => window.nexus.projects()), [])
  await shot('projekte')
  await click('Weiter')
  await at(4)
  // No provider is installed and the setup still goes on.
  assert.equal(
    await page.locator('.setupBody').getByText('Nicht gefunden', { exact: true }).count(),
    4,
  )
  await page.getByLabel('Codex').check()
  await page.getByLabel('Ollama').check()
  await shot('anbieter-fehlen')
  await click('Erneut prüfen')
  await click('Weiter')
  await at(5)
  await page.getByLabel('Alle offenen Rollen besetzen mit').selectOption('codex')
  await click('Besetzen')
  const role = page.locator('.setupRole')
  await role.filter({ hasText: 'Produktleitung' }).getByText('Atlas · Codex').waitFor()
  await role.nth(1).locator('summary').click()
  await role.nth(1).getByLabel('KI-Anbieter').selectOption('ollama')
  await click('Weiter')
  await role
    .nth(1)
    .getByText(/Wähle ein Modell/)
    .waitFor()
  await shot('team-fehler')
  await role.nth(1).getByLabel('Modell', { exact: true }).fill('mini:1b')
  await nothing(snapshot)
  assert.equal((await state()).step, 'team')
})
await withApp(
  'empty',
  async ({ page, app, click, at, jump, snapshot, state, shot, button }) => {
    // Closed right after typing. The last entry is there again.
    await page.locator('.setupBanner').getByText('Schritt 6 von 8').waitFor()
    await click('Einrichtung fortsetzen')
    await at(5)
    const role = page.locator('.setupRole')
    await role.nth(1).getByText('Nova · Ollama').waitFor()
    await role.nth(1).locator('summary').click()
    assert.equal(await role.nth(1).getByLabel('Modell', { exact: true }).inputValue(), 'mini:1b')
    await shot('team')
    // Another template replaces own entries only after a question.
    await jump(1)
    await page.getByLabel('Startup').click()
    await click('Meine Eingaben behalten')
    assert.ok(await page.getByLabel('Softwareunternehmen').isChecked())
    await jump(6)
    await role.first().locator('summary').click()
    await role.first().getByLabel('Am Review teilnehmen').selectOption('allow')
    await role.first().getByText('1 Recht ohne Rückfrage').waitFor()
    await shot('rechte')
    await click('Weiter')
    await at(7)
    await page.getByText('Produktleitung darf ohne Rückfrage: Am Review teilnehmen').waitFor()
    await page.getByLabel(/Als eigene Vorlage/).fill('Mein Team')
    await shot('zusammenfassung')
    // Narrow window, light colours and no overflow.
    await page.setViewportSize({ width: 930, height: 660 })
    await page.getByTitle('Darstellung wechseln').click()
    for (let n = 0; n < 8; n++) {
      await jump(n)
      assert.ok(
        await page.locator('.setupBody').evaluate((e) => e.scrollWidth <= e.clientWidth),
        'Schritt ' + (n + 1) + ' läuft über',
      )
      await shot('klein-hell-' + (n + 1))
    }
    // A folder that disappeared stops everything, with a clear reason.
    const folder = join(base, 'projekt')
    await rm(folder, { recursive: true })
    await click('Einrichtung übernehmen')
    await page
      .locator('.setupFoot [role=alert]')
      .getByText(/nicht erreichbar/)
      .waitFor()
    await nothing(snapshot)
    await jump(3)
    await page.getByLabel(/^Projektordner .* entfernen$/).click()
    await mkdir(folder)
    await app.evaluate((_, path) => (global.folder = path), folder)
    await click('Ordner auswählen')
    await page.getByText(folder, { exact: true }).waitFor()
    await jump(7)
    await button('Einrichtung übernehmen').click()
    await page.getByText('Einrichtung abgeschlossen').waitFor()
    await page
      .getByText(/5 Abteilungen, 5 Rollen, 5 Mitarbeiter, 1 Projekt, Vorlage „Mein Team“/)
      .waitFor()
    await shot('fertig')
    const { team, runs } = await snapshot()
    assert.deepEqual(runs, [])
    assert.deepEqual(
      team.positions.filter((p) => Object.values(p.policy).includes('allow')).map((p) => p.name),
      ['Produktleitung'],
    )
    assert.equal(team.agents.find((a) => a.name === 'Nova').model, 'mini:1b')
    assert.deepEqual(
      (await page.evaluate(() => window.nexus.projects())).map((p) => [p.root, p.writable]),
      [[folder, false]],
    )
    assert.equal((await state()).status, 'done')
    await click('Ersten Auftrag schreiben')
    await page.locator('.composer textarea').waitFor()
    await page.locator('header').getByText('Werkbank').waitFor()
    assert.equal(await page.locator('.setupBanner').count(), 0)
  },
  true,
)

await withApp('empty', async ({ page, button, click, at, jump, state, snapshot }) => {
  // A second round starts clean, knows the own template and can be discarded.
  const { team } = await snapshot()
  assert.equal(await page.locator('.setupBanner').count(), 0)
  await click('Einrichtung')
  await at(0)
  await click('Los geht’s')
  await page.getByLabel(/^Mein Team/).check()
  await click('Weiter')
  await at(2)
  assert.equal(await page.getByLabel('Name des Arbeitsbereichs').inputValue(), 'Werkbank')
  assert.equal(await page.getByLabel('Name der Abteilung').count(), 4)
  await jump(1)
  await click('Vorlage „Mein Team“ löschen')
  await click('Abbrechen')
  await click('Vorlage „Mein Team“ löschen')
  await click('Löschen')
  await button('Vorlage „Mein Team“ löschen').waitFor({ state: 'detached' })
  await jump(0)
  await click('Eingaben verwerfen und neu beginnen')
  await click('Verwerfen')
  await button('Verwerfen').waitFor({ state: 'detached' })
  const { draft, templates } = await state()
  assert.deepEqual(
    [draft.template, draft.units, draft.workspace, templates],
    ['', [], 'Werkbank', []],
  )
  assert.deepEqual((await snapshot()).team, team)
})

// An existing profile is never asked and never changed without a confirmed summary.
await mkdir(join(base, 'existing'))
const db = new History(join(base, 'existing', 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Recherche',
  unit: null,
  brief: 'Bestand',
  policy: { online: 'deny', review: 'deny', context: 'deny' },
})
db.team.save({
  type: 'agent',
  name: 'Atlas',
  provider: 'codex',
  position,
  model: '',
  instructions: 'Bestand',
})
const before = structuredClone(db.team.list())
db.close()
await withApp(
  'existing',
  async ({ page, click, at, jump, snapshot, shot }) => {
    assert.equal(await page.locator('.setupBanner').count(), 0)
    // Without a mouse from the entry on the left to the end.
    const press = async (...keys) => {
      for (const key of keys) await page.keyboard.press(key)
    }
    const reach = async (name) => {
      for (let i = 0; i < 90; i++) {
        await press('Tab')
        const now = await page.evaluate(() => {
          const e = document.activeElement
          return e?.getAttribute('aria-label') ?? (e?.labels?.[0] ?? e)?.textContent ?? ''
        })
        if (now.trim().startsWith(name)) return
      }
      assert.fail('Mit der Tastatur nicht erreichbar: ' + name)
    }
    await reach('Einrichtung')
    await press('Enter')
    await at(0)
    await reach('Los geht')
    await press('Enter')
    await at(1)
    // The heading has the focus, so the next stop is inside the page.
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'H1')
    await reach('Leerer Arbeitsbereich')
    await press('Space', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown')
    assert.ok(await page.getByLabel('Persönliche Assistenz').isChecked())
    await reach('Weiter')
    await press('Enter')
    await at(2)
    await reach('Schritt überspringen')
    await press('Enter')
    await at(3)
    await reach('Schritt überspringen')
    await press('Enter')
    await at(4)
    await reach('Codex')
    await press('Space')
    await reach('Weiter')
    await press('Enter')
    await at(5)
    await reach('Besetzen')
    await press('Enter')
    await page.getByText('Nova · Codex').waitFor()
    await reach('Weiter')
    await press('Enter')
    await at(6)
    await page.getByText('Vorhanden, Rechte bleiben unverändert').waitFor()
    await jump(7)
    await page.getByText(/Rolle bereits vorhanden, bleibt unverändert/).waitFor()
    await shot('bestand')
    assert.deepEqual((await snapshot()).team, before)
    await click('Einrichtung übernehmen')
    await page.getByText('Einrichtung abgeschlossen').waitFor()
    const { team } = await snapshot()
    assert.deepEqual(
      team.positions.find((p) => p.id === position),
      before.positions[0],
    )
    assert.deepEqual(
      team.agents.find((a) => a.name === 'Atlas'),
      before.agents[0],
    )
    assert.equal(team.positions.length, 3)
    assert.equal(team.agents.length, 4)
  },
  true,
)
console.log('Einrichtung OK')
