// L11 · Mac-Bedienung und Barrierefreiheit in der echten App. Kein Modellaufruf.
// Der erste Teil läuft mit der Plattform der Sitzung, der zweite mit emulierter
// Mac-Plattform (navigator.platform). Echte VoiceOver-Prüfung ist das nicht.
import { _electron } from 'playwright'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { History } from '../dist/core/history.js'

const base = realpathSync.native(await mkdtemp(join(tmpdir(), 'nexus-comfort-mac-')))
const root = join(base, 'Webseite')
await mkdir(join(root, 'src'), { recursive: true })
await writeFile(join(root, 'src', 'kontakt.ts'), 'export const kontakt = 1\n')
await mkdir(join(base, 'Fremd'))
await writeFile(join(base, 'Fremd', 'kontakt-fremd.txt'), 'nicht freigegeben\n')
const db = new History(join(base, 'nexus.sqlite'))
db.projects.add(root)
db.tasks.save({ form: { title: 'Kontaktformular prüfen', state: 'Backlog' } })
db.close()

const app = await _electron.launch({
  args: ['tests/desk-host.cjs', '--smoke', '--user-data-dir=' + base],
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.locator('header').waitFor()

  let cdp
  const axNodes = async () => {
    try {
      cdp ??= await page.context().newCDPSession(page)
      await cdp.send('Accessibility.enable')
      return (await cdp.send('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored)
    } catch {
      cdp = undefined
      cdp = await page.context().newCDPSession(page)
      await cdp.send('Accessibility.enable')
      return (await cdp.send('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored)
    }
  }
  const axNames = async (role) =>
    (await axNodes()).filter((n) => n.role?.value === role).map((n) => n.name?.value || '')
  const unnamed = async () => {
    const roles = ['button', 'textbox', 'combobox', 'checkbox', 'radio', 'tab', 'listbox', 'dialog', 'slider', 'switch']
    return (await axNodes())
      .filter((n) => roles.includes(n.role?.value) && !(n.name?.value || '').trim())
      .map((n) => n.role?.value)
  }
  const active = () =>
    page.evaluate(() => {
      const a = document.activeElement
      if (!a || a === document.body) return { tag: 'BODY' }
      return {
        tag: a.tagName,
        id: a.id,
        label: a.getAttribute('aria-label') || '',
        title: a.getAttribute('title') || '',
        text: (a.textContent || '').trim().slice(0, 40),
        outline: getComputedStyle(a).outlineStyle !== 'none' && parseFloat(getComputedStyle(a).outlineWidth) > 0,
        inDialog: !!a.closest('dialog[open]'),
      }
    })
  const outlineGaps = async (n) => {
    const gaps = []
    for (let i = 0; i < n; i++) {
      await page.keyboard.press('Tab')
      const a = await active()
      if (!a.outline) gaps.push(a.tag + '[' + (a.label || a.title || a.text) + ']')
    }
    return gaps
  }
  const layoutProblems = () =>
    page.evaluate(() => {
      const out = []
      if (document.documentElement.scrollWidth > innerWidth)
        out.push('Seite breiter als Fenster: ' + document.documentElement.scrollWidth + ' > ' + innerWidth)
      for (const e of document.querySelectorAll('.shell *')) {
        const r = e.getBoundingClientRect()
        if (!r.width && !r.height) continue
        if (r.right > innerWidth + 1) out.push('ragt heraus: ' + e.tagName + '.' + e.className)
        const s = getComputedStyle(e)
        if (
          e.scrollWidth > e.clientWidth + 1 &&
          s.overflowX !== 'visible' &&
          (e.textContent || '').trim()
        )
          out.push('abgeschnitten: ' + e.tagName + '.' + e.className + ' „' + e.textContent.trim().slice(0, 24) + '“')
      }
      return [...new Set(out)].slice(0, 10)
    })
  // Effective contrast of every text element that shows its own text.
  const contrast = (selectors) =>
    page.evaluate((selectors) => {
      const parse = (c) => {
        const m = c.match(/rgba?\(([^)]+)\)/)
        if (!m) return null
        const [r, g, b, a = '1'] = m[1].split(/[,\s/]+/).filter(Boolean)
        return [+r, +g, +b, +a]
      }
      const lum = ([r, g, b]) => {
        const f = (v) => {
          const x = v / 255
          return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
        }
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
      }
      const background = (e) => {
        for (let cur = e; cur; cur = cur.parentElement) {
          const c = parse(getComputedStyle(cur).backgroundColor)
          if (c && c[3] > 0.5) return c
        }
        return [0, 0, 0, 1]
      }
      let checked = 0
      const low = []
      for (const sel of selectors) {
        const scope = document.querySelector(sel)
        if (!scope) continue
        for (const e of scope.querySelectorAll('*')) {
          if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
          const r = e.getBoundingClientRect()
          if (!r.width || !r.height) continue
          const s = getComputedStyle(e)
          if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) continue
          const a = lum(parse(s.color))
          const b = lum(background(e))
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
          checked++
          if (ratio < 4.5)
            low.push({
              text: (e.textContent || '').trim().slice(0, 24),
              ratio: Math.round(ratio * 100) / 100,
            })
        }
      }
      return { checked, low: low.slice(0, 8) }
    }, selectors)
  const title = (name) => page.locator('header b').getByText(name, { exact: true }).waitFor()
  const size = (w, h) =>
    app.evaluate(
      ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s),
      [w, h],
    )
  const helpButton = page.getByTitle(/^Hilfe zu dieser Ansicht/)
  const searchButton = page.getByTitle(/^Suchen und öffnen/)
  const finder = page.getByRole('dialog', { name: 'Suchen und öffnen' })
  const help = page.getByRole('dialog', { name: 'Hilfe' })
  const keyRows = () =>
    page.locator('.setKeys tr').evaluateAll((rows) =>
      Object.fromEntries(
        rows.map((tr) => [tr.querySelector('th').textContent.trim(), tr.querySelector('td').textContent.trim()]),
      ),
    )

  // ---------- 1. Anzeige der Kürzel auf dieser Plattform ----------
  const platform = await page.evaluate(() => navigator.platform)
  const onMac = /mac/i.test(platform)
  console.log('Sitzungsplattform:', platform, '· Mac-Emulation folgt')
  await page.keyboard.press(onMac ? 'Meta+,' : 'Control+,')
  await title('Einstellungen')
  await page.locator('.setBody h2').getByText('Allgemein', { exact: true }).waitFor()
  await page.getByRole('tab', { name: 'Tastenkombinationen', exact: true }).click()
  const shown = await keyRows()
  const expectations = onMac
    ? {
        'Suchen und öffnen': 'Cmd+K',
        Einstellungen: 'Cmd+,',
        'Hilfe und Tastenkombinationen': 'F1',
        'Neuer Auftrag': 'Cmd+N',
        'Navigation ein- oder ausblenden': 'Cmd+B',
        'Unteren Bereich ein- oder ausblenden': 'Cmd+J',
        'Bereich 1 bis 6 wählen': 'Cmd+1 bis 6',
        'Nächster Tab': 'Cmd+Bild ab',
        Notstopp: 'Cmd+Umschalt+X',
        'Zum nächsten Bereich, mit Umschalt zurück': 'F6',
      }
    : {
        'Suchen und öffnen': 'Strg+K',
        Einstellungen: 'Strg+,',
        'Hilfe und Tastenkombinationen': 'F1',
        'Neuer Auftrag': 'Strg+N',
        'Navigation ein- oder ausblenden': 'Strg+B',
        'Unteren Bereich ein- oder ausblenden': 'Strg+J',
        'Bereich 1 bis 6 wählen': 'Strg+1 bis 6',
        'Nächster Tab': 'Strg+Bild ab',
        Notstopp: 'Strg+Umschalt+X',
        'Zum nächsten Bereich, mit Umschalt zurück': 'F6',
      }
  assert.equal(Object.keys(shown).length, 21)
  for (const [label, value] of Object.entries(expectations)) assert.equal(shown[label], value, label)
  for (const value of Object.values(shown)) {
    assert.doesNotMatch(value, onMac ? /Strg/ : /Cmd/, 'Modifier in ' + value)
  }

  // ---------- 2. Tastatur in Einstellungen, Suche und Hilfe ----------
  await page.getByRole('tab', { name: 'Allgemein', exact: true }).click()
  await page.keyboard.press('Home')
  assert.equal((await page.locator('.setBody h2').innerText()).trim(), 'Allgemein')
  await page.keyboard.press('ArrowDown')
  await page.locator('.setBody h2').getByText('Erscheinungsbild', { exact: true }).waitFor()
  assert.equal((await active()).id, 'set-look')
  await page.keyboard.press('ArrowUp')
  await page.locator('.setBody h2').getByText('Allgemein', { exact: true }).waitFor()
  await page.keyboard.press('End')
  await page.locator('.setBody h2').getByText('Obsidian und Wissen', { exact: true }).waitFor()
  assert.equal((await active()).id, 'set-notes')
  await page.keyboard.press('Home')
  await page.locator('.setBody h2').getByText('Allgemein', { exact: true }).waitFor()
  // Tab führt in den Inhalt der Einstellungen und Shift+Tab zurück auf die Registerkarte.
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('.setBody')), true)
  await page.keyboard.press('Shift+Tab')
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('.setNav')), true)
  assert.deepEqual(await outlineGaps(12), [], 'Fokus beim Tabulieren in den Einstellungen')

  // Hilfe über die Schaltfläche öffnen und mit Escape schließen.
  await helpButton.focus()
  await page.keyboard.press('Enter')
  await help.waitFor()
  assert.equal((await active()).inDialog, true)
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab')
    assert.equal((await active()).inDialog, true, 'Fokus bleibt im Hilfedialog')
  }
  assert.ok((await axNames('dialog')).includes('Hilfe'))
  assert.ok((await axNames('region')).includes('Hilfetext'))
  assert.ok((await axNames('button')).includes('Hilfe schließen'))
  await page.keyboard.press('Escape')
  await help.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.help'))
  assert.match((await active()).title, /^Hilfe zu dieser Ansicht/, 'Rückkehr zum Auslöser nach Escape')
  // Die Schaltfläche zum Schließen entfernt den Dialog. Der Fokus kehrt trotzdem zurück.
  await page.keyboard.press('Enter')
  await help.waitFor()
  await page.getByTitle('Hilfe schließen').focus()
  await page.keyboard.press('Enter')
  await help.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.help'))
  assert.match((await active()).title, /^Hilfe zu dieser Ansicht/, 'Rückkehr zum Auslöser nach Schließen')
  assert.deepEqual(await unnamed(), [], 'unbenannte Elemente in den Einstellungen')

  // Globale Suche über die Tastatur.
  await searchButton.focus()
  await page.keyboard.press('Control+k')
  await finder.waitFor()
  let a = await active()
  assert.equal(a.label, 'Öffnen und Befehle')
  assert.equal(a.inDialog, true)
  await page.keyboard.type('kontakt')
  const fileHit = page.getByRole('option', { name: /kontakt\.ts/ })
  await fileHit.waitFor()
  await page.getByRole('option', { name: /Kontaktformular prüfen/ }).waitFor()
  const all = (await page.getByRole('option').allInnerTexts()).join('\n')
  assert.doesNotMatch(all, /fremd|Fremd/)
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.locator('[role=option][aria-selected=true]').count(), 1)
  await page.keyboard.press('ArrowUp')
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab')
    assert.equal((await active()).inDialog, true, 'Fokus bleibt in der Suche')
  }
  assert.ok((await axNames('combobox')).includes('Öffnen und Befehle'))
  assert.ok((await axNames('listbox')).includes('Treffer'))
  assert.ok((await axNames('option')).some((n) => /kontakt\.ts/.test(n)))
  await page.keyboard.press('Escape')
  await finder.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.finder'))
  assert.match((await active()).title, /^Suchen und öffnen/, 'Rückkehr zum Auslöser der Suche')
  assert.deepEqual(await unnamed(), [], 'unbenannte Elemente bei geöffneter Suche')

  // Einstellung über die Suche öffnen: Fokus landet auf der passenden Registerkarte.
  await helpButton.focus()
  await page.keyboard.press('Control+k')
  await finder.waitFor()
  await page.keyboard.type('schriftgröße')
  await page.locator('#finderRows [role=option]').first().waitFor()
  await page.keyboard.press('Enter')
  await title('Einstellungen')
  await page.locator('.setBody h2').getByText('Erscheinungsbild', { exact: true }).waitFor()
  assert.equal((await active()).id, 'set-look')
  const tabs = await axNodes()
  const tablist = tabs.find((n) => n.role?.value === 'tablist')
  assert.equal(tablist?.name?.value, 'Einstellungen')
  assert.equal((await axNames('tab')).length, 10)
  assert.ok((await axNames('tabpanel')).length >= 1)

  // ---------- 3. Texteingaben lösen keine Befehle aus ----------
  await page.getByRole('button', { name: 'Neuer Auftrag', exact: true }).first().click()
  await title('Neuer Auftrag')
  const prompt = page.locator('.bench textarea').first()
  await prompt.click()
  const typed = 'Bitte kürzen: b j k n d l a c f p x w s e, 1 2 3 und Größe'
  await page.keyboard.type(typed)
  assert.equal(await prompt.inputValue(), typed)
  await title('Neuer Auftrag')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await page.keyboard.press('Control+a')
  await page.keyboard.type('neu')
  assert.equal(await prompt.inputValue(), 'neu')
  await page.keyboard.type(' Einstellungen Wissen Aufgaben')
  await title('Neuer Auftrag')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await prompt.fill('')

  // ---------- 4. Größen, Farben, Fokus, Schrift und Bewegung ----------
  for (const [w, h] of [
    [930, 660],
    [1440, 900],
  ]) {
    await size(w, h)
    await page.waitForTimeout(250)
    await page.keyboard.press('Control+,')
    await title('Einstellungen')
    for (const name of ['Allgemein', 'Erscheinungsbild', 'Tastenkombinationen']) {
      await page.getByRole('tab', { name, exact: true }).click()
      await page.waitForTimeout(150)
      assert.deepEqual(await layoutProblems(), [], name + ' bei ' + w + '×' + h)
    }
    await page.getByRole('tab', { name: 'Allgemein', exact: true }).click()
    assert.deepEqual(await outlineGaps(14), [], 'sichtbarer Fokus bei ' + w + '×' + h)
    const dark = await contrast(['.setNav', '.setBody'])
    assert.ok(dark.checked >= 15, 'geprüfte Texte dunkel: ' + dark.checked)
    assert.deepEqual(dark.low, [], 'Kontrast dunkel bei ' + w + '×' + h)
    await page.keyboard.press('F1')
    await help.waitFor()
    assert.deepEqual(await layoutProblems(), [], 'Hilfe bei ' + w + '×' + h)
    const helpContrast = await contrast(['dialog.help'])
    assert.ok(helpContrast.checked >= 5)
    assert.deepEqual(helpContrast.low, [], 'Kontrast der Hilfe bei ' + w + '×' + h)
    await page.keyboard.press('Escape')
    await help.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.help'))
    await page.keyboard.press('Control+k')
    await finder.waitFor()
    await page.keyboard.type('kontakt')
    await page.getByRole('option', { name: /kontakt\.ts/ }).waitFor()
    assert.deepEqual(await layoutProblems(), [], 'Suche bei ' + w + '×' + h)
    const findContrast = await contrast(['dialog.finder[open]'])
    assert.ok(findContrast.checked >= 5)
    assert.deepEqual(findContrast.low, [], 'Kontrast der Suche bei ' + w + '×' + h)
    await page.keyboard.press('Escape')
    await finder.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.finder'))

    // Hell und Dunkel wechseln die Fläche und bleiben lesbar.
    const shell = () => page.evaluate(() => getComputedStyle(document.querySelector('.shell')).backgroundColor)
    const darkBg = await shell()
    await page.getByRole('button', { name: 'Darstellung wechseln' }).click()
    await page.waitForFunction((c) => getComputedStyle(document.querySelector('.shell')).backgroundColor !== c, darkBg)
    const light = await contrast(['.setNav', '.setBody'])
    assert.ok(light.checked >= 15)
    assert.deepEqual(light.low, [], 'Kontrast hell bei ' + w + '×' + h)
    await page.getByRole('button', { name: 'Darstellung wechseln' }).click()
    await page.waitForFunction((c) => getComputedStyle(document.querySelector('.shell')).backgroundColor === c, darkBg)
  }

  // Große Schrift im kleinsten Fenster.
  await size(930, 660)
  await page.waitForTimeout(250)
  await page.getByRole('tab', { name: 'Erscheinungsbild', exact: true }).click()
  const small = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.setNav button')).fontSize))
  await page.getByLabel('Schriftgröße').selectOption('140')
  await page.waitForTimeout(250)
  const large = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.setNav button')).fontSize))
  assert.ok(Math.abs(large / small - 1.4) < 0.02)
  assert.deepEqual(await layoutProblems(), [], 'Einstellungen mit 140 % bei 930×660')
  await page.keyboard.press('F1')
  await help.waitFor()
  assert.deepEqual(await layoutProblems(), [], 'Hilfe mit 140 % bei 930×660')
  await page.keyboard.press('Escape')
  await help.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.help'))
  await page.keyboard.press('Control+k')
  await finder.waitFor()
  await page.keyboard.type('kontakt')
  await page.getByRole('option', { name: /kontakt\.ts/ }).waitFor()
  assert.deepEqual(await layoutProblems(), [], 'Suche mit 140 % bei 930×660')
  await page.keyboard.press('Escape')
  await finder.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.finder'))
  await page.getByLabel('Schriftgröße').selectOption('100')
  await page.waitForTimeout(250)

  // Reduzierte Bewegung nur in der Seite emuliert, keine Systemeinstellung geändert.
  const motion = () =>
    page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('.setNav button'))
      return [parseFloat(s.transitionDuration), parseFloat(s.animationDuration)]
    })
  const still = async (label) => {
    const [transition, animation] = await motion()
    assert.ok(transition <= 0.00002 && animation <= 0.00002, label + ': ' + transition + ' / ' + animation)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(200)
  await still('Bewegung bei prefers-reduced-motion')
  await page.emulateMedia({ reducedMotion: null })
  await page.waitForTimeout(200)
  assert.ok((await motion())[0] > 0.05, 'Bewegung wieder aktiv')
  await page.getByRole('checkbox', { name: /Animationen ausschalten/ }).check()
  await still('Bewegung bei Einstellung der App')
  await page.getByRole('checkbox', { name: /Animationen ausschalten/ }).uncheck()
  await page.getByLabel('Schriftgröße').selectOption('100')

  // ---------- 5. Accessibility Tree der Schaltflächen ----------
  const buttons = await axNames('button')
  for (const name of [
    'Seitenleiste',
    'Verbindungen prüfen',
    'Notstopp',
    'Hilfe zu dieser Ansicht · F1',
    'Darstellung wechseln',
  ])
    assert.ok(buttons.some((n) => n.startsWith(name)), 'Schaltfläche im Baum: ' + name)
  assert.ok(buttons.some((n) => /^Suchen und öffnen · (Strg\+K|Cmd\+K)$/.test(n)))
  assert.deepEqual(await unnamed(), [], 'keine unbenannten Schaltflächen oder Felder')

  // ---------- 6. Mac-Plattform emuliert: Anzeige und Wirkung ----------
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' })
  })
  await page.reload()
  await page.locator('header').waitFor()
  cdp = undefined
  assert.equal(await page.evaluate(() => navigator.platform), 'MacIntel')
  // Anzeigen nennen Command.
  assert.match(await page.getByTitle(/^Einstellungen/).first().getAttribute('title'), /Cmd\+,$/)
  assert.match(await page.getByTitle(/^Suchen und öffnen/).first().getAttribute('title'), /Cmd\+K$/)
  assert.match(await page.getByTitle(/^Hilfe zu dieser Ansicht/).first().getAttribute('title'), /F1$/)
  assert.match(await page.getByTitle(/^Alle Aufträge/).first().getAttribute('title'), /Strg\/Cmd\+Umschalt\+X/)
  await page.keyboard.press('Meta+,')
  await title('Einstellungen')
  await page.locator('.setBody h2').getByText('Allgemein', { exact: true }).waitFor()
  assert.equal((await active()).id, 'set-general')
  await page.getByRole('tab', { name: 'Tastenkombinationen', exact: true }).click()
  const macRows = await keyRows()
  for (const [label, value] of Object.entries({
    'Suchen und öffnen': 'Cmd+K',
    Einstellungen: 'Cmd+,',
    'Hilfe und Tastenkombinationen': 'F1',
    'Neuer Auftrag': 'Cmd+N',
    Arbeitsoberfläche: 'Cmd+Umschalt+D',
    Leitstand: 'Cmd+Umschalt+L',
    Aufgaben: 'Cmd+Umschalt+A',
    Chats: 'Cmd+Umschalt+C',
    Ergebnisse: 'Cmd+Umschalt+F',
    Wissen: 'Cmd+Umschalt+B',
    Projekte: 'Cmd+Umschalt+P',
    'Navigation ein- oder ausblenden': 'Cmd+B',
    'Unteren Bereich ein- oder ausblenden': 'Cmd+J',
    'Zum nächsten Bereich, mit Umschalt zurück': 'F6',
    'Nächster Tab': 'Cmd+Bild ab',
    'Vorheriger Tab': 'Cmd+Bild auf',
    'Tab schließen': 'Cmd+Umschalt+W',
    'Tab nach rechts teilen': 'Cmd+Umschalt+S',
    'Entscheidungen zeigen': 'Cmd+Umschalt+E',
    'Bereich 1 bis 6 wählen': 'Cmd+1 bis 6',
    Notstopp: 'Cmd+Umschalt+X',
  }))
    assert.equal(macRows[label], value, 'Mac-Anzeige ' + label)
  assert.doesNotMatch(JSON.stringify(macRows), /Strg/)
  assert.deepEqual(await unnamed(), [], 'unbenannte Elemente mit Mac-Plattform')

  // Dieselben Anzeigen wirken mit Command.
  const shownEverywhere = await axNames('button')
  assert.ok(shownEverywhere.includes('Suchen und öffnen · Cmd+K'))
  for (const [combo, name] of [
    ['Meta+Shift+B', 'Wissen'],
    ['Meta+Shift+A', 'Aufgaben'],
    ['Meta+Shift+C', 'Nachrichten'],
    ['Meta+Shift+F', 'Ergebnisse'],
    ['Meta+Shift+L', 'Leitstand'],
    ['Meta+Shift+D', 'Arbeitsoberfläche'],
  ]) {
    await page.keyboard.press(combo)
    await title(name)
  }
  await page.keyboard.press('Meta+n')
  await title('Neuer Auftrag')
  await page.locator('aside').waitFor()
  await page.keyboard.press('Meta+b')
  await page.locator('aside').waitFor({ state: 'detached' })
  await page.keyboard.press('Meta+b')
  await page.locator('aside').waitFor()
  await page.keyboard.press('Meta+k')
  await finder.waitFor()
  await page.keyboard.press('Escape')
  await finder.waitFor({ state: 'detached' })
  await page.waitForFunction(() => !document.querySelector('dialog.finder'))
  // Control löst auf der Mac-Plattform keine dieser Tasten aus.
  await page.keyboard.press('Control+,')
  await page.keyboard.press('Control+k')
  await page.waitForTimeout(300)
  await title('Neuer Auftrag')
  assert.equal(await page.locator('dialog.finder[open]').count(), 0)
  // Notstopp: angezeigt als Cmd+Umschalt+X. Der Hauptprozess hört auf Command mit
  // Umschalt. Tastendrücke von Playwright erreichen before-input-event nicht, deshalb
  // geht die Taste über den Eingabekanal von Electron.
  await app.evaluate(({ BrowserWindow }) => {
    const contents = BrowserWindow.getAllWindows()[0].webContents
    for (const type of ['keyDown', 'keyUp'])
      contents.sendInputEvent({ type, keyCode: 'X', modifiers: ['meta', 'shift'] })
  })
  await page.getByText('Notstopp aktiv', { exact: true }).waitFor()
  assert.equal((await page.locator('.emergency').innerText()).includes('Notstopp aktiv'), true)
  assert.deepEqual(errors, [])
  console.log('Mac-Bedienung OK · Plattform der Sitzung:', platform)
} finally {
  await app.close()
}
