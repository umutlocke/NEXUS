// Long chats keep every function while only a part of the letters is loaded. Offline host.
import { _electron } from 'playwright'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
const profile = await mkdtemp(join(tmpdir(), 'nexus-letters-'))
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
const room = db.bus.create('Langer Verlauf', members)
const ids = []
let thread
for (let i = 0; i < 300; i++) {
  const id = randomUUID()
  // A thread that starts early and continues near the end of the room.
  if (i === 20) thread = id
  db.bus.post({
    room,
    id,
    targets: [members[i % 2].id],
    body: 'Frage ' + i + (i === 40 ? ' Suchwort' : '') + ' Text'.repeat((i * 7) % 90),
    reply: i === 280 ? thread : undefined,
    priority: 'normal',
  })
  ids.push(id, db.bus.complete(db.bus.claim(id), members[i % 2], 'Antwort ' + i))
}
db.close()
const app = await _electron.launch({
  args: [
    'tests/stress/host.cjs',
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const shown = () =>
    page.locator('.letter').evaluateAll((rows) => rows.map((r) => r.id.slice('letter-'.length)))
  const box = page.locator('.letters')
  const row = (id) => page.locator('#letter-' + id)
  const inside = (id) =>
    page.evaluate((id) => {
      const el = document.getElementById('letter-' + id)
      if (!el) return false
      const a = el.getBoundingClientRect()
      const b = document.querySelector('.letters').getBoundingClientRect()
      return a.bottom > b.top && a.top < b.bottom
    }, id)
  const atEnd = () => box.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 40)
  const until = async (check, label) => {
    const end = performance.now() + 15000
    while (!(await check())) {
      if (performance.now() > end) throw Error('Zeitlimit: ' + label)
      await new Promise((r) => setTimeout(r, 20))
    }
  }

  await click('Chats')
  await row(ids.at(-1)).waitFor()
  await until(() => inside(ids.at(-1)), 'neueste Nachricht sichtbar')
  assert.deepEqual(await shown(), ids.slice(-120))
  await until(
    () => page.evaluate(([r, id]) => localStorage.getItem('read:' + r) === id, [room, ids.at(-1)]),
    'als gelesen vermerkt',
  )

  // Scroll like a person. Each step must keep the letters in place and never skip one.
  const scroll = (down, part, pause) =>
    page.evaluate(
      async ([down, last, part, pause]) => {
        const box = document.querySelector('.letters')
        const seen = new Set()
        const wait = () => new Promise((r) => setTimeout(r, pause))
        let most = 0
        let worst = 0
        for (let i = 0; i < 2000; i++) {
          const top = box.getBoundingClientRect().top
          const rows = Array.from(document.querySelectorAll('.letter'))
          most = Math.max(most, rows.length)
          const visible = rows.filter((r) => {
            const rect = r.getBoundingClientRect()
            return rect.bottom > top && rect.top < top + box.clientHeight
          })
          for (const r of visible) seen.add(r.id.slice('letter-'.length))
          if (seen.has(last)) return { seen: Array.from(seen), most, worst }
          const mark = visible[0]
          const before = mark.getBoundingClientRect().top
          const step = (down ? 1 : -1) * Math.round(box.clientHeight * part)
          const room = down ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop
          const moved = Math.min(Math.abs(step), room) * Math.sign(step)
          box.scrollTop += step
          await wait()
          // Compare the same letter by id, because its row may have been drawn again.
          const after = document.getElementById(mark.id)?.getBoundingClientRect().top
          if (after !== undefined) worst = Math.max(worst, Math.abs(before - after - moved))
        }
        throw Error('Ende des Verlaufs nicht erreicht')
      },
      [down, down ? ids.at(-1) : ids[0], part, pause],
    )
  const order = new Map(ids.map((id, i) => [id, i]))
  // The quick pass scrolls again before the browser reports the last step. Letters that arrive
  // in between must not undo it.
  for (const [down, part, pause] of [
    [false, 0.6, 25],
    [true, 0.6, 25],
    [false, 0.6, 2],
    [true, 0.6, 2],
  ]) {
    const { seen, most, worst } = await scroll(down, part, pause)
    assert.equal(seen.length, ids.length, 'übersprungene Nachrichten')
    assert.ok(most <= 121, 'zu viele Nachrichten geladen: ' + most)
    assert.ok(worst < 2, 'Position springt um ' + worst + ' px')
    assert.ok(seen.every((id) => order.has(id)))
  }

  await click('Zum Anfang')
  await until(() => inside(ids[0]), 'Anfang sichtbar')
  assert.deepEqual(await shown(), ids.slice(0, 120))

  // A new message elsewhere in the room does not move someone who reads old letters.
  await box.evaluate((el) => (el.scrollTop = 1500))
  await new Promise((r) => setTimeout(r, 300))
  const at = await box.evaluate((el) => el.scrollTop)
  const late = randomUUID()
  await page.evaluate(
    ([room, id, targets]) =>
      window.nexus.post({ room, id, targets, body: 'Spät', priority: 'normal' }),
    [room, late, members.map((m) => m.id)],
  )
  await page.waitForFunction(() => window.nexus.snapshot().then((s) => !s.active))
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(await box.evaluate((el) => el.scrollTop), at)
  await click('Zu den neuesten Nachrichten')
  await until(
    async () => (await atEnd()) && (await shown()).includes(late),
    'neue Nachricht geladen',
  )

  // Typing must not touch the letters.
  await page.evaluate(() => {
    window.drawn = 0
    new MutationObserver((list) => (window.drawn += list.length)).observe(
      document.querySelector('.letters'),
      { childList: true, subtree: true, attributes: true, characterData: true },
    )
  })
  const draft = page.getByPlaceholder('Nachricht schreiben …')
  await draft.pressSequentially('Entwurf')
  assert.equal(await page.evaluate(() => window.drawn), 0)

  // An own message leads to the end, also from the beginning of the room.
  await click('Zum Anfang')
  await until(() => inside(ids[0]), 'Anfang sichtbar')
  await draft.fill('Eigene Nachricht')
  await click('Senden')
  await page.getByText('Eigene Nachricht', { exact: true }).last().waitFor()
  await until(
    async () =>
      (await atEnd()) &&
      (await page.evaluate(() => window.nexus.snapshot().then((s) => !s.active))),
    'Ende nach eigener Nachricht',
  )

  // Search result, thread over the whole room and back to the same letter.
  await click('Ergebnisse')
  await page.getByLabel('Ergebnisse durchsuchen').fill('Suchwort')
  await page.locator('.resultRows button').filter({ hasText: 'Suchwort' }).first().click()
  await page.locator('.resultDetail button.primary').click()
  await row(ids[80]).waitFor()
  await until(() => inside(ids[80]), 'Treffer sichtbar')
  assert.ok(await row(ids[80]).evaluate((el) => el.classList.contains('resultTarget')))
  await row(ids[40]).getByRole('button', { name: 'Thread' }).click()
  await page.getByRole('button', { name: 'Alle Nachrichten anzeigen' }).waitFor()
  await until(async () => (await shown()).length === 4, 'Thread geladen')
  assert.deepEqual(await shown(), [ids[40], ids[41], ids[560], ids[561]])
  assert.ok((await row(ids[560]).innerText()).includes('↳ Frage 20'))
  await click('Alle Nachrichten anzeigen')
  await until(async () => (await shown()).length > 100 && (await inside(ids[40])), 'gleiche Stelle')

  const heart = row(ids[40]).getByRole('button', { name: '❤️' })
  await heart.click()
  assert.equal(await heart.getAttribute('aria-pressed'), 'true')
  await heart.click()
  assert.equal(await heart.getAttribute('aria-pressed'), 'false')

  // The handover still reaches letters that the chat has not loaded.
  await click('Freebuff · Übergabe vorbereiten')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Arbeitsziel').fill('Prüfen')
  const more = dialog.getByRole('button', { name: /Ältere Nachrichten anzeigen/ })
  while (await more.count()) await more.click()
  await dialog.getByLabel(/^Du · Frage 0/).check()
  await click('Vorschau')
  assert.match(await dialog.getByLabel('Bearbeitbare Vorschau').inputValue(), /Du\nFrage 0/)
  await dialog.getByTitle('Abbrechen').click()
  assert.deepEqual(errors, [])
  console.log('Langer Chat: Blättern, Suche, Thread, Übergabe und Position OK')
} finally {
  await app.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
