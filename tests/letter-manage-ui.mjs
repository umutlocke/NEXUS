// Pin, search, quote and reading position in long chats. Offline host, no model is called.
import { _electron } from 'playwright'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
import { truly } from './truly.mjs'
const profile = await mkdtemp(join(tmpdir(), 'nexus-letter-manage-'))
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Test',
  unit: null,
  policy: { online: 'allow', context: 'allow', contact: 'allow', review: 'allow' },
})
for (const name of ['Atlas', 'Beta'])
  db.team.save({ type: 'agent', name, provider: 'codex', instructions: '', position, model: '' })
const members = db.team.list().agents
const [atlas, beta] = ['Atlas', 'Beta'].map((n) => members.find((m) => m.name === n))
const fill = (title, count, special = {}) => {
  const room = db.bus.create(title, members)
  const ids = []
  for (let i = 0; i < count; i++) {
    const id = randomUUID()
    const body = special[i] ?? 'Frage ' + i + ' Text'.repeat((i * 7) % 90)
    db.bus.post({ room, id, targets: [atlas.id], body, priority: 'normal' })
    ids.push(id, db.bus.complete(db.bus.claim(id), atlas, 'Antwort ' + i + ' von Atlas'))
  }
  return { room, ids }
}
const side = fill('Nebenchat', 60, { 5: 'Kennwort nur im Nebenchat' })
const main = fill('Langer Verlauf', 1000, {
  3: 'Start mit dem **Such**wort',
  400: 'Füllung '.repeat(900) + 'Suchwort tief unten ' + 'Ende '.repeat(300),
  990: '```js\nconst lang = "' + 'x'.repeat(400) + ' suchwort"\n```',
})
const { ids } = main
const before = db.bus.read(main.room)
db.close()
const start = () =>
  _electron.launch({
    args: [
      'tests/letter-manage-host.cjs',
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  })
let app = await start()
try {
  let page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const box = page.locator('.letters')
  const row = (id) => page.locator('#letter-' + id)
  const until = async (check, label) => {
    const end = performance.now() + 15000
    while (!(await check())) {
      if (performance.now() > end) throw Error('Zeitlimit: ' + label)
      await new Promise((r) => setTimeout(r, 20))
    }
  }
  const inside = (id) =>
    page.evaluate((id) => {
      const el = document.getElementById('letter-' + id)
      if (!el) return false
      const a = el.getBoundingClientRect()
      const b = document.querySelector('.letters').getBoundingClientRect()
      return a.bottom > b.top && a.top < b.bottom
    }, id)
  const atEnd = () => box.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 40)
  /** First visible letter and its distance to the top of the list. */
  const spot = () =>
    page.evaluate(() => {
      const box = document.querySelector('.letters')
      const top = box.getBoundingClientRect().top
      const row = [...box.querySelectorAll('.letter')].find(
        (r) => r.getBoundingClientRect().bottom > top,
      )
      return { id: row.id, top: row.getBoundingClientRect().top - top }
    })
  const same = async (old, label) => {
    await until(async () => (await spot()).id === old.id, label)
    await new Promise((r) => setTimeout(r, 250))
    const now = await spot()
    assert.equal(now.id, old.id, label)
    assert.ok(Math.abs(now.top - old.top) < 2, label + ': ' + old.top + ' → ' + now.top)
  }
  const room = (title) => page.locator('.rooms button').filter({ hasText: title }).click()

  await click('Chats')
  await room('Langer Verlauf')
  await until(() => inside(ids.at(-1)), 'neueste Nachricht')

  // Sender, origin and time can be told apart. The tooltip carries date, seconds and time zone.
  const head = row(ids.at(-1)).locator('.bar').first()
  assert.match(
    await head.innerText(),
    /Atlas[\s\S]*Profil · Codex · \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}/,
  )
  assert.match(await head.locator('time').getAttribute('title'), /^\w+, .*\d{2}:\d{2}:\d{2} /)
  assert.doesNotMatch(await row(ids.at(-2)).locator('.bar').first().innerText(), /Profil/)
  assert.ok(await page.locator('.day').count())

  // Search: every match of this chat, newest first, with marks across bold words.
  const field = page.getByRole('searchbox', { name: 'Nachrichten in diesem Chat suchen' })
  const count = page.locator('.letterSearch [role=status]')
  await box.focus()
  await page.keyboard.press('Control+f')
  await field.fill('suchwort')
  await count.getByText('1 von 3 Nachrichten').waitFor()
  const marked = (name) =>
    page.evaluate((name) => [...(CSS.highlights.get(name) ?? [])].map(String), name)
  const shown = () =>
    page.evaluate(() => {
      const [range] = CSS.highlights.get('chat-hit-now')
      const a = range.getBoundingClientRect()
      const b = document.querySelector('.letters').getBoundingClientRect()
      return a.top >= b.top && a.bottom <= b.bottom && a.left >= b.left && a.right <= b.right
    })
  await until(() => inside(ids[1980]), 'neuester Treffer')
  assert.deepEqual(await marked('chat-hit-now'), ['suchwort'])
  assert.ok(await shown(), 'Treffer im breiten Codeblock nicht sichtbar')
  await field.press('Enter')
  await until(async () => (await count.innerText()).startsWith('2 von 3'), 'zweiter Treffer')
  await until(() => inside(ids[800]), 'Treffer in langer Nachricht')
  await until(shown, 'Treffer tief in langer Nachricht')
  await click('Älterer Treffer')
  await until(() => inside(ids[6]), 'ältester Treffer')
  assert.deepEqual(await marked('chat-hit-now'), ['Suchwort'])
  assert.ok(await row(ids[6]).evaluate((el) => el.classList.contains('hitNow')))
  assert.equal(await row(ids[6]).locator('.md mark').count(), 0)
  await field.press('Shift+Enter')
  await until(async () => (await count.innerText()).startsWith('2 von 3'), 'zurück zum zweiten')
  await until(() => inside(ids[800]), 'zweiter Treffer sichtbar')

  // Neither other chats nor their titles appear. Nothing remains after closing.
  await field.fill('Kennwort')
  await count.getByText('Keine Treffer').waitFor()
  await field.fill('Nebenchat')
  await count.getByText('Keine Treffer').waitFor()
  assert.deepEqual(await marked('chat-hit'), [])
  await field.press('Escape')
  const refused = await page.evaluate(
    (room) => window.nexus.findLetters({ room, query: 'Kennwort' }).catch(String),
    randomUUID(),
  )
  assert.match(refused, /Chat nicht gefunden/)
  assert.equal(await field.count(), 0)
  await click('Zurück zur vorherigen Stelle')
  await until(atEnd, 'Ende nach der Suche')

  // Pin and release. The list leads to letters that are not loaded.
  await row(ids.at(-1)).getByRole('button', { name: 'Nachricht anheften' }).click()
  await button('Angeheftet · 1').click()
  await click('Zum Anfang')
  await until(() => inside(ids[0]), 'Anfang')
  await row(ids[6]).getByRole('button', { name: 'Nachricht anheften' }).click()
  await button('Angeheftet · 2').waitFor()
  const list = page.getByRole('list', { name: 'Angeheftete Nachrichten' })
  assert.match(await list.locator('li').first().innerText(), /Du · [\s\S]*Start mit dem Suchwort/)
  assert.match(await list.innerText(), /unter „Ergebnisse“[\s\S]*Aufräumen/)
  await list.locator('.pinShow').last().click()
  await until(() => inside(ids.at(-1)), 'angeheftete Nachricht')
  // The results view shows the same mark.
  assert.deepEqual(
    await page.evaluate(async () => {
      const found = await window.nexus.searchResults({
        query: '',
        saved: true,
        agent: '',
        kind: 'Chat',
        project: '',
        from: 0,
        until: Number.MAX_SAFE_INTEGER,
      })
      return found.rows.map((r) => r.id).sort()
    }),
    [ids[6], ids.at(-1)].sort(),
  )
  await list.getByRole('button', { name: 'Nachricht von Atlas lösen' }).click()
  await button('Angeheftet · 1').waitFor()
  await until(
    () => row(ids.at(-1)).getByRole('button', { name: 'Nachricht anheften' }).count(),
    'gelöst',
  )

  // Opening and closing a panel keeps the letters in place.
  await box.evaluate((el) => (el.scrollTop -= 2500))
  await new Promise((r) => setTimeout(r, 400))
  let old = await spot()
  await click('Angeheftet · 1')
  await same(old, 'Liste geschlossen')
  await click('Im Chat suchen')
  await same(old, 'Suche geöffnet')
  await click('Suche schließen')
  await same(old, 'Suche geschlossen')

  // Another chat, another view and a narrower window lead back to the same line.
  await room('Nebenchat')
  await until(() => inside(side.ids.at(-1)), 'Nebenchat')
  assert.equal(await button('Angeheftet · 0').count(), 1)
  await room('Langer Verlauf')
  await same(old, 'Chat gewechselt')
  await click('Aufgaben')
  await box.waitFor({ state: 'detached' })
  await click('Chats')
  await room('Langer Verlauf')
  await same(old, 'Ansicht gewechselt')
  // A message that arrived meanwhile does not move the reader but is announced.
  await room('Nebenchat')
  await page.evaluate(
    ([room, id, target]) =>
      window.nexus.post({ room, id, targets: [target], body: '@Atlas Spät', priority: 'normal' }),
    [main.room, randomUUID(), atlas.id],
  )
  await truly(page, () => window.nexus.snapshot().then((s) => !s.active))
  await room('Langer Verlauf')
  await same(old, 'neue Nachricht im verlassenen Chat')
  // A narrower window wraps the text anew. A covered tab has no size while letters arrive.
  const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  await page.setViewportSize({ width: 940, height: 700 })
  await same(old, 'Fenster verkleinert')
  await page.setViewportSize(size)
  await same(old, 'Fenster vergrößert')
  const cover = (hidden) =>
    page.evaluate((hidden) => (document.querySelector('.chats').hidden = hidden), hidden)
  await cover(true)
  await page.evaluate(
    ([room, id, target]) =>
      window.nexus.post({ room, id, targets: [target], body: '@Atlas Noch', priority: 'normal' }),
    [main.room, randomUUID(), atlas.id],
  )
  await truly(page, () => window.nexus.snapshot().then((s) => !s.active))
  await new Promise((r) => setTimeout(r, 300))
  await cover(false)
  await same(old, 'Tab war verdeckt')
  const news = page.locator('.jumps').getByText('Neue Nachrichten', { exact: true })
  await news.waitFor()
  await click('Zu den neuesten Nachrichten')
  await until(atEnd, 'neue Nachrichten')
  await news.waitFor({ state: 'detached' })

  // A quote of Atlas reaches Atlas. Beta receives it only after the explicit choice.
  const prompts = () => app.evaluate(() => globalThis.prompts)
  const draft = page.getByPlaceholder('Nachricht schreiben …')
  const send = async (text) => {
    const old = (await prompts()).length
    await draft.fill(text)
    await click('Senden')
    await until(async () => (await draft.inputValue()) === '', 'gesendet')
    await truly(page, () => window.nexus.snapshot().then((s) => !s.active && !s.queue.jobs.length))
    return (await prompts()).slice(old).map((p) => ({
      to: /Du bist (\w+)/.exec(p)[1],
      quoted: p.includes('Antwort 999 von Atlas'),
    }))
  }
  const answer = async () => {
    await click('Im Chat suchen')
    await field.fill('Antwort 999')
    await until(() => inside(ids.at(-1)), 'Nachricht zum Zitieren')
    await click('Suche schließen')
    await row(ids.at(-1)).getByRole('button', { name: 'Antworten' }).click()
  }
  const choice = page.getByRole('checkbox', { name: /^Zitat auch an/ })
  await answer()
  await draft.fill('@Atlas Erklär das')
  assert.equal(await choice.count(), 0)
  assert.deepEqual(await send('@Atlas Erklär das'), [{ to: 'Atlas', quoted: true }])
  await answer()
  await draft.fill('@Atlas @Beta Was meint ihr?')
  assert.equal(await choice.isChecked(), false)
  await page.getByText('Zitat auch an Beta weitergeben').waitFor()
  assert.deepEqual(await send('@Atlas @Beta Was meint ihr?'), [
    { to: 'Atlas', quoted: true },
    { to: 'Beta', quoted: false },
  ])
  await answer()
  await draft.fill('@Beta Bitte prüfen')
  await choice.check()
  assert.deepEqual(await send('@Beta Bitte prüfen'), [{ to: 'Beta', quoted: true }])
  await row(ids.at(-1)).getByRole('button', { name: 'An Beta weitergeben' }).click()
  assert.equal(await choice.isChecked(), true)
  await page.getByTitle('Zitat entfernen').click()
  await draft.fill('')

  // The quote above an answer leads to its source and back.
  await click('Zu den neuesten Nachrichten').catch(() => {})
  await until(atEnd, 'Ende')
  const quote = page.locator('.letter .quoted').filter({ hasText: 'Antwort 999 von Atlas' }).last()
  assert.match(await quote.innerText(), /↳ Antwort 999 von Atlas\s+Atlas · \d{2}\.\d{2}\.\d{4}/)
  await quote.click()
  await until(() => inside(ids.at(-1)), 'Quelle des Zitats')

  // After a restart the pin and the whole history are still there.
  assert.deepEqual(errors, [])
  await app.close()
  app = await start()
  page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  await page.getByRole('button', { name: 'Chats', exact: true }).click()
  await page.locator('.rooms button').filter({ hasText: 'Langer Verlauf' }).click()
  await page.getByRole('button', { name: 'Angeheftet · 1', exact: true }).waitFor()
  const after = await page.evaluate((room) => window.nexus.readRoom(room), main.room)
  const flat = (list) => JSON.parse(JSON.stringify(list))
  assert.deepEqual(flat(after.slice(0, before.length)), flat(before))
  console.log('Nachrichtenverwaltung OK')
} finally {
  await app.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
