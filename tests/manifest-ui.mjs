// J10: Projektmanifest in der Oberfläche – Export mit Vorschau, Import mit Vergleich und Bestätigung.
import { _electron } from 'playwright'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

const profile = mkdtempSync(join(tmpdir(), 'nexus-manifest-ui-'))
const first = join(profile, 'erstes-projekt')
const second = join(profile, 'zweites-projekt')
const third = join(profile, 'drittes-projekt')
for (const dir of [first, second, third]) {
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(join(dir, 'src', 'demo.ts'), 'export const demo = 1\n')
  writeFileSync(join(dir, 'README.md'), '# Demo\n')
  writeFileSync(join(dir, '.env'), 'TARNSECRET=1\n')
}
writeFileSync(join(first, 'src', 'extra.ts'), 'nur im ersten Projekt\n')
writeFileSync(join(second, 'extra.txt'), 'nur auf dem zweiten Rechner\n')
writeFileSync(join(third, 'extra.txt'), 'nur auf dem dritten Rechner\n')
const executablePath = process.argv[2] ? resolve(process.argv[2]) : undefined
let app
try {
  app = await _electron.launch({
    executablePath,
    args: [
      ...(executablePath ? [] : ['tests/project-host.cjs']),
      '--smoke',
      '--user-data-dir=' + profile,
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
    timeout: 35000,
  })
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
    dialog.showMessageBoxSync = () => 1
  }, first)
  const page = await app.firstWindow()
  page.setDefaultTimeout(18000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const pane = page.locator('.workspace .manifest')

  await click('Projekte')
  await click('Ordner öffnen')
  await click('Manifest')
  await pane.getByText('Stabile Kennung: Noch keine Kennung', { exact: true }).waitFor()
  await pane.getByText('Kein Manifest im Projektordner.', { exact: true }).waitFor()

  // Export: erst vollständige Vorschau, Schreiben nur mit Schreibfreigabe und Bestätigung.
  await page.getByLabel('Projektname').fill('Geteilt')
  await click('Export prüfen')
  const previewBox = page.getByLabel('Manifest-Vorschau')
  await previewBox.waitFor()
  const shown = await previewBox.textContent()
  const manifest = JSON.parse(shown)
  assert.equal(manifest.format, 'nexus-project')
  assert.equal(manifest.version, 1)
  assert.equal(manifest.name, 'Geteilt')
  assert.match(manifest.id, /^[0-9a-f-]{36}$/)
  assert.deepEqual(manifest.paths, ['README.md', 'src/demo.ts', 'src/extra.ts'])
  assert.ok(!shown.includes(first), 'absoluter Pfad im Export')
  assert.ok(!shown.includes('TARNSECRET'), 'Geheimnis im Export')
  assert.ok(!shown.includes('.env'), 'sensibler Name im Export')
  assert.ok(!/"(?:rights|policy|accounts|root)"/.test(shown), 'Rechte oder lokale Felder im Export')
  assert.equal(existsSync(join(first, 'nexus.project.json')), false)
  const writeButton = page.getByRole('button', { name: 'Manifest schreiben', exact: true })
  assert.ok(await writeButton.isDisabled())
  await pane.getByLabel('Schreiben bestätigen').check()
  assert.ok(await writeButton.isDisabled(), 'Schreiben ohne Schreibfreigabe möglich')
  await click('Bearbeiten erlauben')
  await page.getByRole('button', { name: 'Sperren', exact: true }).waitFor()
  await writeButton.click()
  await pane.getByText('Manifest geschrieben · Kennung ' + manifest.id, { exact: true }).waitFor()
  await pane.getByText('Stabile Kennung: ' + manifest.id, { exact: true }).waitFor()
  const writtenText = readFileSync(join(first, 'nexus.project.json'), 'utf8')
  assert.equal(writtenText.trim(), shown.trim())
  await pane.getByText('Kennung ist bereits übernommen.', { exact: true }).waitFor()

  // Zweiter Rechner: kopierter Ordner mit Manifest. Öffnen und Vorschau ändern nichts;
  // dieselbe Kennung im selben Profil wird als doppelt erkannt und nicht übernommen.
  writeFileSync(join(second, 'nexus.project.json'), writtenText)
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
  }, second)
  await click('Ordner öffnen')
  await pane.getByText('Stabile Kennung: Noch keine Kennung', { exact: true }).waitFor()
  await pane
    .getByText('Manifest im Projektordner gefunden. Lesen und Vergleichen ändert nichts.', {
      exact: true,
    })
    .waitFor()
  await pane.getByText('Geteilt · ' + manifest.id, { exact: true }).waitFor()
  await pane.getByText('Zusätzlich im Projekt: extra.txt', { exact: true }).waitFor()
  await pane
    .getByText('Kennung ist bereits einem anderen Projekt zugeordnet.', { exact: true })
    .waitFor()
  assert.equal(
    await page.getByRole('button', { name: 'Kennung übernehmen', exact: true }).count(),
    0,
  )
  assert.equal(readFileSync(join(second, 'nexus.project.json'), 'utf8'), writtenText)
  assert.deepEqual(readdirSync(second).sort(), [
    '.env',
    'README.md',
    'extra.txt',
    'nexus.project.json',
    'src',
  ])

  // Dritter Ordner ohne Manifest: Import aus Eingabe mit Unterschied und Bestätigung.
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialogSync = () => [dir]
  }, third)
  await click('Ordner öffnen')
  await pane.getByText('Stabile Kennung: Noch keine Kennung', { exact: true }).waitFor()
  await pane.getByText('Kein Manifest im Projektordner.', { exact: true }).waitFor()
  const fresh = {
    format: 'nexus-project',
    version: 1,
    id: randomUUID(),
    name: 'Aus Text',
    paths: ['README.md', 'src/demo.ts'],
  }
  await page.getByLabel('Manifest einfügen').fill(JSON.stringify(fresh))
  await click('Eingabe prüfen')
  await pane.getByText('Aus Text · ' + fresh.id, { exact: true }).waitFor()
  await pane.getByText('Zusätzlich im Projekt: extra.txt', { exact: true }).waitFor()
  const importButton = page.getByRole('button', { name: 'Kennung übernehmen', exact: true })
  assert.ok(await importButton.isDisabled())
  assert.equal(existsSync(join(third, 'nexus.project.json')), false)
  await pane.getByLabel('Übernahme bestätigen').check()
  await importButton.click()
  await pane.getByText('Kennung übernommen · ' + fresh.id, { exact: true }).waitFor()
  await pane.getByText('Stabile Kennung: ' + fresh.id, { exact: true }).waitFor()
  // Textimport bindet nur die Kennung und schreibt keine Dateien.
  assert.equal(existsSync(join(third, 'nexus.project.json')), false)
  assert.equal(readFileSync(join(third, 'src', 'demo.ts'), 'utf8'), 'export const demo = 1\n')
  assert.equal(readFileSync(join(third, 'extra.txt'), 'utf8'), 'nur auf dem dritten Rechner\n')

  const states = await page.evaluate(async () => {
    const list = await window.nexus.projects()
    return Promise.all(
      list.map(async (project) => ({
        id: project.id,
        root: project.root,
        status: await window.nexus.manifestStatus(project.id),
      })),
    )
  })
  const byName = (name) => states.find((item) => item.root.endsWith(name))
  const firstState = byName('erstes-projekt')
  const secondState = byName('zweites-projekt')
  const thirdState = byName('drittes-projekt')
  assert.ok(firstState && secondState && thirdState)
  assert.equal(firstState.status.stableId, manifest.id)
  assert.equal(secondState.status.stableId, null)
  assert.equal(secondState.status.manifestFile, true)
  assert.equal(thirdState.status.stableId, fresh.id)
  assert.equal(thirdState.status.manifestFile, false)

  // Feindliche Aufrufe: unbekannte Felder, Rechteausweitung, Ausbrüche, Größe, falsche Referenz.
  const attempts = await page.evaluate(
    async ({ firstId, secondId, thirdId, manifest, fresh, writtenText }) => {
      const call = async (fn) => {
        try {
          await fn()
          return ''
        } catch (e) {
          return e.message
        }
      }
      return {
        extraPreview: await call(() =>
          window.nexus.manifestExportPreview({
            id: secondId,
            name: 'X',
            rights: { filesEdit: 'allow' },
          }),
        ),
        writeLocked: await call(() =>
          window.nexus.manifestExport({
            id: secondId,
            reference: '00000000-0000-4000-8000-000000000000',
          }),
        ),
        rights: await call(() =>
          window.nexus.manifestImportPreview({
            id: secondId,
            text: JSON.stringify({ ...fresh, rights: { filesEdit: 'allow' } }),
          }),
        ),
        traversal: await call(() =>
          window.nexus.manifestImportPreview({
            id: secondId,
            text: JSON.stringify({ ...fresh, id: crypto.randomUUID(), paths: ['../fremd.txt'] }),
          }),
        ),
        absolute: await call(() =>
          window.nexus.manifestImportPreview({
            id: secondId,
            text: JSON.stringify({
              ...fresh,
              id: crypto.randomUUID(),
              paths: ['/etc/passwd'],
            }),
          }),
        ),
        tooLarge: await call(() =>
          window.nexus.manifestImportPreview({ id: secondId, text: ' '.repeat(70 * 1024) }),
        ),
        newer: await call(() =>
          window.nexus.manifestImportPreview({
            id: secondId,
            text: JSON.stringify({ ...fresh, version: 2 }),
          }),
        ),
        wrongRef: await call(() =>
          window.nexus.manifestImport({
            id: secondId,
            reference: '00000000-0000-4000-8000-000000000000',
          }),
        ),
        extraInput: await call(() =>
          window.nexus.manifestImportPreview({ id: secondId, text: writtenText, extra: true }),
        ),
        wrongProject: await window.nexus
          .manifestImportPreview({ id: thirdId, text: writtenText })
          .then(
            (p) => (p.conflict && p.duplicate ? 'konflikt' : 'unerwartet'),
            () => 'abgewiesen',
          ),
        wrongId: await call(() => window.nexus.manifestExportPreview({ id: firstId, name: '   ' })),
      }
    },
    {
      firstId: firstState.id,
      secondId: secondState.id,
      thirdId: thirdState.id,
      manifest,
      fresh,
      writtenText,
    },
  )
  assert.match(attempts.extraPreview, /Ungültige Eingabe/)
  assert.match(attempts.writeLocked, /schreibgeschützt/)
  assert.match(attempts.rights, /Unbekanntes Feld "rights"/)
  assert.match(attempts.traversal, /Ungültiger Projektpfad|Ungültiges Manifest/)
  assert.match(attempts.absolute, /Ungültiger Projektpfad|Ungültiges Manifest/)
  assert.match(attempts.tooLarge, /zu groß/)
  assert.match(attempts.newer, /neueren NEXUS-Version/)
  assert.match(attempts.wrongRef, /Vorschau abgelaufen/)
  assert.match(attempts.extraInput, /Ungültige Eingabe/)
  // Ein Preview mit fremder Kennung zeigt Konflikt und Duplikat an und ändert nichts.
  assert.ok(['konflikt', 'abgewiesen'].includes(attempts.wrongProject))
  assert.match(attempts.wrongId, /Ungültige Eingabe/)

  const after = await page.evaluate(async () => {
    const list = await window.nexus.projects()
    return Promise.all(
      list.map(async (project) => ({
        root: project.root,
        status: await window.nexus.manifestStatus(project.id),
      })),
    )
  })
  assert.equal(after.find((item) => item.root.endsWith('zweites-projekt')).status.stableId, null)
  assert.equal(
    after.find((item) => item.root.endsWith('drittes-projekt')).status.stableId,
    fresh.id,
  )
  assert.equal(readFileSync(join(second, 'nexus.project.json'), 'utf8'), writtenText)
  assert.equal(existsSync(join(third, 'nexus.project.json')), false)
  console.log(
    'Projektmanifest: Exportvorschau, Schreibfreigabe, Importvergleich, Bestätigung, Duplikat und Feindfälle OK',
  )
} finally {
  await app?.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
