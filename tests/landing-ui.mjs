import { _electron } from 'playwright'
import { History } from '../dist/core/history.js'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const profile = await mkdtemp(join(tmpdir(), 'nexus-start-'))
const db = new History(join(profile, 'nexus.sqlite'))
const demo = await mkdtemp(join(tmpdir(), 'nexus-projects-'))
for (const name of ['Atlas', 'Orion']) {
  await mkdir(join(demo, name))
  db.projects.add(join(demo, name))
}
db.close()
const app = await _electron.launch({
  args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
  env: { ...process.env, NEXUS_USER_DATA: profile },
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(7000)
  const landing = page.locator('.landing')
  await landing.waitFor()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const motion = () =>
    landing.locator('.binaryGlobe,.orbitStar.near').evaluateAll((nodes) =>
      nodes.map((el) => {
        const style = getComputedStyle(el)
        return style.transform + style.offsetDistance
      }),
    )
  const before = await motion()
  await page.waitForTimeout(300)
  assert((await motion()).every((v, i) => v !== before[i]))
  await landing.getByLabel('Animation pausieren').click()
  await landing.locator('[data-paused=true]').waitFor()
  await landing.locator('.planet').evaluate(async (el) => {
    await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.ready))
  })
  const still = await motion()
  await page.waitForTimeout(200)
  assert.deepEqual(await motion(), still)
  await landing.getByLabel('Animation fortsetzen').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert(await landing.locator('.orbitToggle').isHidden())
  assert(
    await landing.locator('.binaryGlobe,.orbitStar').evaluateAll((nodes) =>
      nodes.every((el) =>
        getComputedStyle(el)
          .animationName.split(',')
          .every((s) => s.trim() === 'none'),
      ),
    ),
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await landing.getByText('Orion', { exact: true }).waitFor()

  for (const width of [930, 1380]) {
    await page.setViewportSize({ width, height: 760 })
    assert(await landing.evaluate((x) => x.scrollWidth <= x.clientWidth))
    if (process.env.N05_SHOT) await page.screenshot({ path: 'landing' + width + '.png' })
  }
  assert.equal(await page.evaluate(() => window.nexus.restartApp()), false)
  await assert.rejects(page.evaluate(() => window.nexus.releasePage('file:///test')))
  await landing.getByText('Atlas', { exact: true }).click()
  await page
    .locator('select[aria-label="Projektordner"] option:checked')
    .waitFor({ state: 'attached' })
  assert.match(
    await page.locator('select[aria-label="Projektordner"] option:checked').innerText(),
    /Atlas$/,
  )
  await page.keyboard.press('Escape')
  await landing.locator('select').selectOption('dev')
  await landing.getByText(/Nur für Tests/).waitFor()
  await landing.getByText('Auftrag erstellen').click()
  await page.locator('.bench .composer textarea').fill('Entwurf')
  await page.locator('aside').getByText('Startseite', { exact: true }).click()
  await landing.getByText('Entwurf fortsetzen').click()
  assert.equal(await page.locator('.bench .composer textarea').inputValue(), 'Entwurf')
} finally {
  await app.close()
}
