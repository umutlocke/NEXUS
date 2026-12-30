import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { History } from '../core/history'
import { FileOps } from '../core/file-ops'
import type { FilePreview } from '../shared/file-ops'

let root: string
let other: string
let journal: string
let db: History
let ops: FileOps
let id: string
let otherId: string
let revealed: string[]

function setup() {
  root = mkdtempSync(join(tmpdir(), 'nexus-files-'))
  other = mkdtempSync(join(tmpdir(), 'nexus-files-other-'))
  journal = mkdtempSync(join(tmpdir(), 'nexus-files-journal-'))
  db = new History(':memory:')
  mkdirSync(join(root, 'src'))
  writeFileSync(join(root, 'src', 'a.ts'), 'alpha\n')
  writeFileSync(join(root, 'plan.txt'), 'plan\n')
  id = db.projects.add(root)[0].id
  otherId = db.projects.add(other)[0].id
  db.projects.permit(id, () => true)
  revealed = []
  ops = new FileOps(db.projects, journal, (target) => revealed.push(target))
}

beforeEach(setup)
afterEach(() => {
  db.close()
  rmSync(root, { recursive: true, force: true })
  rmSync(other, { recursive: true, force: true })
  rmSync(journal, { recursive: true, force: true })
})

async function previewFor(input: Parameters<FileOps['preview']>[0]) {
  return ops.preview(input)
}
function token(preview: FilePreview) {
  expect(preview.blocked).toBe(false)
  return preview.token
}

it('legt Dateien, Ordner und Unterordner an und erkennt Kollisionen sowie ungültige Pfade', async () => {
  expect((await ops.create({ id, path: 'notiz.md', kind: 'file' })).paths).toEqual(['notiz.md'])
  expect((await ops.create({ id, path: 'neu', kind: 'folder' })).paths).toEqual(['neu'])
  expect((await ops.create({ id, path: 'neu/tief', kind: 'folder' })).paths).toEqual(['neu/tief'])
  expect((await ops.create({ id, path: 'neu/tief/x.txt', kind: 'file' })).kind).not.toBe('folder')
  expect(readdirSync(join(root, 'neu', 'tief'))).toEqual(['x.txt'])
  await expect(ops.create({ id, path: 'notiz.md', kind: 'file' })).rejects.toThrow(
    /existiert bereits/,
  )
  await expect(ops.create({ id, path: 'neu', kind: 'folder' })).rejects.toThrow(/existiert bereits/)
  for (const bad of [
    '../ausbruch.txt',
    '/abs.txt',
    'a\\b.txt',
    '.env',
    '.versteckt',
    'src/../x',
    'privat.key',
    'name.',
    'zu/viel/../x',
  ])
    await expect(ops.create({ id, path: bad, kind: 'file' })).rejects.toThrow(/nicht zugelassen/)
  await expect(ops.create({ id, path: 'fehlt/x.txt', kind: 'file' })).rejects.toThrow()
  const listing = await ops.list({ id, path: '' })
  expect(listing.writable).toBe(true)
  expect(listing.entries.map((entry) => entry.name)).toContain('notiz.md')
  expect(listing.entries.find((entry) => entry.name === 'neu')).toMatchObject({ folder: true })
  expect(listing.entries.find((entry) => entry.name === 'plan.txt')).toMatchObject({
    folder: false,
    size: 5,
  })
  expect(listing.entries.every((entry) => entry.version.length === 64)).toBe(true)
  await expect(ops.list({ id, path: '../' })).rejects.toThrow(/nicht zugelassen/)
  await expect(ops.list({ id, path: 'plan.txt' })).rejects.toThrow(/Ordner/)
})

it('benennt um, verschiebt, kopiert und dupliziert ohne Überschreiben', async () => {
  expect((await ops.move({ id, from: 'plan.txt', to: 'plan2.txt' })).target).toBe('plan2.txt')
  expect(existsSync(join(root, 'plan.txt'))).toBe(false)
  expect(readFileSync(join(root, 'plan2.txt'), 'utf8')).toBe('plan\n')
  expect((await ops.move({ id, from: 'plan2.txt', to: 'src/plan2.txt' })).target).toBe(
    'src/plan2.txt',
  )
  await expect(ops.move({ id, from: 'src/plan2.txt', to: 'src/a.ts' })).rejects.toThrow(
    /existiert bereits/,
  )
  expect(readFileSync(join(root, 'src', 'a.ts'), 'utf8')).toBe('alpha\n')

  expect((await ops.copy({ id, from: 'src/a.ts', to: 'src/kopie.ts' })).target).toBe('src/kopie.ts')
  expect(readFileSync(join(root, 'src', 'kopie.ts'), 'utf8')).toBe('alpha\n')
  await expect(ops.copy({ id, from: 'src/a.ts', to: 'src/kopie.ts' })).rejects.toThrow(
    /existiert bereits/,
  )
  await expect(ops.copy({ id, from: 'src', to: 'src/innen' })).rejects.toThrow(/in sich selbst/)
  await expect(ops.move({ id, from: 'src', to: 'src/innen' })).rejects.toThrow(/in sich selbst/)

  const dup1 = await ops.duplicate({ id, path: 'src/a.ts' })
  expect(dup1.target).toBe('src/a (Kopie).ts')
  const dup2 = await ops.duplicate({ id, path: 'src/a.ts' })
  expect(dup2.target).toBe('src/a (Kopie 2).ts')
  expect(readFileSync(join(root, 'src', 'a (Kopie 2).ts'), 'utf8')).toBe('alpha\n')

  const folderPreview = await previewFor({ id, action: 'copy', from: 'src', to: 'src2' })
  const folderCopy = await ops.copy({
    id,
    from: 'src',
    to: 'src2',
    previewToken: token(folderPreview),
  })
  expect(folderCopy.target).toBe('src2')
  expect(readFileSync(join(root, 'src2', 'a.ts'), 'utf8')).toBe('alpha\n')
  expect(readdirSync(join(root, 'src2')).sort()).toEqual(
    ['a (Kopie 2).ts', 'a (Kopie).ts', 'a.ts', 'kopie.ts', 'plan2.txt'].sort(),
  )
  const folderDupPreview = await previewFor({ id, action: 'duplicate', path: 'src' })
  const folderDup = await ops.duplicate({
    id,
    path: 'src',
    previewToken: token(folderDupPreview),
  })
  expect(folderDup.target).toBe('src (Kopie)')
  expect(existsSync(join(root, 'src (Kopie)', 'a.ts'))).toBe(true)
  const moveFolderPreview = await previewFor({ id, action: 'move', from: 'src2', to: 'src3' })
  expect(moveFolderPreview.requiresConfirm).toBe(true)
  await expect(
    ops.move({ id, from: 'src2', to: 'src3', previewToken: token(moveFolderPreview) }),
  ).resolves.toMatchObject({ target: 'src3' })
  expect(existsSync(join(root, 'src2'))).toBe(false)
  expect(existsSync(join(root, 'src3', 'a.ts'))).toBe(true)
})

it('erkennt externe Änderungen und veraltete Vorschauen vor dem Ausführen', async () => {
  const movePreview = await previewFor({ id, action: 'move', from: 'plan.txt', to: 'neu.txt' })
  writeFileSync(join(root, 'plan.txt'), 'fremd geändert\n')
  await expect(
    ops.move({
      id,
      from: 'plan.txt',
      to: 'neu.txt',
      expected: movePreview?.token,
      previewToken: token(movePreview),
    }),
  ).rejects.toThrow(/extern geändert|Vorschau/)
  expect(existsSync(join(root, 'plan.txt'))).toBe(true)

  const list = await ops.list({ id, path: '' })
  const version = list.entries.find((entry) => entry.name === 'plan.txt')!.version
  writeFileSync(join(root, 'plan.txt'), 'noch fremder\n')
  await expect(
    ops.move({ id, from: 'plan.txt', to: 'neu.txt', expected: version }),
  ).rejects.toThrow(/extern geändert/)
  expect(existsSync(join(root, 'plan.txt'))).toBe(true)

  const deletion = await previewFor({ id, action: 'delete', paths: ['plan.txt'] })
  writeFileSync(join(root, 'plan.txt'), 'nach Vorschau geändert\n')
  await expect(
    ops.delete({ id, paths: ['plan.txt'], previewToken: token(deletion), confirmed: true }),
  ).rejects.toThrow(/Vorschau veraltet|extern geändert/)
  expect(readFileSync(join(root, 'plan.txt'), 'utf8')).toBe('nach Vorschau geändert\n')

  const collisionPreview = await previewFor({ id, action: 'copy', from: 'src/a.ts', to: 'ziel.ts' })
  writeFileSync(join(root, 'ziel.ts'), 'belegt\n')
  await expect(
    ops.copy({ id, from: 'src/a.ts', to: 'ziel.ts', previewToken: token(collisionPreview) }),
  ).rejects.toThrow(/existiert bereits|Vorschau/)
  expect(readFileSync(join(root, 'ziel.ts'), 'utf8')).toBe('belegt\n')
})

it('löscht sicher in den Wiederherstellungsbereich und stellt Dateien und Ordner wieder her', async () => {
  mkdirSync(join(root, 'ordner'))
  writeFileSync(join(root, 'ordner', 'eins.txt'), 'eins')
  writeFileSync(join(root, 'ordner', 'zwei.txt'), 'zwei')
  if (process.platform !== 'win32') chmodSync(join(root, 'ordner', 'eins.txt'), 0o640)
  const before = await ops.list({ id, path: 'ordner' })
  expect(before.entries).toHaveLength(2)
  const deletion = await previewFor({
    id,
    action: 'delete',
    paths: ['plan.txt', 'ordner'],
  })
  expect(deletion.requiresConfirm).toBe(true)
  expect(deletion.blocked).toBe(false)
  expect(deletion.totalFiles).toBe(3)
  await expect(
    ops.delete({
      id,
      paths: ['plan.txt', 'ordner'],
      previewToken: token(deletion),
      confirmed: true,
      expected: [{ path: 'plan.txt', version: 'f'.repeat(64) }],
    }),
  ).rejects.toThrow(/extern geändert/)
  expect(existsSync(join(root, 'plan.txt'))).toBe(true)
  const result = await ops.delete({
    id,
    paths: ['plan.txt', 'ordner'],
    previewToken: token(deletion),
    confirmed: true,
  })
  expect(result.action).toBe('delete')
  expect(existsSync(join(root, 'plan.txt'))).toBe(false)
  expect(existsSync(join(root, 'ordner'))).toBe(false)
  const history = await ops.history({ id })
  expect(history[0]).toMatchObject({ action: 'delete', undone: false, restore: true })
  expect(history[0].paths).toEqual(['plan.txt', 'ordner'])
  await ops.undo({ id, opId: history[0].id })
  expect(readFileSync(join(root, 'plan.txt'), 'utf8')).toBe('plan\n')
  expect(readdirSync(join(root, 'ordner')).sort()).toEqual(['eins.txt', 'zwei.txt'])
  expect(readFileSync(join(root, 'ordner', 'zwei.txt'), 'utf8')).toBe('zwei')
  if (process.platform !== 'win32')
    expect(lstatSync(join(root, 'ordner', 'eins.txt')).mode & 0o777).toBe(0o640)
  expect((await ops.history({ id }))[0]).toMatchObject({ undone: true, restore: false })
  await expect(ops.undo({ id, opId: history[0].id })).rejects.toThrow(/bereits zurückgenommen/)
})

it('nimmt Anlegen, Kopieren, Duplizieren und Verschieben zurück und schützt vor externen Änderungen', async () => {
  const created = await ops.create({ id, path: 'leer', kind: 'folder' })
  await ops.undo({ id, opId: created.opId })
  expect(existsSync(join(root, 'leer'))).toBe(false)

  const createdFolder = await ops.create({ id, path: 'nichtleer', kind: 'folder' })
  writeFileSync(join(root, 'nichtleer', 'x.txt'), 'x')
  await expect(ops.undo({ id, opId: createdFolder.opId })).rejects.toThrow(
    /extern geändert|nicht mehr leer/,
  )
  expect(existsSync(join(root, 'nichtleer', 'x.txt'))).toBe(true)

  const copied = await ops.copy({ id, from: 'src/a.ts', to: 'src/kopie.ts' })
  writeFileSync(join(root, 'src', 'kopie.ts'), 'extern')
  await expect(ops.undo({ id, opId: copied.opId })).rejects.toThrow(/extern geändert/)
  expect(readFileSync(join(root, 'src', 'kopie.ts'), 'utf8')).toBe('extern')
  writeFileSync(join(root, 'src', 'kopie.ts'), 'alpha\n')
  await ops.undo({ id, opId: copied.opId })
  expect(existsSync(join(root, 'src', 'kopie.ts'))).toBe(false)

  const duplicated = await ops.duplicate({ id, path: 'src/a.ts' })
  await ops.undo({ id, opId: duplicated.opId })
  expect(existsSync(join(root, duplicated.target!))).toBe(false)

  const moved = await ops.move({ id, from: 'plan.txt', to: 'src/plan.txt' })
  await ops.undo({ id, opId: moved.opId })
  expect(existsSync(join(root, 'plan.txt'))).toBe(true)
  expect(existsSync(join(root, 'src', 'plan.txt'))).toBe(false)
})

it('behandelt schreibgeschützte Dateien, besondere Rechte und Ordnerrechte', async () => {
  if (process.platform !== 'win32') {
    chmodSync(join(root, 'plan.txt'), 0o444)
    const listing = await ops.list({ id, path: '' })
    expect(listing.entries.find((entry) => entry.name === 'plan.txt')).toMatchObject({
      readonly: true,
      locked: true,
    })
    const movePreview = await previewFor({ id, action: 'move', from: 'plan.txt', to: 'neu.txt' })
    expect(movePreview.blocked).toBe(true)
    expect(movePreview.reason).toMatch(/schreibgeschützt/)
    await expect(ops.move({ id, from: 'plan.txt', to: 'neu.txt' })).rejects.toThrow(
      /schreibgeschützt/,
    )
    await expect(
      ops.delete({ id, paths: ['plan.txt'], previewToken: '0'.repeat(64), confirmed: true }),
    ).rejects.toThrow(/schreibgeschützt/)
    const copied = await ops.copy({ id, from: 'plan.txt', to: 'plan-kopie.txt' })
    expect(copied.target).toBe('plan-kopie.txt')
    expect(lstatSync(join(root, 'plan-kopie.txt')).mode & 0o777).toBe(0o444)
    await ops.undo({ id, opId: copied.opId })
    expect(existsSync(join(root, 'plan-kopie.txt'))).toBe(false)

    mkdirSync(join(root, 'gesperrt'))
    chmodSync(join(root, 'gesperrt'), 0o555)
    await expect(ops.create({ id, path: 'gesperrt/neu.txt', kind: 'file' })).rejects.toThrow(
      /schreibgeschützt/,
    )
    chmodSync(join(root, 'gesperrt'), 0o755)

    chmodSync(join(root, 'plan.txt'), 0o4755)
    if (lstatSync(join(root, 'plan.txt')).mode & 0o4000) {
      const special = await previewFor({ id, action: 'delete', paths: ['plan.txt'] })
      expect(special.blocked).toBe(true)
      expect(special.reason).toMatch(/Besondere Dateirechte/)
    }
    chmodSync(join(root, 'plan.txt'), 0o644)
  }
  const withoutGrant = await ops.preview({
    id: otherId,
    action: 'create',
    path: 'x.txt',
    kind: 'file',
  })
  expect(withoutGrant.blocked).toBe(false)
  await expect(ops.create({ id: otherId, path: 'x.txt', kind: 'file' })).rejects.toThrow(
    /schreibgeschützt/,
  )
})

it('sperrt symbolische Links, Junctions, Hardlinks und geschützte Inhalte', async () => {
  symlinkSync(join(root, 'src'), join(root, 'link'), 'junction')
  expect((await ops.list({ id, path: '' })).entries.map((entry) => entry.name)).not.toContain(
    'link',
  )
  await expect(ops.create({ id, path: 'link/neu.txt', kind: 'file' })).rejects.toThrow(
    /nicht zugelassen|Verknüpfung/,
  )
  await expect(ops.move({ id, from: 'link/a.ts', to: 'x.ts' })).rejects.toThrow(
    /nicht zugelassen|Verknüpfung/,
  )
  const linkPreview = await previewFor({ id, action: 'delete', paths: ['link'] })
  expect(linkPreview.blocked).toBe(true)
  expect(linkPreview.reason).toMatch(/Verknüpfungen/)

  linkSync(join(root, 'src', 'a.ts'), join(root, 'hard.ts'))
  expect((await ops.list({ id, path: '' })).entries.map((entry) => entry.name)).not.toContain(
    'hard.ts',
  )
  const hardDelete = await previewFor({ id, action: 'delete', paths: ['hard.ts'] })
  expect(hardDelete.blocked).toBe(true)
  expect(hardDelete.reason).toMatch(/Verknüpfungen/)

  mkdirSync(join(root, 'geheim'))
  writeFileSync(join(root, 'geheim', '.env'), 'TARN')
  const envPreview = await previewFor({ id, action: 'delete', paths: ['geheim'] })
  expect(envPreview.blocked).toBe(true)
  expect(envPreview.reason).toMatch(/geschützte|ausgeblendete|sensible/)

  mkdirSync(join(root, 'mitlink'))
  symlinkSync(join(root, 'plan.txt'), join(root, 'mitlink', 'l'))
  const inner = await previewFor({ id, action: 'copy', from: 'mitlink', to: 'mitlink2' })
  expect(inner.blocked).toBe(true)
  expect(inner.reason).toMatch(/Verknüpfungen/)
  expect(existsSync(join(root, 'mitlink2'))).toBe(false)
})

it('zeigt umfangreiche Änderungen als Vorschau und verlangt Bestätigung', async () => {
  const folderCopy = await previewFor({ id, action: 'copy', from: 'src', to: 'src-kopie' })
  expect(folderCopy.requiresConfirm).toBe(true)
  expect(folderCopy.totalFiles).toBe(1)
  expect(folderCopy.items[0]).toMatchObject({ path: 'src', target: 'src-kopie', action: 'copy' })
  await expect(ops.copy({ id, from: 'src', to: 'src-kopie' })).rejects.toThrow(/Vorschau/)
  await expect(
    ops.copy({ id, from: 'src', to: 'src-kopie', previewToken: '0'.repeat(64) }),
  ).rejects.toThrow(/Vorschau/)
  await expect(
    ops.copy({ id, from: 'src', to: 'src-kopie', previewToken: token(folderCopy) }),
  ).resolves.toMatchObject({ target: 'src-kopie' })

  const folderDuplicate = await previewFor({ id, action: 'duplicate', path: 'src' })
  expect(folderDuplicate.requiresConfirm).toBe(true)
  await expect(ops.duplicate({ id, path: 'src' })).rejects.toThrow(/Vorschau/)
  await expect(
    ops.duplicate({ id, path: 'src', previewToken: token(folderDuplicate) }),
  ).resolves.toMatchObject({ target: 'src (Kopie)' })

  const deletion = await previewFor({ id, action: 'delete', paths: ['plan.txt'] })
  await expect(
    // @ts-expect-error Bestätigung ist Pflicht
    ops.delete({ id, paths: ['plan.txt'], previewToken: token(deletion) }),
  ).rejects.toThrow()
  await expect(
    ops.delete({ id, paths: ['plan.txt'], previewToken: 'f'.repeat(64), confirmed: true }),
  ).rejects.toThrow(/Vorschau/)
})

it('bricht Kopieren und Löschen kontrolliert ab und lässt keine halben Ziele zurück', async () => {
  mkdirSync(join(root, 'viele'))
  for (let i = 0; i < 120; i++)
    writeFileSync(join(root, 'viele', 'datei-' + i + '.txt'), 'inhalt ' + i)
  const copyPreview = await previewFor({ id, action: 'copy', from: 'viele', to: 'viele-kopie' })
  expect(copyPreview.requiresConfirm).toBe(true)
  const copying = ops.copy({
    id,
    from: 'viele',
    to: 'viele-kopie',
    previewToken: token(copyPreview),
  })
  const cancellation = ops.cancel({ id })
  await expect(copying).rejects.toThrow(/abgebrochen/)
  await cancellation
  expect(existsSync(join(root, 'viele-kopie'))).toBe(false)
  expect(readdirSync(join(root, 'viele'))).toHaveLength(120)

  const deletePreview = await previewFor({ id, action: 'delete', paths: ['viele'] })
  const deleting = ops.delete({
    id,
    paths: ['viele'],
    previewToken: token(deletePreview),
    confirmed: true,
  })
  await ops.cancel({ id })
  await expect(deleting).rejects.toThrow(/abgebrochen/)
  expect(readdirSync(join(root, 'viele'))).toHaveLength(120)
  expect((await ops.history({ id })).some((entry) => entry.action === 'delete')).toBe(false)

  // After a cancelled operation the project can start a new operation.
  const copied = await ops.copy({ id, from: 'src/a.ts', to: 'src/ok.ts' })
  expect(copied.target).toBe('src/ok.ts')
  expect(readFileSync(join(root, 'src', 'ok.ts'), 'utf8')).toBe('alpha\n')
})

it('trennt Projekte, Projektgrenzen und Journale und zeigt Einträge im System-Dateimanager', async () => {
  await ops.create({ id, path: 'nur-a.txt', kind: 'file' })
  expect((await ops.list({ id: otherId, path: '' })).entries).toEqual([])
  await expect(ops.create({ id: otherId, path: 'x.txt', kind: 'file' })).rejects.toThrow(
    /schreibgeschützt/,
  )
  const deletion = await previewFor({ id, action: 'delete', paths: ['plan.txt'] })
  await ops.delete({ id, paths: ['plan.txt'], previewToken: token(deletion), confirmed: true })
  expect((await ops.history({ id })).length).toBeGreaterThan(0)
  expect(await ops.history({ id: otherId })).toEqual([])
  await expect(ops.reveal({ id, path: '../outside' })).rejects.toThrow(/nicht zugelassen/)
  await ops.reveal({ id, path: 'src/a.ts' })
  expect(revealed).toEqual([join(root, 'src', 'a.ts')])
  symlinkSync(join(root, 'plan.txt'), join(root, 'reveal-link'))
  await expect(ops.reveal({ id, path: 'reveal-link' })).rejects.toThrow(/Verknüpfungen/)

  // A forgotten or replaced project identity blocks all operations.
  const replacement = mkdtempSync(join(tmpdir(), 'nexus-files-repl-'))
  rmSync(root, { recursive: true, force: true })
  renameSync(replacement, root)
  await expect(ops.list({ id, path: '' })).rejects.toThrow(/ersetzt/)
  await expect(ops.create({ id, path: 'x.txt', kind: 'file' })).rejects.toThrow(/ersetzt/)
  rmSync(replacement, { recursive: true, force: true })
})

it('überlebt beschädigte Journals und weist doppelte oder unbekannte Operationen ab', async () => {
  const deletion = await previewFor({ id, action: 'delete', paths: ['plan.txt'] })
  await ops.delete({ id, paths: ['plan.txt'], previewToken: token(deletion), confirmed: true })
  const dir = join(journal, id)
  writeFileSync(join(dir, 'journal.json'), '{kaputt')
  expect(await ops.history({ id })).toEqual([])
  await expect(ops.undo({ id, opId: randomUUID() })).rejects.toThrow(/nicht gefunden/)
  const created = await ops.create({ id, path: 'danach.txt', kind: 'file' })
  await ops.undo({ id, opId: created.opId })
  expect(existsSync(join(root, 'danach.txt'))).toBe(false)
})
