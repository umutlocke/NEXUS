import type { EditorEncoding, EditorEol } from './editor'
import { detectEol } from './editor-text'

export type DecodedSource = {
  text: string
  encoding: EditorEncoding
  bom: boolean
  eol: EditorEol
}

export const sourceLimit = 256 * 1024

function decodeUtf16(data: Buffer, bigEndian: boolean) {
  const body = Buffer.from(data)
  if (bigEndian) body.swap16()
  return new TextDecoder('utf-16le', { fatal: true }).decode(body)
}

/** Decodes UTF-8 (with or without BOM) and UTF-16 LE/BE with BOM. Binary data is rejected. */
export function decodeSourceBytes(data: Buffer): DecodedSource {
  let text: string
  let encoding: EditorEncoding = 'utf-8'
  let bom = false
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) {
    encoding = 'utf-16le'
    bom = true
    if ((data.length - 2) % 2 !== 0) throw Error('Keine Textdatei.')
    text = decodeUtf16(data.subarray(2), false)
  } else if (data.length >= 2 && data[0] === 0xfe && data[1] === 0xff) {
    encoding = 'utf-16be'
    bom = true
    if ((data.length - 2) % 2 !== 0) throw Error('Keine Textdatei.')
    text = decodeUtf16(data.subarray(2), true)
  } else {
    if (data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) {
      bom = true
      text = new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(3))
    } else {
      if (data.includes(0)) throw Error('Keine Textdatei.')
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
    }
  }
  if (text.includes('\0')) throw Error('Keine Textdatei.')
  return { text, encoding, bom, eol: detectEol(text) }
}

/** Encodes text back into the original encoding and restores a BOM when it existed. */
export function encodeSourceBytes(text: string, encoding: EditorEncoding, bom: boolean) {
  if (encoding === 'utf-16le') {
    const body = Buffer.from(text, 'utf16le')
    const data = bom ? Buffer.concat([Buffer.from([0xff, 0xfe]), body]) : body
    if (new TextDecoder('utf-16le', { fatal: true }).decode(data.subarray(bom ? 2 : 0)) !== text)
      throw Error('Kein gültiger Text oder kein vorheriger Stand.')
    return data
  }
  if (encoding === 'utf-16be') {
    const body = Buffer.from(text, 'utf16le')
    body.swap16()
    const data = bom ? Buffer.concat([Buffer.from([0xfe, 0xff]), body]) : body
    const copy = Buffer.from(data)
    if (bom) copy.swap16()
    if (new TextDecoder('utf-16le', { fatal: true }).decode(bom ? copy.subarray(2) : copy) !== text)
      throw Error('Kein gültiger Text oder kein vorheriger Stand.')
    return data
  }
  const data = Buffer.from(text, 'utf8')
  if (data.toString('utf8') !== text) throw Error('Kein gültiger Text oder kein vorheriger Stand.')
  return bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), data]) : data
}
