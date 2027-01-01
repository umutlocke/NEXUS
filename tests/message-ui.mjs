// Formatted messages in chat, live preview and long rooms. Offline host, invented content.
import { _electron } from 'playwright'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'
import { answer, question } from './message-demo.mjs'
import { truly } from './truly.mjs'

const word = 'Unteilbar'.repeat(60)
const hostile = `<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>
![Zählpixel](https://spur.test/pixel.png) [Klick](javascript:window.hacked=1) [Echt](https://spur.test/seite)
${word}

| ${Array.from({ length: 14 }, (_, i) => 'Spalte ' + i).join(' | ')} |
|${'---|'.repeat(14)}
| ${Array.from({ length: 14 }, (_, i) => 'Langer Inhalt ' + i).join(' | ')} |
| https://spur.test/${'pfad/'.repeat(40)} |

\`\`\`powershell
Remove-Item x${'\u202e'} # ${'sehr lange Zeile '.repeat(30)}
\`\`\``
const huge = Array.from(
  { length: 240 },
  (_, i) => `## Abschnitt ${i}\n\n${'Text mit **Betonung**. '.repeat(7)}`,
)
  .join('\n\n')
  .slice(0, 47900)

const profile = await mkdtemp(join(tmpdir(), 'nexus-message-'))
const db = new History(join(profile, 'nexus.sqlite'))
const position = db.team.save({
  type: 'position',
  name: 'Test',
  unit: null,
  policy: { online: 'allow', context: 'allow', contact: 'allow', review: 'allow' },
})
db.team.save({
  type: 'agent',
  name: 'Atlas',
  provider: 'codex',
  instructions: '',
  position,
  model: '',
})
const [atlas] = db.team.list().agents
function talk(title, pairs) {
  const room = db.bus.create(title, [atlas])
  return pairs.map(([body, reply]) => {
    const id = randomUUID()
    db.bus.post({ room, id, targets: [atlas.id], body, priority: 'normal' })
    return [id, db.bus.complete(db.bus.claim(id), atlas, reply)]
  })
}
talk(
  'Langer Verlauf',
  Array.from({ length: 200 }, (_, i) => ['Frage ' + i, answer + '\n\nEnde ' + i]),
)
const [[, big]] = talk('Lange Nachricht', [['Bitte ausführlich', huge]])
const [[, bad]] = talk('Fremder Inhalt', [['Bitte prüfen', hostile]])
const [[asked, nice]] = talk('Export prüfen', [[question, answer]])
db.close()

const app = await _electron.launch({
  args: [
    'tests/message-host.cjs',
    '--smoke',
    '--user-data-dir=' + profile,
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    // The hidden window draws no frames for the animation of a key press.
    '--disable-smooth-scrolling',
  ],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  const errors = []
  const requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => /^(file|data|devtools):/.test(r.url()) || requests.push(r.url()))
  // The start must be complete before the page is loaded again.
  await truly(page, () => window.nexus.snapshot().then((s) => s.providers.codex.ready))
  const url = page.url()
  // The real clipboard belongs to the person at the computer. Only its last step is replaced.
  const catchCopies = () =>
    page.evaluate(() => {
      window.copies = []
      document.execCommand = () => {
        const clipboardData = new DataTransfer()
        const event = new ClipboardEvent('copy', { clipboardData, cancelable: true })
        document.dispatchEvent(event)
        window.copies.push(clipboardData.getData('text/plain'))
        return event.defaultPrevented
      }
    })
  const copied = () => page.evaluate(() => window.copies.at(-1))
  const row = (id) => page.locator('#letter-' + id)
  const openRoom = async (title, id) => {
    await page.locator('.rooms button').filter({ hasText: title }).click()
    await row(id).waitFor()
  }
  const start = async (theme, text, width, height) => {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      ([theme, text]) => {
        localStorage.setItem('theme', theme)
        localStorage.setItem('prefs', JSON.stringify({ text }))
      },
      [theme, text],
    )
    await page.reload()
    await page.getByRole('button', { name: 'Chats', exact: true }).first().click()
    await catchCopies()
  }
  /** Nothing but code and tables may be wider than its place. */
  const fits = (where) =>
    page
      .evaluate(() => {
        const box = document.querySelector('.letters, .scroll')
        const right = box.getBoundingClientRect().right
        const wide = [...box.querySelectorAll('.md *, .letter > *')].filter(
          (el) =>
            !el.closest('pre, .mdTable table') && el.getBoundingClientRect().right > right + 1,
        )
        return {
          page: document.documentElement.scrollWidth - innerWidth,
          box: box.scrollWidth - box.clientWidth,
          wide: wide.map((el) => el.className || el.tagName),
        }
      })
      .then((r) => assert.deepEqual(r, { page: 0, box: 0, wide: [] }, where))

  // Every kind of content, in both themes, with large letters and in the smallest window.
  for (const [theme, text, width, height] of [
    ['dark', 100, 1280, 840],
    ['light', 100, 1280, 840],
    ['light', 140, 930, 660],
    ['dark', 140, 930, 660],
  ]) {
    const where = [theme, text, width].join(' ')
    await start(theme, text, width, height)
    for (const [title, id] of [
      ['Export prüfen', nice],
      ['Fremder Inhalt', bad],
      ['Lange Nachricht', big],
    ]) {
      await openRoom(title, id)
      await fits(where + ' ' + title)
    }
    await openRoom('Export prüfen', nice)
    const size = (sel) =>
      row(nice)
        .locator(sel)
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    const near = (a, b) => assert.ok(Math.abs(a - b) < 0.1, `${where}: ${a} statt ${b}`)
    near(await size('.md p'), 14 * (text / 100))
    near(await size('pre code'), 12.5 * (text / 100))
  }

  // Structure for screen readers.
  await start('dark', 100, 1280, 840)
  await openRoom('Export prüfen', nice)
  const message = row(nice)
  const heads = message.getByRole('heading')
  assert.deepEqual(await heads.allInnerTexts(), ['Ursache', 'Korrektur', 'Geprüfte Fälle'])
  assert.equal(await heads.first().getAttribute('aria-level'), '5')
  assert.equal(await message.getByRole('columnheader').count(), 6)
  assert.equal(await message.getByRole('row').count(), 4)
  assert.equal(await message.getByRole('img', { name: 'Erledigt' }).count(), 1)
  assert.equal(await message.getByRole('img', { name: 'Offen' }).count(), 2)
  await message.getByRole('group', { name: 'Codeblock · JavaScript' }).waitFor()

  // Copying returns the original text, by mouse and keyboard.
  await message.getByRole('button', { name: 'Nachricht kopieren' }).click()
  assert.equal(await copied(), answer)
  await message.getByRole('status').filter({ hasText: 'Kopiert' }).waitFor()
  await row(asked).getByRole('button', { name: 'Nachricht kopieren' }).focus()
  await page.keyboard.press('Enter')
  assert.equal(await copied(), question)
  await message.getByRole('button', { name: 'Code kopieren' }).click()
  assert.equal(await copied(), /```js\n([\s\S]*?)\n```/.exec(answer)[1])
  await message
    .getByRole('button', { name: 'Adresse kopieren: https://beispiel.test/export' })
    .click()
  assert.equal(await copied(), 'https://beispiel.test/export')
  await message.getByText('Kopiert', { exact: true }).first().waitFor({ state: 'detached' })
  await page.evaluate(() => (document.execCommand = () => false))
  await message.getByRole('button', { name: 'Nachricht kopieren' }).click()
  await message.getByText('Kopieren nicht möglich').waitFor()
  await catchCopies()

  // A real click reaches the copy event of Chromium. Stopped early, so nothing is written.
  await page.evaluate(() => {
    delete document.execCommand
    getSelection().removeAllRanges()
    const stop = (e) => {
      window.trusted = e.isTrusted
      e.stopImmediatePropagation()
    }
    window.addEventListener('copy', stop, { capture: true, once: true })
  })
  await message.getByRole('button', { name: 'Nachricht kopieren' }).click()
  assert.equal(await page.evaluate(() => window.trusted), true)
  await catchCopies()

  // Code and tables scroll with the keyboard alone.
  await openRoom('Fremder Inhalt', bad)
  const reach = async (sel) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      if (await page.evaluate((s) => document.activeElement?.matches(s), sel)) break
    }
    const area = row(bad).locator(sel)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(400)
    assert.ok((await area.evaluate((el) => el.scrollLeft)) > 0, sel + ' scrollt nicht')
    assert.notEqual(await area.evaluate((el) => getComputedStyle(el).outlineStyle), 'none')
  }
  await row(bad).getByRole('button', { name: 'Nachricht kopieren' }).focus()
  const cell = await row(bad).locator('.mdTable .mdLink').boundingBox()
  assert.ok(cell.width >= 200, 'Adresse in der Tabelle zu schmal')
  await reach('.mdTable')
  await reach('pre')

  // Foreign content stays text. Nothing loads, opens or runs.
  assert.equal(await row(bad).locator('img, script, a, iframe').count(), 0)
  const shown = await row(bad).innerText()
  for (const part of [
    '<script>',
    '[Klick](javascript:',
    'Bild nicht geladen · Zählpixel',
    '⟨U+202E⟩',
  ])
    assert.ok(shown.includes(part), part)
  for (const button of await row(bad).locator('.mdAddress').all()) await button.click()
  assert.equal(await page.evaluate(() => window.hacked), undefined)
  assert.equal(page.url(), url)
  assert.equal(app.windows().length, 1)

  // The head of a long message stays in reach while reading.
  await openRoom('Lange Nachricht', big)
  await page.locator('.letters').evaluate((el) => (el.scrollTop = el.scrollHeight / 2))
  await page.waitForTimeout(200)
  const gap = await row(big).evaluate((el) => {
    const list = el.parentElement.getBoundingClientRect().top
    return el.firstElementChild.getBoundingClientRect().top - list
  })
  assert.ok(gap <= 0, 'Text über der Kopfzeile sichtbar')
  await row(big).getByRole('button', { name: 'Nachricht kopieren' }).click({ timeout: 2000 })
  assert.equal(await copied(), huge.trim())
  const box = page.locator('.letters')
  const kept = await box.evaluate((el) => el.scrollTop / el.scrollHeight)
  assert.ok(kept > 0.4 && kept < 0.6, 'Kopieren verschiebt den Verlauf')

  // Long room: bounded number of letters, quick to open, no new drawing while typing.
  // Measured inside the page, because Playwright waits long for a hidden window.
  const opening = await page.evaluate(async () => {
    const button = [...document.querySelectorAll('.rooms button')].find((b) =>
      b.textContent.includes('Langer Verlauf'),
    )
    const began = performance.now()
    button.click()
    while (!document.querySelector('.letters')?.textContent.includes('Ende 199'))
      await new Promise((r) => setTimeout(r, 5))
    document.querySelector('.letters').getBoundingClientRect()
    return performance.now() - began
  })
  assert.equal(await page.locator('.letter').count(), 120)
  assert.ok(opening < 2000, 'Öffnen dauert ' + opening)
  await page.evaluate(() => {
    window.drawn = 0
    new MutationObserver((list) => (window.drawn += list.length)).observe(
      document.querySelector('.letters'),
      { childList: true, subtree: true, attributes: true, characterData: true },
    )
  })
  await page.getByPlaceholder('Nachricht schreiben …').pressSequentially('Entwurf')
  assert.equal(await page.evaluate(() => window.drawn), 0)
  await fits('langer Verlauf')

  // While an answer arrives, finished parts stay the same elements and nothing jumps sideways.
  await page.getByRole('button', { name: 'Neuer Auftrag', exact: true }).first().click()
  await page.evaluate(() => {
    window.seen = { steps: 0, heads: new Set(), codes: new Set(), active: 0, wide: 0 }
    window.watch = new MutationObserver(() => {
      const live = document.querySelector('.partial .md')
      if (!live) return
      const seen = window.seen
      seen.steps++
      const head = live.querySelector('.mdHead')
      const code = live.querySelector('pre')
      if (head) seen.heads.add(head)
      if (code) seen.codes.add(code)
      seen.active += live.querySelectorAll('a, img, script').length
      const scroll = live.closest('.scroll')
      seen.wide = Math.max(seen.wide, scroll.scrollWidth - scroll.clientWidth)
    })
    window.watch.observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  const run = await page.evaluate(
    (agent) =>
      window.nexus.start({
        author: 'codex',
        mode: 'direct',
        prompt: 'Künstlicher **Auftrag**',
        agents: { codex: agent },
      }),
    atlas.id,
  )
  assert.ok(run)
  await page.locator('nav button').filter({ hasText: 'Künstlicher' }).first().click()
  await page.locator('.partial .mdCode').waitFor()
  await page.locator('.msg:not(.partial) .mdTable').waitFor()
  const live = await page.evaluate(() => {
    window.watch.disconnect()
    const { steps, heads, codes, active, wide } = window.seen
    return { steps, heads: heads.size, codes: codes.size, active, wide }
  })
  assert.ok(live.steps > 5, 'zu wenige Zwischenstände: ' + live.steps)
  assert.deepEqual({ ...live, steps: 0 }, { steps: 0, heads: 1, codes: 1, active: 0, wide: 0 })
  const final = page.locator('.msg').last()
  await final.getByRole('button', { name: 'Nachricht kopieren' }).click()
  assert.equal(await copied(), answer)
  await fits('Direktauftrag')

  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log(
    `Nachrichten OK · 120 formatierte Nachrichten in ${Math.round(opening)} ms · ${live.steps} Zwischenstände`,
  )
} finally {
  await app.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
