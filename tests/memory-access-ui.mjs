import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// L09 · Wissen und Zugriffsrechte in der Oberfläche.
// Zwei Rollen, zwei Wissensbereiche, künstliche Suchbegriffe, ein isoliertes
// Testprofil. Geprüft werden Auswahl, Entzug, offene Ansichten und Neustart.
const TERM_A = 'Zahnradquarz'
const TERM_B = 'Mondfalter'
const profile = await mkdtemp(join(tmpdir(), 'nexus-memory-access-'))
const launch = () =>
  _electron.launch({
    args: [
      'tests/board-host.cjs',
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })

let app = await launch()
try {
  let page = await app.firstWindow()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const form = page.locator('.library dialog')
  const books = (n) =>
    page.waitForFunction(
      (n) => document.querySelectorAll('.library .book').length === n,
      n,
    )

  // Zwei Rollen und zwei getrennte Bereiche im isolierten Profil anlegen.
  const ids = await page.evaluate(
    async ({ TERM_A, TERM_B }) => {
      const api = window.nexus
      const policy = { online: 'allow', review: 'allow', contact: 'allow', context: 'allow' }
      await api.saveTeam({ type: 'position', name: 'Planung', unit: null, policy })
      await api.saveTeam({ type: 'position', name: 'Architektur', unit: null, policy })
      const positions = (await api.snapshot()).team.positions
      const planung = positions.find((p) => p.name === 'Planung').id
      const architektur = positions.find((p) => p.name === 'Architektur').id
      await api.saveTeam({
        type: 'agent',
        position: planung,
        name: 'Alpha',
        provider: 'codex',
        instructions: '',
        model: '',
      })
      await api.saveTeam({
        type: 'agent',
        position: architektur,
        name: 'Beta',
        provider: 'claude',
        instructions: '',
        model: '',
      })
      const agents = (await api.snapshot()).team.agents
      const alpha = agents.find((a) => a.name === 'Alpha').id
      const beta = agents.find((a) => a.name === 'Beta').id
      const a = await api.editNote({
        type: 'save',
        form: {
          title: 'Prüfnotiz Alpha',
          body: 'Bereich Alpha ' + TERM_A,
          summary: 'Kurz Alpha',
          tags: ['Quarz'],
          scope: 'Position',
          owner: planung,
          grants: [alpha],
        },
      })
      const b = await api.editNote({
        type: 'save',
        form: {
          title: 'Prüfnotiz Beta',
          body: 'Bereich Beta ' + TERM_B,
          summary: 'Kurz Beta',
          tags: ['Falter'],
          scope: 'Position',
          owner: architektur,
          grants: [beta],
        },
      })
      return { alpha, beta, a: a.id, b: b.id }
    },
    { TERM_A, TERM_B },
  )

  // Snapshot neu laden, damit Rollen und Profile in der Oberfläche erscheinen.
  await page.reload()

  // Suche und Versionsansicht in der Wissensbibliothek.
  await click('Wissen')
  await page.getByLabel('Wissen suchen').fill(TERM_A)
  const cardA = page.locator('.book').filter({ hasText: 'Prüfnotiz Alpha' })
  await cardA.waitFor()
  await books(1)
  await page.getByLabel('Wissen suchen').fill(TERM_B)
  await page.locator('.book').filter({ hasText: 'Prüfnotiz Beta' }).waitFor()
  await books(1)
  await page.getByLabel('Wissen suchen').fill('')
  await books(2)
  const cards = await page.locator('.book strong').allTextContents()
  assert.deepEqual(cards.sort(), ['Prüfnotiz Alpha', 'Prüfnotiz Beta'])
  await page.getByLabel('Bereich filtern').selectOption('Position')
  await books(2)
  await page.getByLabel('Bereich filtern').selectOption('')
  await cardA.click()
  await form.getByLabel('Inhalt').fill('Zweite Fassung ' + TERM_A)
  await click('Eintrag speichern')
  await cardA.filter({ hasText: 'Version 2' }).waitFor()
  await cardA.click()
  await form.getByLabel('Version anzeigen').selectOption('1')
  await page.waitForFunction(
    (text) => document.querySelector('.library textarea')?.value === text,
    'Bereich Alpha ' + TERM_A,
  )
  await page.getByTitle('Eintrag schließen').click()

  // Auswahl für Alpha zeigt den freigegebenen Bereich, nicht den fremden.
  await click('Neuer Auftrag')
  await click('Direkt')
  await page.getByLabel('Profil für Codex').selectOption({ label: 'Alpha · Planung' })
  await click('Wissen wählen')
  await page.getByLabel(/Prüfnotiz Alpha/).waitFor()
  assert.equal(await page.getByLabel(/Prüfnotiz Beta/).count(), 0)

  // Offene Ansicht: die Freigabe wird entzogen, während die Auswahl offen ist.
  await page.evaluate(
    async ({ id, alpha }) => {
      const note = await window.nexus.readNote({ id })
      const { id: _id, version: _v, updated: _u, ...rest } = note
      await window.nexus.editNote({
        type: 'save',
        base: { id, version: note.version },
        form: { ...rest, grants: [] },
      })
      return alpha
    },
    { id: ids.a, alpha: ids.alpha },
  )
  // Die offene Auswahl zeigt den Titel weiter, bis sie neu geladen wird.
  assert.equal(await page.getByLabel(/Prüfnotiz Alpha/).count(), 1)
  await click('Kontext schließen')
  await click('Wissen wählen')
  const reopened = page.locator('.memoryPicker dialog')
  await reopened.waitFor()
  await page.waitForFunction(
    () => !Array.from(document.querySelectorAll('.memoryPicker label')).some((l) =>
      l.textContent?.includes('Prüfnotiz Alpha'),
    ),
  )
  assert.equal(await reopened.getByLabel(/Prüfnotiz Alpha|Prüfnotiz Beta/).count(), 0)
  await click('Kontext schließen')

  // Erneute Suche in der Bibliothek: Titel bleibt im eigenen Bestand sichtbar.
  await click('Wissen')
  // Nach dem Entzug führt der Eintrag Version 3 ohne Freigabe: „Privat“.
  await page.getByLabel('Wissen suchen').fill(TERM_A)
  await cardA.filter({ hasText: 'Privat' }).waitFor()
  await cardA.filter({ hasText: 'Version 3' }).waitFor()
  await books(1)
  await page.getByLabel('Wissen suchen').fill('')
  await books(2)

  // Neustart mit demselben Profil: Entzug bleibt, Auswahl bleibt gesperrt.
  await app.close()
  app = await launch()
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  await click('Wissen')
  await page.getByLabel('Wissen suchen').fill(TERM_A)
  await page.locator('.book').filter({ hasText: 'Prüfnotiz Alpha' }).waitFor()
  await page.getByLabel('Wissen suchen').fill('')
  await click('Neuer Auftrag')
  await click('Direkt')
  await page.getByLabel('Profil für Codex').selectOption({ label: 'Alpha · Planung' })
  await click('Wissen wählen')
  await page.locator('.memoryPicker dialog').waitFor()
  await page.waitForFunction(
    () => !Array.from(document.querySelectorAll('.memoryPicker label')).some((l) =>
      l.textContent?.includes('Prüfnotiz Alpha'),
    ),
  )
  assert.equal(await page.locator('.memoryPicker dialog').getByRole('checkbox').count(), 0)

  // Der fremde Bereich ist für Alpha auch nach dem Neustart nicht wählbar.
  assert.equal(await page.getByLabel(/Prüfnotiz Beta/).count(), 0)
  assert.deepEqual(errors, [])
  console.log('Memory access UI OK')
} finally {
  await app.close()
}
