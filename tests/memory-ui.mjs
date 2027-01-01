import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-memory-'))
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
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const form = page.locator('.library dialog')
  await click('Wissen')
  await click('Neuer Eintrag')
  await form.getByLabel('Titel', { exact: true }).fill('Dokumentation')
  await form.getByLabel('Inhalt').fill('Einführung')
  await form.getByLabel('Quelle').fill('Konzept')
  await click('Eintrag speichern')
  const card = page.locator('.book').filter({ hasText: 'Dokumentation' })
  await card.click()
  await form.getByLabel('Inhalt').fill('Handbuch')
  await click('Eintrag speichern')
  await card.filter({ hasText: 'Version 2' }).waitFor()
  await page.reload()
  await click('Wissen')
  await page.getByLabel('Wissen suchen').fill('Handb')
  await card.click()
  await form.getByLabel('Version anzeigen').selectOption('1')
  await page.waitForFunction(
    () => document.querySelector('.library textarea')?.value === 'Einführung',
  )
  await page.getByTitle('Eintrag schließen').click()
  await card.click()
  await click('Archivieren')
  await card.waitFor({ state: 'hidden' })
  await click('Archiv')
  await card.click()
  await click('Zurückholen')
  await click('Zur Bibliothek')
  await card.waitFor()
  await page.evaluate(async () => {
    const api = window.nexus
    await api.saveTeam({
      type: 'position',
      name: 'Test',
      unit: null,
      policy: { online: 'allow', review: 'allow', contact: 'allow', context: 'allow' },
    })
    const position = (await api.snapshot()).team.positions[0].id
    await api.saveTeam({
      type: 'agent',
      position,
      name: 'Atlas',
      provider: 'codex',
      instructions: '',
      model: '',
    })
    const id = (await api.snapshot()).team.agents[0].id
    await api.editNote({
      type: 'save',
      form: { title: 'Handreichung', body: 'Langtext', summary: 'Kurztest', grants: [id] },
    })
  })
  await click('Neuer Auftrag')
  await click('Direkt')
  await page.getByLabel('Profil für Codex').selectOption({ label: 'Atlas · Test' })
  await click('Wissen wählen')
  await page.getByLabel(/Handreichung/).check()
  await page.getByLabel('Nur Kurzfassung').check()
  await click('Fertig')
  await page.locator('.composer textarea').fill('Wissensprobe')
  // Knowledge for an online provider needs a confirmation every time. The first one is declined.
  await app.evaluate(({ dialog }) => {
    globalThis.asked = []
    dialog.showMessageBoxSync = (_win, options) =>
      globalThis.asked.push([options.message, options.detail].join(' ')) > 1 ? 1 : 0
  })
  await click('Senden')
  await page.getByText('Auftrag nicht freigegeben').first().waitFor()
  assert.equal((await page.evaluate(() => window.nexus.snapshot())).runs.length, 0)
  await click('Senden')
  await page.getByText('Kurzfassung erfolgreich', { exact: true }).waitFor()
  const asked = await app.evaluate(() => globalThis.asked)
  assert.equal(asked.length, 2)
  for (const text of asked) {
    assert.match(text, /Ausgewähltes Wissen → codex · Atlas/)
    assert.match(text, /Aktuelles Konto prüfen/)
    assert.doesNotMatch(text, /Langtext|Kurztest/)
  }
  // Large libraries are drawn in steps. Count and search still cover every entry.
  await page.evaluate(async () => {
    for (let i = 0; i < 230; i++)
      await window.nexus.editNote({ type: 'save', form: { title: 'Menge ' + i, body: 'Text' } })
  })
  await click('Wissen')
  const search = page.getByLabel('Wissen suchen')
  await search.fill('Menge')
  await page.getByText('230 Einträge · Lokal gespeichert').waitFor()
  assert.equal(await page.locator('.book').count(), 200)
  await click('Weitere Einträge')
  assert.equal(await page.locator('.book').count(), 230)
  assert.equal(await page.getByRole('button', { name: 'Weitere Einträge' }).count(), 0)
  await search.fill('Menge 0')
  await page.locator('.book').filter({ hasText: 'Menge 0' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Memory UI OK')
} finally {
  await app.close()
}
