import type { DatabaseSync } from 'node:sqlite'
import { findLimit, type Found, type Lookup } from '../shared/chat'

/** Letters of a room, or of one thread in it. Nothing outside the room can match. */
export const threadScope = `l.room=:room AND l.id IN (WITH RECURSIVE
  up(id,reply) AS (SELECT id,reply FROM letters WHERE room=:room AND id=:thread
    UNION ALL SELECT p.id,p.reply FROM letters p JOIN up ON p.id=up.reply),
  t(id) AS (SELECT id FROM up WHERE reply IS NULL
    UNION ALL SELECT c.id FROM letters c JOIN t ON c.reply=t.id)
  SELECT id FROM t)`

const fold = (s: string) => s.normalize('NFC').toLowerCase()

/** Newest match first. Runs in the worker, because a long room takes time to read. */
export function findLetters(db: DatabaseSync, { room, thread, query }: Lookup): Found {
  const q = fold(query.trim())
  const ids: string[] = []
  const rows = db
    .prepare(
      `SELECT l.id,l.body FROM letters l WHERE ${thread ? threadScope : 'l.room=:room'}
       ORDER BY l.rowid DESC`,
    )
    .iterate({ ':room': room, ...(thread && { ':thread': thread }) })
  for (const row of rows) {
    const body = fold(String(row.body))
    // The chat shows bold words without their marks, so the plain wording must match as well.
    if (!body.includes(q) && !body.replace(/[*_~`]/g, '').includes(q)) continue
    if (ids.length === findLimit) return { ids, more: true }
    ids.push(String(row.id))
  }
  return { ids, more: false }
}
