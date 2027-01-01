// Künstlicher Schlüssel, echter Schlüsselspeicher des Systems, keine Netz- oder Modellaufrufe.
import { _electron } from 'playwright'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const key = 'sk-proj-' + 'Test0'.repeat(8)
const profile = mkdtempSync(join(tmpdir(), 'nexus-secrets-ui-'))
const launch = () =>
  _electron.launch({
    args: ['tests/capabilities-host.cjs', '--smoke', '--user-data-dir=' + profile],
  })
/** Files of the profile that contain the key as UTF-8 or UTF-16. */
function leaks() {
  return readdirSync(profile, { recursive: true }).filter((name) => {
    const path = join(profile, String(name))
    if (!statSync(path).isFile()) return false
    let data
    try {
      data = readFileSync(path)
    } catch {
      return false // Locked by Chromium. Checked again after closing.
    }
    return data.includes('Test0Test0') || data.includes(Buffer.from('Test0Test0', 'utf16le'))
  })
}
async function open(app) {
  const page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  await page.setViewportSize({ width: 930, height: 660 })
  await page.getByRole('button', { name: 'Verbindungen', exact: true }).click()
  return { page, box: page.getByRole('group', { name: 'API-Schlüssel' }) }
}
/** Never touches the real clipboard. */
const prepare = (app, text, answer) =>
  app.evaluate(
    ({ clipboard, dialog }, { text, answer }) => {
      globalThis.copied = text
      globalThis.asked = []
      clipboard.readText = async () => globalThis.copied
      clipboard.clear = () => (globalThis.copied = '')
      dialog.showMessageBoxSync = (_win, options) => {
        globalThis.asked.push(options.message + ' ' + options.detail)
        return answer
      }
    },
    { text, answer },
  )
const seen = (app) => app.evaluate(() => ({ copied: globalThis.copied, asked: globalThis.asked }))

let app = await launch()
try {
  let { page, box } = await open(app)
  const save = 'OpenAI API aus Zwischenablage übernehmen'
  const click = (name) => box.getByRole('button', { name, exact: true }).click()

  await prepare(app, 'kein Schlüssel', 1)
  await click(save)
  await box
    .getByRole('alert')
    .getByText(/kein Schlüssel für OpenAI API/)
    .waitFor()
  assert.deepEqual((await seen(app)).asked, [])

  await prepare(app, key, 0)
  await click(save)
  await box.getByRole('alert').waitFor({ state: 'detached' })
  assert.equal(await box.getByText('Kein Schlüssel', { exact: true }).count(), 2)
  assert.equal((await seen(app)).copied, key)

  await prepare(app, key + '\n', 1)
  await click(save)
  await box.getByText(/^Hinterlegt/).waitFor()
  const { copied, asked } = await seen(app)
  assert.equal(copied, '')
  assert.ok(asked[0].includes('endet auf ' + key.slice(-4)) && !asked[0].includes(key))
  assert.ok(!(await page.content()).includes('Test0'))
  const states = await page.evaluate(() => window.nexus.secretStates())
  assert.deepEqual(Object.keys(states[0]).sort(), ['saved', 'slot', 'state'])
  assert.ok(await box.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await box.scrollIntoViewIfNeeded()
  if (process.env.NEXUS_PREVIEW) await page.screenshot({ path: process.env.NEXUS_PREVIEW })
  assert.deepEqual(leaks(), [])
  await app.close()
  assert.deepEqual(leaks(), [])

  // After a restart the system store still opens the file.
  app = await launch()
  ;({ page, box } = await open(app))
  await box.getByText(/^Hinterlegt/).waitFor()
  const [file] = readdirSync(join(profile, 'secrets'))
  const stored = await app.evaluate(
    async ({ safeStorage }, data) =>
      (await safeStorage.decryptStringAsync(Buffer.from(data, 'base64'))).result,
    readFileSync(join(profile, 'secrets', file)).toString('base64'),
  )
  assert.equal(JSON.parse(stored).key, key)

  // A key inside a note stops the export and does not reach the error text.
  const message = await page.evaluate(async (body) => {
    const note = await window.nexus.editNote({ type: 'save', form: { title: 'Test', body } })
    const text = await window.nexus
      .exportNotes([{ id: note.id, version: note.version }])
      .catch((e) => String(e))
    await window.nexus.editNote({ type: 'delete', base: { id: note.id, version: note.version } })
    return text
  }, key)
  assert.match(message, /Zugangsschlüssel/)
  assert.ok(!message.includes('Test0'))

  await app.evaluate(({ safeStorage }) => {
    safeStorage.isAsyncEncryptionAvailable = async () => false
  })
  await page.getByRole('button', { name: 'Verbindungen', exact: true }).click()
  await page.getByRole('button', { name: 'Verbindungen', exact: true }).click()
  await box.getByText('Schlüsselspeicher gesperrt').first().waitFor()
  assert.ok(await box.getByRole('button', { name: save, exact: true }).isDisabled())
  await prepare(app, key, 1)
  await assert.rejects(
    page.evaluate(() => window.nexus.saveSecret('openai')),
    /gesperrt/,
  )
  await click('OpenAI API entfernen')
  await box.getByRole('button', { name: 'OpenAI API entfernen' }).waitFor({ state: 'detached' })
  assert.deepEqual(readdirSync(join(profile, 'secrets')), [])
  console.log('M04 UI OK')
} finally {
  await app.close().catch(() => {})
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
