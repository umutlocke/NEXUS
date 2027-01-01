import { afterEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { Manifests } from '../core/manifest'
import {
  manifestFile,
  manifestFormat,
  manifestLimit,
  manifestText,
  manifestVersion,
  parseManifest,
} from '../shared/manifest'

const dirs: string[] = []
const databases: History[] = []
function temp(prefix = 'nexus-manifest-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}
function memory() {
  const history = new History(':memory:')
  databases.push(history)
  return history
}
function add(history: History, root: string) {
  return history.projects.add(root)[0].id
}
function valid(overrides: Record<string, unknown> = {}) {
  return {
    format: manifestFormat,
    version: manifestVersion,
    id: randomUUID(),
    name: 'Geteilt',
    paths: ['src/a.ts'],
    ...overrides,
  }
}
function sample(root: string) {
  mkdirSync(join(root, 'src'), { recursive: true })
  writeFileSync(join(root, 'src', 'app.ts'), 'export const a = 1\n')
  writeFileSync(join(root, 'README.md'), '# Projekt\n')
  writeFileSync(join(root, 'notiz.txt'), 'Pfad: ' + root + '\n')
}
afterEach(() => {
  for (const history of databases.splice(0)) {
    try {
      history.close()
    } catch {}
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
})

it('Rundlauf auf zwei temporären Pfaden ergibt dasselbe Projekt', () => {
  const first = join(temp(), 'rechner-a')
  const second = join(temp(), 'rechner-b')
  for (const root of [first, second]) {
    sample(root)
    // Geheimnisse und lokale Angaben dürfen nie im Export erscheinen.
    writeFileSync(join(root, '.env'), 'TARNSECRET=1\n')
    writeFileSync(join(root, 'zugang.key'), 'TARNSECRET-KEY\n')
    mkdirSync(join(root, 'secrets'))
    writeFileSync(join(root, 'secrets', 'token.txt'), 'TARNSECRET-TOKEN\n')
    writeFileSync(join(root, 'notiz.txt'), 'TARNSECRET-NOTIZ\n' + root + '\n')
  }
  const left = memory()
  const right = memory()
  const a = add(left, first)
  const b = add(right, second)
  const manifestsA = new Manifests(left.projects)
  const manifestsB = new Manifests(right.projects)

  const preview = manifestsA.exportPreview({ id: a, name: 'Geteilt' })
  expect(preview.manifest).toMatchObject({
    format: manifestFormat,
    version: manifestVersion,
    name: 'Geteilt',
  })
  expect(preview.manifest.paths).toEqual(['README.md', 'notiz.txt', 'src/app.ts'])
  expect(preview.target).toBe(manifestFile)
  expect(preview.text).toBe(manifestText(preview.manifest))
  expect(preview.text).not.toContain(first)
  expect(preview.text).not.toContain('TARNSECRET')
  expect(preview.text).not.toContain('.env')
  expect(preview.text).not.toContain('zugang.key')
  expect(preview.text).not.toContain('secrets/token.txt')
  expect(preview.text).not.toMatch(/"(?:rights|policy|accounts|permissions|root)"/)
  expect(parseManifest(preview.text)).toEqual(preview.manifest)

  // Vorschau allein ändert weder Datei noch Kennung.
  expect(existsSync(join(first, manifestFile))).toBe(false)
  expect(left.projects.stable(a)).toBeNull()
  expect(() => manifestsA.exportApply({ id: a, reference: preview.reference })).toThrow(
    /schreibgeschützt/,
  )
  expect(existsSync(join(first, manifestFile))).toBe(false)
  left.projects.permit(a, () => true)

  const written = manifestsA.exportApply({ id: a, reference: preview.reference })
  expect(written.stableId).toBe(preview.manifest.id)
  expect(written.previousStableId).toBeNull()
  expect(left.projects.stable(a)).toBe(preview.manifest.id)
  expect(readFileSync(join(first, manifestFile), 'utf8')).toBe(preview.text)

  // Zweiter Rechner: Datei liegt im kopierten Ordner, Öffnen und Vorschau ändern nichts.
  writeFileSync(join(second, manifestFile), preview.text)
  expect(manifestsB.status(b)).toEqual({ stableId: null, manifestFile: true })
  const imported = manifestsB.importPreview({ id: b })
  expect(imported.source).toBe('file')
  expect(imported.manifest).toEqual(preview.manifest)
  expect(imported.differences).toEqual({
    missing: [],
    extra: [],
    common: 3,
    manifest: 3,
    local: 3,
  })
  expect(imported.bound).toBe(false)
  expect(imported.conflict).toBe(false)
  expect(imported.duplicate).toBe(false)
  expect(right.projects.stable(b)).toBeNull()
  expect(readFileSync(join(second, manifestFile), 'utf8')).toBe(preview.text)

  const applied = manifestsB.importApply({ id: b, reference: imported.reference })
  expect(applied.stableId).toBe(preview.manifest.id)
  expect(right.projects.stable(b)).toBe(preview.manifest.id)
  const again = manifestsB.exportPreview({ id: b })
  expect(again.manifest.id).toBe(preview.manifest.id)
  expect(again.manifest.name).toBe('Geteilt')
  expect(again.text).toBe(preview.text)
  expect(again.stableId).toBe(preview.manifest.id)
  expect(again.changed).toBe(false)
})

it('weist defektes JSON, zu große Dateien, Ausbrüche, absolute Pfade und Verknüpfungen ab', () => {
  expect(() => parseManifest('{')).toThrow(/kein gültiges JSON/)
  expect(() => parseManifest('[]')).toThrow(/Objekt erwartet/)
  expect(() => parseManifest('null')).toThrow(/Objekt erwartet/)
  expect(() => parseManifest(JSON.stringify(valid()) + ' '.repeat(manifestLimit))).toThrow(
    /zu groß/,
  )
  expect(() => parseManifest(JSON.stringify({ ...valid(), format: 'anderes' }))).toThrow(
    /Unbekanntes Manifestformat/,
  )
  expect(() => parseManifest(JSON.stringify(valid({ version: manifestVersion + 1 })))).toThrow(
    /neueren NEXUS-Version/,
  )
  expect(() => parseManifest(JSON.stringify(valid({ version: 0 })))).toThrow(
    /Ungültige Manifest-Version/,
  )
  expect(() => parseManifest(JSON.stringify(valid({ version: '1' })))).toThrow(
    /Ungültige Manifest-Version/,
  )
  expect(() =>
    parseManifest(JSON.stringify({ ...valid(), rights: { filesEdit: 'allow' } })),
  ).toThrow(/Unbekanntes Feld "rights"/)
  expect(() => parseManifest(JSON.stringify({ ...valid(), policy: { online: 'allow' } }))).toThrow(
    /Unbekanntes Feld "policy"/,
  )
  expect(() => parseManifest(JSON.stringify({ ...valid(), accounts: [] }))).toThrow(
    /Unbekanntes Feld "accounts"/,
  )
  expect(() =>
    parseManifest(JSON.stringify({ ...valid(), version: manifestVersion + 1, future: 1 })),
  ).toThrow(/neueren NEXUS-Version/)
  for (const name of ['', 'x'.repeat(81), 'a\u202eb', 'a\u200bb', 'Zeile\nzwei', 'a\tb']) {
    expect(() => parseManifest(JSON.stringify(valid({ name })))).toThrow(/Ungültiges Manifest/)
  }
  for (const path of [
    '',
    '../geheim.txt',
    'a/../b',
    '..',
    '.',
    '/etc/passwd',
    'C:/Windows/x',
    'C:\\x',
    'a\\b',
    '\\\\server\\share\\x',
    '.env',
    'secrets/token.txt',
    'zugang.key',
    'id_rsa',
    'node_modules/a.js',
    'nexus.project.json',
    'a//b',
    'a/',
    'a:b',
  ]) {
    expect(() => parseManifest(JSON.stringify(valid({ paths: [path] }))), path).toThrow(
      /Ungültiger Projektpfad|Ungültiges Manifest/,
    )
  }
  expect(() => parseManifest(JSON.stringify(valid({ paths: ['a.txt', 'a.txt'] })))).toThrow(
    /Doppelte Pfade/,
  )
  expect(() => parseManifest(JSON.stringify(valid({ paths: 'a.txt' })))).toThrow(
    /Ungültiges Manifest/,
  )
  expect(() => parseManifest(JSON.stringify(valid({ id: 'keine-uuid' })))).toThrow(
    /Ungültiges Manifest/,
  )

  const root = temp()
  sample(root)
  const history = memory()
  const id = add(history, root)
  const manifests = new Manifests(history.projects)

  // Zu große Datei im Projektordner.
  writeFileSync(join(root, manifestFile), JSON.stringify(valid()) + ' '.repeat(manifestLimit))
  expect(() => manifests.importPreview({ id })).toThrow(/zu groß/)
  expect(manifests.status(id)).toEqual({ stableId: null, manifestFile: true })

  // Verknüpfung statt Datei: weder Lesen noch Exportieren folgt ihr.
  const outside = join(temp('nexus-aussen-'), 'fremd.json')
  writeFileSync(outside, JSON.stringify(valid()))
  rmSync(join(root, manifestFile))
  // Windows allows file links only with admin rights, a junction needs none.
  if (process.platform === 'win32')
    symlinkSync(join(outside, '..'), join(root, manifestFile), 'junction')
  else symlinkSync(outside, join(root, manifestFile))
  expect(() => manifests.importPreview({ id })).toThrow(/Verknüpfung/)
  expect(() => manifests.exportPreview({ id })).toThrow(/Verknüpfung/)
  expect(manifests.status(id).stableId).toBeNull()

  // Unbekannte Felder und Rechteausweitung über die Eingabe ändern nichts.
  rmSync(join(root, manifestFile))
  const attack = JSON.stringify({ ...valid(), rights: { filesEdit: 'allow' } })
  expect(() => manifests.importPreview({ id, text: attack })).toThrow(/Unbekanntes Feld "rights"/)
  expect(history.projects.stable(id)).toBeNull()
  expect(existsSync(join(root, manifestFile))).toBe(false)
  expect(() =>
    manifests.importPreview({ id, text: validText(valid({ paths: ['../x'] })) }),
  ).toThrow(/Ungültiger Projektpfad/)
})

function validText(value: unknown) {
  return JSON.stringify(value)
}

it('weist doppelte Kennungen und veraltete Bestätigungen ab', () => {
  const first = join(temp(), 'original')
  sample(first)
  const history = memory()
  const manifests = new Manifests(history.projects)
  const a = add(history, first)
  history.projects.permit(a, () => true)
  const preview = manifests.exportPreview({ id: a, name: 'Geteilt' })
  manifests.exportApply({ id: a, reference: preview.reference })
  const stable = preview.manifest.id

  // Kopie desselben Ordners im selben Profil: doppelte Kennung ist erkennbar und gesperrt.
  const copied = join(temp(), 'kopie')
  sample(copied)
  writeFileSync(join(copied, manifestFile), preview.text)
  const b = add(history, copied)
  const duplicate = manifests.importPreview({ id: b })
  expect(duplicate.duplicate).toBe(true)
  expect(duplicate.bound).toBe(false)
  expect(() => manifests.importApply({ id: b, reference: duplicate.reference })).toThrow(
    /bereits einem anderen Projekt zugeordnet/,
  )
  expect(history.projects.stable(b)).toBeNull()
  expect(() => history.projects.bindStable(b, stable)).toThrow(/bereits einem anderen Projekt/)
  expect(() => manifests.exportPreview({ id: b })).toThrow(/bereits einem anderen Projekt/)
  expect(() =>
    manifests.importPreview({ id: a, text: validText({ ...valid(), id: randomUUID() }) }),
  ).not.toThrow()
  // Dieselbe Kennung in Großbuchstaben bleibt dieselbe Kennung.
  const upper = validText({ ...valid(), id: stable.toUpperCase() })
  expect(manifests.importPreview({ id: b, text: upper }).duplicate).toBe(true)
  expect(manifests.importPreview({ id: a, text: upper }).bound).toBe(true)

  // Exportvorschau wird ungültig, sobald sich der Projektinhalt ändert.
  const newer = join(temp(), 'neuer')
  sample(newer)
  const c = add(history, newer)
  history.projects.permit(c, () => true)
  const stale = manifests.exportPreview({ id: c })
  writeFileSync(join(newer, 'dazu.txt'), 'neu\n')
  expect(() => manifests.exportApply({ id: c, reference: stale.reference })).toThrow(
    /seit der Vorschau geändert/,
  )
  expect(existsSync(join(newer, manifestFile))).toBe(false)
  expect(history.projects.stable(c)).toBeNull()

  // Exportvorschau wird ungültig, wenn die Manifestdatei zwischenzeitlich geändert wurde.
  const fresh = manifests.exportPreview({ id: c })
  writeFileSync(join(newer, manifestFile), JSON.stringify(valid()))
  expect(() => manifests.exportApply({ id: c, reference: fresh.reference })).toThrow(
    /zwischenzeitlich geändert/,
  )
  rmSync(join(newer, manifestFile))

  // Bestätigung ist an Projekt und Vorschau gebunden und nur einmal gültig.
  const one = manifests.exportPreview({ id: c })
  expect(() => manifests.exportApply({ id: a, reference: one.reference })).toThrow(
    /Vorschau abgelaufen/,
  )
  manifests.exportApply({ id: c, reference: one.reference })
  expect(() => manifests.exportApply({ id: c, reference: one.reference })).toThrow(
    /Vorschau abgelaufen/,
  )

  // Importvorschau einer Kopie mit fremder Kennung: Hinweis auf doppelte Kennung.
  const other = join(temp(), 'anderer')
  sample(other)
  writeFileSync(join(other, manifestFile), preview.text)
  const d = add(history, other)
  const dupFile = manifests.importPreview({ id: d })
  expect(dupFile.duplicate).toBe(true)
  expect(() => manifests.importApply({ id: d, reference: dupFile.reference })).toThrow(
    /bereits einem anderen Projekt zugeordnet/,
  )
  expect(history.projects.stable(d)).toBeNull()
  // Datei zwischen Vorschau und Bestätigung geändert.
  const filePreview = manifests.importPreview({ id: d })
  writeFileSync(join(other, manifestFile), manifestText({ ...preview.manifest, name: 'Geändert' }))
  expect(() => manifests.importApply({ id: d, reference: filePreview.reference })).toThrow(
    /zwischenzeitlich geändert/,
  )
  expect(history.projects.stable(d)).toBeNull()
  // Eigenes Manifest mit neuer Kennung wird übernommen; danach ist eine andere Kennung Konflikt.
  const own = { ...preview.manifest, id: randomUUID() }
  writeFileSync(join(other, manifestFile), manifestText(own))
  const ownPreview = manifests.importPreview({ id: d })
  expect(ownPreview.duplicate).toBe(false)
  expect(manifests.importApply({ id: d, reference: ownPreview.reference }).stableId).toBe(own.id)
  expect(history.projects.stable(d)).toBe(own.id)
  const conflict = manifests.importPreview({ id: d, text: preview.text })
  expect(conflict.conflict).toBe(true)
  expect(conflict.bound).toBe(false)
  expect(() => manifests.importApply({ id: d, reference: conflict.reference })).toThrow(
    /bereits eine andere Kennung/,
  )
  expect(history.projects.stable(d)).toBe(own.id)
  // Projektstand zwischen Vorschau und Bestätigung geändert: lokale Kennung gesetzt.
  const lateRoot = join(temp(), 'spaet')
  sample(lateRoot)
  writeFileSync(join(lateRoot, manifestFile), preview.text)
  const late = add(history, lateRoot)
  const latePreview = manifests.importPreview({
    id: late,
    text: manifestText({ ...own, id: randomUUID() }),
  })
  history.projects.bindStable(late, randomUUID())
  expect(() => manifests.importApply({ id: late, reference: latePreview.reference })).toThrow(
    /Projektstand hat sich geändert/,
  )
})

it('zeigt Unterschiede beim Import und ändert ohne Bestätigung nichts', () => {
  const root = temp()
  mkdirSync(join(root, 'src'))
  writeFileSync(join(root, 'a.txt'), 'lokal\n')
  writeFileSync(join(root, 'src', 'b.txt'), 'lokal b\n')
  const history = memory()
  const id = add(history, root)
  const manifests = new Manifests(history.projects)
  const manifest = valid({
    name: 'Fremd',
    paths: ['a.txt', 'src/b.txt', 'neu/c.txt'],
  })
  const text = manifestText(manifest)
  const preview = manifests.importPreview({ id, text })
  expect(preview.source).toBe('text')
  expect(preview.differences).toEqual({
    missing: ['neu/c.txt'],
    extra: [],
    common: 2,
    manifest: 3,
    local: 2,
  })
  expect(history.projects.stable(id)).toBeNull()
  expect(existsSync(join(root, 'neu', 'c.txt'))).toBe(false)
  expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('lokal\n')
  const applied = manifests.importApply({ id, reference: preview.reference })
  expect(applied).toMatchObject({ stableId: manifest.id, previousStableId: null, changed: true })
  expect(history.projects.stable(id)).toBe(manifest.id)
  // Importiert werden nur Kennung und Zuordnung, keine Dateien.
  expect(existsSync(join(root, 'neu', 'c.txt'))).toBe(false)
  expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('lokal\n')
  expect(readFileSync(join(root, 'src', 'b.txt'), 'utf8')).toBe('lokal b\n')

  // Zusätzliche lokale Datei erscheint als Unterschied.
  const second = temp()
  writeFileSync(join(second, 'a.txt'), 'lokal\n')
  mkdirSync(join(second, 'src'))
  writeFileSync(join(second, 'src', 'b.txt'), 'lokal b\n')
  writeFileSync(join(second, 'extra.txt'), 'nur hier\n')
  writeFileSync(join(second, manifestFile), text)
  const other = memory()
  const secondId = add(other, second)
  const otherManifests = new Manifests(other.projects)
  const diff = otherManifests.importPreview({ id: secondId })
  expect(diff.differences.extra).toEqual(['extra.txt'])
  expect(diff.differences.missing).toEqual(['neu/c.txt'])
  expect(diff.differences.common).toBe(2)
  expect(diff.changed).toBe(true)
})

it('ergänzt die Spalte für die stabile Kennung in bestehenden Profilen', () => {
  const dir = temp()
  const file = join(dir, 'alt.sqlite')
  const raw = new DatabaseSync(file)
  raw.exec(
    'CREATE TABLE projects(id TEXT PRIMARY KEY,root TEXT UNIQUE NOT NULL,identity TEXT NOT NULL)',
  )
  raw.close()
  const history = new History(file)
  databases.push(history)
  const root = join(dir, 'projekt')
  mkdirSync(root)
  writeFileSync(join(root, 'a.txt'), 'a\n')
  const id = add(history, root)
  expect(history.projects.stable(id)).toBeNull()
  const stable = randomUUID()
  history.projects.bindStable(id, stable)
  expect(history.projects.stable(id)).toBe(stable)
  expect(history.projects.stableOwner(stable)).toBe(id)
  expect(() => history.projects.bindStable(id, randomUUID())).toThrow(/bereits eine andere Kennung/)
})

it('lehnt Projekte mit mehr als 2000 Dateien ab, statt eine unvollständige Liste zu schreiben', () => {
  const root = temp()
  for (let i = 0; i <= 2000; i++) writeFileSync(join(root, i + '.txt'), '')
  const history = memory()
  const id = add(history, root)
  expect(() => new Manifests(history.projects).exportPreview({ id })).toThrow(
    /mehr als 2000 Dateien/,
  )
})
