import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'

const profile = await mkdtemp(join(tmpdir(), 'nexus-usage-'))
const root = await mkdtemp(join(tmpdir(), 'nexus-project-'))
const file = join(profile, 'nexus.sqlite')
const db = new History(file)
const [{ id }] = db.projects.add(root)
const context = { source: 'Dateivorschlag', item: 'x', project: id }
await db.usage.track(context, async (_p, _q, _s, _f, _m, report) => {
  report({ tokens: 120, usd: 0.03 })
  return 'secret'
})('claude', 'secret', new AbortController().signal, () => {}, 'test-model')
await db.usage.track({ item: 'y', source: 'Chat' }, async () => 'secret')(
  'codex',
  'secret',
  new AbortController().signal,
  () => {},
)
db.close()
const app = await _electron.launch({
  args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  await page.setViewportSize({ width: 930, height: 660 })
  await page.getByRole('button', { name: 'Leitstand', exact: true }).click()
  const panel = page.locator('.usagePanel')
  await panel.locator('summary').first().click()
  const label = (name) =>
    panel.getByRole(
      ['Bereich', 'Anzeigezeitraum', 'Limitzeitraum'].includes(name) ? 'combobox' : 'spinbutton',
      { name, exact: true },
    )
  await panel.getByText('0,03 · 1 unbekannt', { exact: true }).waitFor()
  await panel.getByText(/^Letzte Aufrufe ·/).click()
  assert.equal(await panel.locator('tbody tr:visible').count(), 2)
  assert.ok(!(await panel.innerText()).includes('secret'))
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await panel.getByText('Bewerten', { exact: true }).first().click()
  await panel.getByRole('combobox', { name: 'Urteil' }).first().selectOption('1')
  await panel.getByRole('button', { name: 'Bewertung speichern' }).first().click()
  await panel.getByText('Bewertung gespeichert').waitFor()
  await panel.getByText(/Modellbewertung/).click()
  await panel.getByText('1 / 0', { exact: true }).first().waitFor()
  const save = async () => {
    await panel.getByRole('button', { name: 'Grenzen speichern' }).click()
    await panel.getByRole('status').waitFor()
  }
  await label('USD-Limit').fill('1')
  await save()
  await panel.getByRole('alert').filter({ hasText: 'Kosten unbekannt' }).waitFor()
  await label('Bereich').selectOption(id)
  await panel.getByText('120', { exact: true }).first().waitFor()
  await label('Anzeigezeitraum').selectOption('24')
  await label('Limitzeitraum').selectOption('168')
  await label('Aufruflimit').fill('1')
  await save()
  await panel.getByRole('alert').filter({ hasText: 'Aufruflimit erreicht' }).waitFor()
  await label('Bereich').selectOption('each')
  await label('Tokenlimit').fill('500')
  await save()
  await page.reload()
  await page.getByRole('button', { name: 'Leitstand', exact: true }).click()
  await panel.locator('summary').first().click()
  await label('Bereich').selectOption(id)
  await panel.getByRole('alert').filter({ hasText: 'Aufruflimit erreicht' }).waitFor()
  assert.equal(await label('Limitzeitraum').inputValue(), '168')
  assert.equal(await label('Aufruflimit').inputValue(), '1')
  const invalid = await page.evaluate(async () => {
    try {
      await window.nexus.saveUsageRule({ scope: 'all', calls: -1, tokens: 0, hours: 0, usd: 0 })
      return false
    } catch {
      return true
    }
  })
  assert.equal(invalid, true)
  console.log('K02 Leitstand OK')
} finally {
  await app.close()
}
const reopened = new History(file)
assert.equal(reopened.usage.totals().calls, 2)
assert.equal(reopened.usage.recent()[0].verdict, 1)
assert.equal(reopened.usage.overview({ scope: 'each', hours: 0 }).rule.tokens, 500)
reopened.close()
