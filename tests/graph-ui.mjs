import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
const profile = await mkdtemp(join(tmpdir(), 'nexus-graph-'))
const db = new History(join(profile, 'nexus.sqlite'))
const members = []
for (const [unit, roles] of [
  ['Produkt', ['Design', 'Planung']],
  ['Technik', ['Backend', 'Qualität']],
]) {
  const u = db.team.save({ type: 'unit', name: unit, parent: null })
  for (const name of roles) {
    const position = db.team.save({
      type: 'position',
      name,
      unit: u,
      policy: { online: 'deny', context: 'deny', contact: 'deny', review: 'deny' },
    })
    for (const label of name === 'Backend'
      ? ['Atlas', 'Nova']
      : name === 'Design'
        ? ['Iris', 'Luna']
        : name === 'Planung'
          ? ['Orion']
          : ['Vega', 'Lyra']) {
      const id = db.team.save({
        type: 'agent',
        name: label,
        position,
        model: '',
        instructions: '',
        provider: 'codex',
      })
      members.push(db.team.list().agents.find((a) => a.id === id))
    }
  }
}
// Longer than the shortened text in the graph.
const long = 'Vorschlag 4 ' + 'mit langem Text '.repeat(40) + 'bis zum Ende'
const room = db.bus.create('Projektgruppe', members)
for (let i = 0; i < members.length; i++) {
  const a = members[i],
    b = members[(i + 2) % members.length],
    id = randomUUID()
  db.bus.post({
    id,
    room,
    targets: [a.id, b.id],
    body: i === 3 ? long : 'Vorschlag ' + (i + 1),
    priority: 'normal',
    chain: { maxCalls: 2, seconds: 90 },
  })
  db.bus.complete(db.bus.claim(id), a, 'Entwurf ' + (i + 1), [b.id])
  db.bus.complete(db.bus.claim(id), b, 'Antwort ' + (i + 1))
}
let depends = []
for (const [i, title] of ['Anforderungen', 'Prototyp', 'Datenmodell', 'Abnahmetest'].entries()) {
  const t = db.tasks.save({
    form: {
      title,
      depends,
      owner: members[i + 1].id,
      artifacts: 'Konzept.md #planung\n' + title + '.md #projekt',
      description: 'Projekt #planung',
    },
  })
  depends = [t.id]
}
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
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  page.setDefaultTimeout(7500)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Graph')
  await page
    .locator('.counts')
    .filter({ hasText: /[1-9]\d* Verbindungen/ })
    .waitFor()
  if (process.env.NEXUS_GRAPH_PREVIEW)
    await page.screenshot({ path: process.env.NEXUS_GRAPH_PREVIEW, scale: 'css' })
  assert.equal(
    await page.locator('.network .hint').count(),
    0,
    await page.locator('.network').innerText(),
  )
  await page.locator('.mapHost canvas.sigma-nodes').waitFor()
  const before = await page.evaluate(() => window.nexus.graph())
  await click('Zeitleiste')
  const history = page.locator('.chronicle')
  await history.getByText('Vorschlag 1', { exact: true }).waitFor()
  assert.equal(await history.locator('.fact').count(), 1)
  await click('Chatverlauf')
  await page.getByTitle('Nächstes Ereignis').click()
  await history.getByText('Entwurf 1', { exact: true }).waitFor()
  await page.getByTitle('Vorheriges Ereignis').click()
  assert.equal(await history.locator('.fact').count(), 1)
  await page.getByTitle('Replay starten').click()
  await history.getByText('Entwurf 1', { exact: true }).waitFor()
  await page.getByTitle('Replay pausieren').click()
  await page.getByLabel('Zeitposition').press('End')
  await history.getByText('Antwort 7', { exact: true }).waitFor()
  await history.getByText(long, { exact: true }).first().waitFor()
  await page.evaluate(() => {
    const original = URL.createObjectURL
    URL.createObjectURL = (blob) => {
      window.exported = blob.text()
      URL.createObjectURL = original
      return original(blob)
    }
  })
  await click('Exportieren')
  await page.waitForFunction(() => !!window.exported)
  const saved = JSON.parse(await page.evaluate(() => window.exported))
  assert.deepEqual(
    saved.filter((f) => f.text.startsWith('Vorschlag 4')).map((f) => f.text),
    [long],
  )
  assert.ok(saved.every((f) => !('cut' in f)))
  await click('Replay beenden')
  assert.deepEqual(await page.evaluate(() => window.nexus.graph()), before)
  const mode = page.getByLabel('Graphansicht')
  await mode.selectOption('Organisation')
  await page.locator('.counts').filter({ hasText: '13 Knoten' }).waitFor()
  await mode.selectOption('Wissen')
  await click('Filter')
  await page.getByLabel('Tagfilter').selectOption({ label: '#planung' })
  await page.locator('.counts').filter({ hasText: '6 Knoten' }).waitFor()
  await click('Zurücksetzen')
  await click('Filter')
  await mode.selectOption('Lokal')
  await page.getByLabel('Knoten suchen').fill('Atlas')
  await page.locator('.lookup button').first().click()
  await page.locator('.inspector').getByText('Fokus').waitFor()
  await mode.selectOption('Global')
  await page.getByLabel('Knoten suchen').fill('Atlas')
  await page.locator('.lookup button').first().click()
  await page.locator('.inspector').getByText('Atlas', { exact: true }).first().waitFor()
  await page.locator('.inspector').getByText(long, { exact: true }).first().waitFor()
  await click('Fixieren')
  await click('Lösen')
  await page.getByTitle('Animation pausieren').click()
  await page.getByTitle('Animation starten').click()
  await page.getByTitle('Vollbild').click()
  await page.getByTitle('Vollbild').click()
  const box = await page.locator('.mapHost').boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.waitForTimeout(500)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 60, y + 30, { steps: 5 })
  await page.mouse.up()
  await page.locator('.inspector').getByText('Lösen', { exact: true }).waitFor()
  const png = page.evaluate(
    () =>
      new Promise((resolve) =>
        document.addEventListener(
          'click',
          function capture(e) {
            if (e.target instanceof HTMLAnchorElement) {
              e.preventDefault()
              document.removeEventListener('click', capture, true)
              resolve([
                e.target.download,
                e.target.href.startsWith('data:image/png'),
                e.target.href.length,
              ])
            }
          },
          true,
        ),
      ),
  )
  await page.evaluate(() => {
    const original = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      document.body.append(this)
      original.call(this)
      this.remove()
      HTMLAnchorElement.prototype.click = original
    }
  })
  await page.getByTitle('Bild speichern').click()
  const [file, format, size] = await png
  assert.ok(file === 'NEXUS-Graph.png' && format && size > 30000)
  await page.mouse.dblclick(x - 60, y + 30)
  await page.locator('.roomTitle h3').filter({ hasText: 'Atlas' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Graph UI OK')
} finally {
  await app.close()
}
