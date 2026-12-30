import { afterEach, beforeEach, expect, it } from 'vitest'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { decodeSourceBytes, encodeSourceBytes } from '../shared/editor-encoding'
import { detectEol, normalizeNewlines, restoreLineEndings } from '../shared/editor-text'

let root: string
let db: History
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-editor-files-'))
  db = new History(':memory:')
})
afterEach(() => {
  db.close()
  rmSync(root, { recursive: true, force: true })
})

function open(name: string, data: Buffer) {
  writeFileSync(join(root, name), data)
  const { id } = db.projects.add(root)[0]
  db.projects.permit(id, () => true)
  return { id, ref: { id, path: name } }
}

it('erhält UTF-8-BOM, Kodierung und gemischte Zeilenenden beim Bearbeiten', () => {
  const bomText = Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from('a\r\nb\nc\r\n', 'utf8'),
  ])
  const { id, ref } = open('bom.txt', bomText)
  const source = db.projects.source(ref)
  expect(source).toMatchObject({
    text: 'a\r\nb\nc\r\n',
    encoding: 'utf-8',
    bom: true,
    eol: 'mixed',
  })
  const normalized = normalizeNewlines(source.text).replace('b', 'B')
  const restored = restoreLineEndings(normalized, source.text)
  const saved = db.projects.write({ ...ref, version: source.version, text: restored })
  expect(saved.encoding).toBe('utf-8')
  expect(saved.bom).toBe(true)
  expect(db.projects.source(ref).text).toBe('a\r\nB\nc\r\n')
  expect(readFileSync(join(root, 'bom.txt'))).toEqual(
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('a\r\nB\nc\r\n')]),
  )
  db.projects.forget(id)
})

it('liest und schreibt UTF-16 LE und BE mit BOM verlustfrei', () => {
  const leText = 'Grüße\r\nZeile 2'
  const le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(leText, 'utf16le')])
  const { id, ref } = open('le.txt', le)
  const leSource = db.projects.source(ref)
  expect(leSource).toMatchObject({ encoding: 'utf-16le', bom: true, text: leText, eol: 'crlf' })
  const leEdited = db.projects.write({
    ...ref,
    version: leSource.version,
    text: 'Grüße\r\nZeile neu',
  })
  expect(leEdited.encoding).toBe('utf-16le')
  expect(leEdited.text).toBe('Grüße\r\nZeile neu')
  expect(readFileSync(join(root, 'le.txt')).subarray(0, 2)).toEqual(Buffer.from([0xff, 0xfe]))
  expect(db.projects.source(ref).text).toBe('Grüße\r\nZeile neu')

  const beText = 'Norden\nSüden\n'
  const be = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(beText, 'utf16le').swap16()])
  writeFileSync(join(root, 'be.txt'), be)
  const beRef = { id, path: 'be.txt' }
  const beSource = db.projects.source(beRef)
  expect(beSource).toMatchObject({ encoding: 'utf-16be', bom: true, text: beText, eol: 'lf' })
  db.projects.write({ ...beRef, version: beSource.version, text: 'Norden\nSüden neu\n' })
  const beRaw = readFileSync(join(root, 'be.txt'))
  expect(beRaw.subarray(0, 2)).toEqual(Buffer.from([0xfe, 0xff]))
  const decoded = Buffer.from(beRaw.subarray(2)).swap16().toString('utf16le')
  expect(decoded).toBe('Norden\nSüden neu\n')
  db.projects.forget(id)
})

it('unterstützt Dateien ohne BOM und weist Binärdateien weiter ab', () => {
  expect(decodeSourceBytes(Buffer.from('normal\n'))).toMatchObject({
    text: 'normal\n',
    encoding: 'utf-8',
    bom: false,
    eol: 'lf',
  })
  expect(detectEol('a\r\nb')).toBe('crlf')
  expect(() => decodeSourceBytes(Buffer.from([0]))).toThrow(/Textdatei/)
  expect(() => decodeSourceBytes(Buffer.from([0xff, 0xfe, 0x41]))).toThrow(/Textdatei/)
  expect(() => decodeSourceBytes(Buffer.from([0xc3, 0x28]))).toThrow()
  expect(encodeSourceBytes('x\r\n', 'utf-8', false)).toEqual(Buffer.from('x\r\n'))
  expect(() => encodeSourceBytes('\ud800', 'utf-8', false)).toThrow()
})

it('lässt die Rücknahme nach UTF-16-Speichern funktionieren und achtet auf Rechte', () => {
  const text = 'eins\rzwei'
  const { id, ref } = open('zeilen.txt', Buffer.from(text, 'utf8'))
  const source = db.projects.source(ref)
  const saved = db.projects.write({ ...ref, version: source.version, text: 'neu' })
  expect(saved.undo).toBe(true)
  expect(db.projects.write({ ...ref, version: saved.version }).text).toBe(text)
  db.projects.forget(id)

  const other = open('rechte.txt', Buffer.from('alt', 'utf8'))
  if (process.platform !== 'win32') {
    chmodSync(join(root, 'rechte.txt'), 0o444)
    const current = db.projects.source(other.ref)
    expect(() =>
      db.projects.write({ ...other.ref, version: current.version, text: 'neu' }),
    ).toThrow(/schreibgeschützt/)
    expect(db.projects.source(other.ref).text).toBe('alt')
    chmodSync(join(root, 'rechte.txt'), 0o644)
  }
})

it('erkennt externe Änderungen vor dem Speichern', () => {
  const { ref } = open('extern.txt', Buffer.from('alt', 'utf8'))
  const loaded = db.projects.source(ref)
  writeFileSync(join(root, 'extern.txt'), 'fremd')
  expect(() =>
    db.projects.write({ ...ref, version: loaded.version, text: 'mein Entwurf' }),
  ).toThrow(/extern geändert/)
  expect(readFileSync(join(root, 'extern.txt'), 'utf8')).toBe('fremd')
})
