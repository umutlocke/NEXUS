import { _electron } from 'playwright'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'

// Artificial scenario for L08: several agents, two projects and same-named nodes.
const profile = await mkdtemp(join(tmpdir(), 'nexus-graph-l08-'))
const db = new History(join(profile, 'nexus.sqlite'))
const members = []
const allow = { online: 'deny', context: 'deny', contact: 'deny', review: 'deny' }
for (const [unit, names] of [
  ['Atlas', ['Atlas', 'Iris']],
  ['Technik', ['Nova', 'Vega']],
]) {
  const u = db.team.save({ type: 'unit', name: unit, parent: null })
  const position = db.team.save({
    type: 'position',
    name: 'Rolle ' + unit,
    unit: u,
    policy: allow,
  })
  for (const name of names) {
    const id = db.team.save({
      type: 'agent',
      name,
      position,
      model: '',
      instructions: '',
      provider: 'codex',
    })
    members.push(db.team.list().agents.find((a) => a.id === id))
  }
}
const room = db.bus.create('Projektgruppe', members)
const letters = []
for (let i = 0; i < members.length; i++) {
  const id = randomUUID()
  letters.push(id)
  db.bus.post({
    id,
    room,
    targets: [members[i].id],
    body: 'Frage ' + (i + 1),
    priority: 'normal',
  })
}
// Graph-only artificial projects on the existing letters column (real project binding is J12).
db.db.prepare("UPDATE deliveries SET state='done'").run()
db.db
  .prepare("UPDATE letters SET project='projekt-a' WHERE id IN (?,?)")
  .run(letters[0], letters[2])
db.db
  .prepare("UPDATE letters SET project='projekt-b' WHERE id IN (?,?)")
  .run(letters[1], letters[3])
let first = ''
for (const [i, title] of ['Planung', 'Planung'].entries()) {
  const t = db.tasks.save({
    form: {
      title,
      owner: members[i].id,
      artifacts: 'Konzept.md #planung',
      description: 'Projekt #planung',
    },
  })
  if (!i) first = t.id
}
db.tasks.record(db.tasks.get(first), 'Benutzer · Freigeben · ok', {
  kind: 'Entscheidung',
  body: 'ok',
})
for (const title of ['Konzept', 'Konzept'])
  db.memory.edit({
    type: 'save',
    form: { title, body: 'Wissen zu ' + title, tags: ['planung'], scope: 'Projekt', visible: true },
  })
db.close()

const scale = process.env.NEXUS_GRAPH_SCALE
const app = await _electron.launch({
  args: [
    'tests/board-host.cjs',
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    ...(scale ? ['--force-device-scale-factor=' + scale] : []),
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
  const counts = () => page.locator('.counts').innerText()
  const mode = page.getByLabel('Graphansicht')
  const pick = async (name, kind) => {
    await page.getByLabel('Knoten suchen').fill(name)
    const index = await page
      .locator('.lookup button')
      .evaluateAll(
        (items, [name, kind]) =>
          items.findIndex(
            (el) =>
              el.textContent.startsWith(name) && el.querySelector('small')?.textContent === kind,
          ),
        [name, kind],
      )
    assert.ok(index >= 0, `Kein Treffer für ${name} (${kind})`)
    await page.locator('.lookup button').nth(index).click()
  }
  const openFilters = async () => {
    if (!(await page.locator('.network .filters').count())) await click('Filter')
  }
  const seek = async (value) => {
    await page.getByLabel('Zeitposition').evaluate((el, value) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      set.call(el, String(value))
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, value)
    await page.waitForTimeout(150)
  }
  const state = async () => ({
    counts: await counts(),
    position: await page.locator('.timeline small').first().innerText(),
    facts: await page.locator('.chronicle .fact').allInnerTexts(),
  })
  const exportPng = (scanHex) =>
    page.evaluate(
      (scanHex) =>
        new Promise((resolve) => {
          document.addEventListener(
            'click',
            function capture(e) {
              if (e.target instanceof HTMLAnchorElement) {
                e.preventDefault()
                document.removeEventListener('click', capture, true)
                const href = e.target.href
                const img = new Image()
                img.onload = () => {
                  const c = document.createElement('canvas')
                  c.width = img.width
                  c.height = img.height
                  const ctx = c.getContext('2d')
                  ctx.drawImage(img, 0, 0)
                  const data = ctx.getImageData(0, 0, c.width, c.height).data
                  const center = Array.from(
                    ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data,
                  )
                  const groups = []
                  const rect = document.querySelector('.mapHost').getBoundingClientRect()
                  if (scanHex) {
                    const target = scanHex.match(/\w\w/g).map((h) => parseInt(h, 16))
                    const sx = c.width / rect.width,
                      sy = c.height / rect.height
                    for (let y = 0; y < c.height; y += 2)
                      for (let x = 0; x < c.width; x += 2) {
                        const i = (y * c.width + x) * 4
                        if (
                          Math.abs(data[i] - target[0]) <= 12 &&
                          Math.abs(data[i + 1] - target[1]) <= 12 &&
                          Math.abs(data[i + 2] - target[2]) <= 12
                        ) {
                          const cx = x / sx,
                            cy = y / sy
                          const group = groups.find((g) => Math.hypot(g.x - cx, g.y - cy) < 30)
                          if (group) {
                            group.x = (group.x * group.n + cx) / (group.n + 1)
                            group.y = (group.y * group.n + cy) / (group.n + 1)
                            group.n++
                          } else groups.push({ x: cx, y: cy, n: 1 })
                        }
                      }
                  }
                  const hits = groups.map((g) => ({ x: rect.left + g.x, y: rect.top + g.y }))
                  resolve({ href, w: img.width, h: img.height, center, hits })
                }
                img.src = href
              }
            },
            true,
          )
          const original = HTMLAnchorElement.prototype.click
          HTMLAnchorElement.prototype.click = function () {
            document.body.append(this)
            original.call(this)
            this.remove()
            HTMLAnchorElement.prototype.click = original
          }
          document.querySelector('[title="Bild speichern"]').click()
        }),
      scanHex ?? null,
    )
  const metrics = () =>
    page.evaluate(() => {
      const host = document.querySelector('.mapHost')
      const canvas = (selector) => {
        const c = document.querySelector('.mapHost canvas' + selector)
        return c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null
      }
      return {
        dpr: window.devicePixelRatio,
        host: { w: host.clientWidth, h: host.clientHeight },
        nodes: canvas('.sigma-nodes'),
        pulses: canvas('.pulses'),
      }
    })

  await click('Graph')
  await page
    .locator('.counts')
    .filter({ hasText: /[1-9]\d* Verbindungen/ })
    .waitFor()
  await page.locator('.mapHost canvas.sigma-nodes').waitFor()
  const before = await page.evaluate(() => window.nexus.graph())
  const initialCounts = await counts()
  console.log('Start:', initialCounts)

  // 1. All seven views are present and switchable.
  assert.deepEqual(await mode.locator('option').allTextContents(), [
    'Global',
    'Agenten',
    'Organisation',
    'Aufgaben',
    'Wissen',
    'Live',
    'Lokal',
  ])
  for (const name of ['Agenten', 'Organisation', 'Aufgaben', 'Wissen', 'Live', 'Lokal']) {
    await mode.selectOption(name)
    await page.waitForTimeout(200)
    const text = await counts()
    assert.match(text, /Knoten/)
    if (name === 'Lokal')
      assert.equal(
        await page.locator('.network .blank').innerText(),
        'Knoten über die Suche auswählen.',
      )
    if (name === 'Live') assert.match(text, /letzte 5 Minuten/)
  }
  await mode.selectOption('Global')
  await page.waitForTimeout(200)
  assert.equal(await counts(), initialCounts)

  // 2. Same-named nodes stay separate and remain selectable by kind.
  await page.getByLabel('Knoten suchen').fill('Atlas')
  const atlasKinds = await page
    .locator('.lookup button')
    .evaluateAll((items) =>
      items
        .filter((el) => el.textContent.startsWith('Atlas'))
        .map((el) => el.querySelector('small').textContent),
    )
  assert.ok(atlasKinds.includes('Abteilung') && atlasKinds.includes('Agent'))
  await pick('Atlas', 'Agent')
  assert.equal(await page.locator('.inspector h3').innerText(), 'Atlas')
  assert.match(await page.locator('.inspector small').first().innerText(), /^Agent/)
  await pick('Atlas', 'Abteilung')
  assert.equal(await page.locator('.inspector h3').innerText(), 'Atlas')
  assert.match(await page.locator('.inspector small').first().innerText(), /^Abteilung/)
  await page.getByLabel('Knoten suchen').fill('Konzept')
  const concepts = await page.locator('.lookup button').allInnerTexts()
  assert.equal(concepts.filter((t) => t.startsWith('Konzept') && t.endsWith('Wissen')).length, 2)
  assert.ok(concepts.some((t) => t.startsWith('Konzept.md') && t.endsWith('Dokument')))

  // 3. Filtering keeps selection and detail view consistent.
  await pick('Atlas', 'Agent')
  await openFilters()
  await page.getByLabel('Tagfilter').selectOption({ label: '#planung' })
  await page.waitForTimeout(250)
  assert.equal(await page.locator('.inspector').count(), 0)
  await page.getByLabel('Tagfilter').selectOption('')
  await page.waitForTimeout(250)
  assert.equal(
    await page.locator('.inspector').count(),
    0,
    'Auswahl blieb nach Filterwechsel versteckt',
  )
  await pick('Konzept', 'Wissen')
  assert.equal(await page.locator('.inspector h3').innerText(), 'Konzept')
  await page.getByLabel('Tagfilter').selectOption({ label: '#planung' })
  await page.waitForTimeout(250)
  assert.equal(await page.locator('.inspector h3').innerText(), 'Konzept')
  await page.getByLabel('Tagfilter').selectOption('')

  // 4. Project filter reaches both artificial projects and hides other project nodes.
  const projects = await page.getByLabel('Projektfilter').locator('option').allTextContents()
  assert.deepEqual(projects, ['Alle Projekte', 'Lokaler Arbeitsbereich', 'projekt-a', 'projekt-b'])
  await page.getByLabel('Projektfilter').selectOption('projekt-b')
  await page.waitForTimeout(250)
  assert.equal(await page.locator('.inspector').count(), 0)
  await page.getByLabel('Knoten suchen').fill('Nova')
  await page.locator('.network .lookup').filter({ hasText: 'Keine Treffer' }).waitFor()
  await page.getByLabel('Knoten suchen').fill('Iris')
  assert.ok((await page.locator('.lookup button').count()) > 0)
  await page.getByLabel('Projektfilter').selectOption('projekt-a')
  await page.waitForTimeout(250)
  await page.getByLabel('Knoten suchen').fill('Nova')
  assert.ok((await page.locator('.lookup button').count()) > 0)
  await page.getByLabel('Knoten suchen').fill('Iris')
  await page.locator('.network .lookup').filter({ hasText: 'Keine Treffer' }).waitFor()
  await page.getByLabel('Knoten suchen').fill('')
  await click('Zurücksetzen')
  await page.waitForTimeout(250)
  assert.equal(await page.locator('.inspector').count(), 0)
  if (await page.locator('.network .filters').count()) await click('Filter')

  // 5. Multi-selection, detail navigation and neighbourhood.
  console.log('Phase 5')
  const agents = (await exportPng('#448dc5')).hits
  const workspaces = (await exportPng('#9b92ff')).hits
  assert.ok(workspaces.length > 0, 'Projektknoten nicht gefunden')
  assert.ok(agents.length > 0, 'Agentenknoten nicht gefunden')
  await page.mouse.click(workspaces[0].x, workspaces[0].y)
  await page.locator('.inspector h3').filter({ hasText: 'Lokaler Arbeitsbereich' }).waitFor()
  const other = agents.find((a) => Math.hypot(a.x - workspaces[0].x, a.y - workspaces[0].y) > 30)
  await page.waitForTimeout(700)
  await page.keyboard.down('Shift')
  await page.mouse.click(other.x, other.y)
  await page.keyboard.up('Shift')
  await page.locator('.inspector small').filter({ hasText: '2 ausgewählt' }).waitFor()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  assert.equal(await page.locator('.inspector').count(), 0)
  await pick('Atlas', 'Agent')
  await page.locator('.inspector').getByRole('button', { name: 'Du', exact: true }).first().click()
  assert.equal(await page.locator('.inspector h3').innerText(), 'Du')
  await pick('Atlas', 'Agent')
  await page.locator('.inspector').getByRole('button', { name: 'Nachbarschaft' }).click()
  await page.waitForTimeout(250)
  assert.equal(await mode.inputValue(), 'Lokal')
  assert.equal(await page.locator('.inspector h3').innerText(), 'Atlas')
  await mode.selectOption('Global')
  await page.waitForTimeout(200)
  await pick('Atlas', 'Agent')
  await page.locator('.inspector').getByRole('button', { name: 'Fokus' }).click()
  await page.waitForTimeout(250)
  assert.notEqual(await counts(), initialCounts)
  await click('Zurücksetzen')
  await page.waitForTimeout(200)
  assert.equal(await counts(), initialCounts)

  // 6. Replay: forward, backward, same point. Decisions appear once.
  console.log('Phase 6')
  await click('Zeitleiste')
  await page.locator('.timeline').waitFor()
  const total = Number((await page.locator('.timeline small').first().innerText()).split('/')[1])
  assert.ok(total > 3)
  const first = await state()
  assert.match(first.position, /1 \/ \d+/)
  await page.getByTitle('Nächstes Ereignis').click()
  await seek(3)
  const third = await state()
  await page.getByTitle('Vorheriges Ereignis').click()
  await page.getByTitle('Vorheriges Ereignis').click()
  await page.waitForTimeout(150)
  assert.equal((await state()).position, first.position)
  assert.deepEqual((await state()).facts, first.facts)
  await seek(total)
  await seek(3)
  const again = await state()
  assert.equal(again.position, third.position)
  assert.equal(again.counts, third.counts)
  assert.deepEqual(again.facts, third.facts)
  await page.getByLabel('Zeitposition').press('End')
  await page.waitForTimeout(200)
  await pick('Planung', 'Aufgabe')
  assert.equal(await page.locator('.inspector h3').innerText(), 'Planung')
  assert.equal(await page.locator('.inspector .fact').filter({ hasText: 'Freigeben' }).count(), 1)
  await click('Replay beenden')
  await page.waitForTimeout(200)

  // 7. Replay with message nodes shows each message once.
  console.log('Phase 7')
  await openFilters()
  await page.locator('.network .filters input[type=checkbox]').check()
  await page.waitForTimeout(200)
  await click('Zeitleiste')
  await page.locator('.timeline').waitFor()
  await page.getByLabel('Zeitposition').press('End')
  await page.waitForTimeout(200)
  await page.getByLabel('Knoten suchen').fill('Frage')
  const messageHits = await page.locator('.lookup button').allInnerTexts()
  assert.ok(
    messageHits.some((t) => t.endsWith('Nachricht')),
    messageHits.join(' | '),
  )
  await pick('Atlas', 'Agent')
  assert.equal(await page.locator('.inspector .fact').filter({ hasText: 'Frage 1' }).count(), 1)
  await click('Replay beenden')
  await page.waitForTimeout(200)
  await mode.selectOption('Global')
  await page.waitForTimeout(200)
  if (await page.locator('.network .filters').count()) await click('Filter')

  // 8. Image export matches the visible selection and the display scaling.
  console.log('Phase 8')
  const normal = await metrics()
  console.log('Skalierung:', JSON.stringify(normal))
  const firstImage = await exportPng()
  assert.equal(firstImage.w, normal.nodes.w)
  assert.equal(firstImage.h, normal.nodes.h)
  assert.equal(normal.nodes.w, Math.floor(normal.host.w * normal.dpr))
  assert.equal(normal.nodes.h, Math.floor(normal.host.h * normal.dpr))
  assert.equal(normal.pulses.w, normal.nodes.w)
  assert.equal(normal.pulses.h, normal.nodes.h)
  assert.ok(firstImage.href.length > 30000)
  await pick('Lokaler Arbeitsbereich', 'Projekt')
  await page.waitForTimeout(600)
  const ink = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.mapHost')).getPropertyValue('--ink').trim(),
  )
  const rgb = ink.startsWith('#')
    ? ink
        .slice(1)
        .match(/\w\w/g)
        .map((h) => parseInt(h, 16))
    : ink.match(/\d+/g).slice(0, 3).map(Number)
  const visible = await page.locator('.mapHost').screenshot()
  const screenCenter = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + b64
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0)
    return Array.from(
      ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data,
    )
  }, visible.toString('base64'))
  const selectedImage = await exportPng()
  for (let i = 0; i < 3; i++) {
    assert.ok(
      Math.abs(selectedImage.center[i] - rgb[i]) <= 12,
      `Exportfarbe weicht ab: ${selectedImage.center} zu ${rgb}`,
    )
    assert.ok(
      Math.abs(selectedImage.center[i] - screenCenter[i]) <= 12,
      `Export weicht vom sichtbaren Bildschirm ab: ${selectedImage.center} zu ${screenCenter}`,
    )
  }
  assert.equal(selectedImage.w, normal.nodes.w)

  // 9. Small window: no overflow, readable canvas, same export scaling.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(760, 560))
  await page.waitForTimeout(500)
  const small = await page.evaluate(() => {
    const net = document.querySelector('.network')
    const host = document.querySelector('.mapHost').getBoundingClientRect()
    return {
      viewport: [window.innerWidth, window.innerHeight],
      scrollW: net.scrollWidth,
      clientW: net.clientWidth,
      host: [host.width, host.height],
    }
  })
  assert.ok(small.scrollW <= small.clientW + 1, JSON.stringify(small))
  assert.ok(small.host[0] > 300 && small.host[1] >= 200, JSON.stringify(small))
  const smallMetrics = await metrics()
  const smallImage = await exportPng()
  assert.equal(smallImage.w, smallMetrics.nodes.w)
  assert.equal(smallImage.h, smallMetrics.nodes.h)
  assert.equal(smallMetrics.pulses.w, smallMetrics.nodes.w)
  assert.ok(smallImage.href.length > 10000)
  console.log('Kleines Fenster:', JSON.stringify(small))
  if (process.env.NEXUS_GRAPH_PREVIEW)
    await page.screenshot({ path: process.env.NEXUS_GRAPH_PREVIEW, scale: 'css' })

  assert.deepEqual(await page.evaluate(() => window.nexus.graph()), before)
  assert.deepEqual(errors, [])
  console.log('Graph L08 UI OK')
} finally {
  await app.close()
}
