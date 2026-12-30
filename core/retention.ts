import type { DatabaseSync } from 'node:sqlite'
import type { Age, Removal } from '../shared/retention'

const day = 24 * 60 * 60 * 1000
const saved = (kind: string, id: string) =>
  `EXISTS(SELECT 1 FROM result_bookmarks WHERE kind='${kind}' AND item=${id})`

/** Whatever a remaining entry still refers to is kept as well. */
function select(db: DatabaseSync, days: Age, now: number) {
  const before = days ? now - days * day : Number.MAX_SAFE_INTEGER
  const ids = (sql: string, ...args: (string | number)[]) =>
    db
      .prepare(sql)
      .all(...args)
      .map((r) => String(r.id))
  const runs = ids(
    `WITH RECURSIVE keep(id) AS (
       SELECT id FROM runs WHERE created>=? OR state='running' OR ${saved('Auftrag', 'runs.id')}
       UNION SELECT c.source FROM continuations c JOIN keep ON c.child=keep.id)
     SELECT id FROM runs WHERE id NOT IN (SELECT id FROM keep)`,
    before,
  )
  const tasks = ids(
    `WITH RECURSIVE keep(id) AS (
       SELECT id FROM tasks WHERE json_extract(data,'$.updated')>=?
         OR coalesce(json_extract(data,'$.state'),'') NOT IN ('Abgeschlossen','Abgebrochen')
         OR ${saved('Aufgabe', 'tasks.id')}
       UNION SELECT d.value FROM keep JOIN tasks t ON t.id=keep.id, json_each(t.data,'$.depends') d)
     SELECT id FROM tasks WHERE id NOT IN (SELECT id FROM keep)`,
    before,
  )
  const rooms = ids(
    `SELECT id FROM rooms r WHERE created<?
       AND NOT EXISTS(SELECT 1 FROM letters l WHERE l.room=r.id
         AND (l.created>=? OR ${saved('Chat', 'l.id')}))
       AND NOT EXISTS(SELECT 1 FROM tasks t WHERE json_extract(t.data,'$.room')=r.id
         AND t.id NOT IN (SELECT value FROM json_each(?)))`,
    before,
    before,
    JSON.stringify(tasks),
  )
  return { runs, rooms, tasks }
}
export function previewRemoval(db: DatabaseSync, days: Age, now = Date.now()): Removal {
  const { runs, rooms, tasks } = select(db, days, now)
  return { runs: runs.length, rooms: rooms.length, tasks: tasks.length }
}
/** Usage rows stay. They hold no content and the limits depend on them. */
export function removeHistory(db: DatabaseSync, days: Age, now = Date.now()): Removal {
  db.exec('BEGIN IMMEDIATE')
  let found: ReturnType<typeof select>
  try {
    found = select(db, days, now)
    const drop = (list: string[], ...statements: string[]) => {
      const data = JSON.stringify(list)
      for (const sql of statements)
        db.prepare(sql.replace('$ids', '(SELECT value FROM json_each(?))')).run(data)
    }
    const links = (kind: string, items: string) => [
      `DELETE FROM result_bookmarks WHERE kind='${kind}' AND item IN ${items}`,
      `DELETE FROM result_projects WHERE kind='${kind}' AND item IN ${items}`,
    ]
    const letters = '(SELECT id FROM letters WHERE room IN $ids)'
    drop(
      found.runs,
      ...links('Auftrag', '$ids'),
      'DELETE FROM continuations WHERE child IN $ids',
      'DELETE FROM review_starts WHERE run IN $ids',
      'DELETE FROM run_notes WHERE run IN $ids',
      'DELETE FROM run_agents WHERE run IN $ids',
      "DELETE FROM jobs WHERE kind='Auftrag' AND item IN $ids",
      'DELETE FROM messages WHERE run_id IN $ids',
      'DELETE FROM runs WHERE id IN $ids',
    )
    drop(
      found.rooms,
      ...links('Chat', letters),
      `DELETE FROM jobs WHERE kind='Chat' AND item IN ${letters}`,
      `DELETE FROM chat_plans WHERE task IN ${letters}`,
      `DELETE FROM deliveries WHERE message IN ${letters}`,
      'DELETE FROM letters WHERE room IN $ids',
      'DELETE FROM rooms WHERE id IN $ids',
    )
    drop(
      found.tasks,
      ...links('Aufgabe', '$ids'),
      "DELETE FROM jobs WHERE kind='Aufgabe' AND item IN $ids",
      'DELETE FROM tasks WHERE id IN $ids',
    )
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  try {
    // Pages that stay in use can hold old copies of moved rows. Rebuild the file without them.
    db.exec('VACUUM')
  } catch {
    throw Error(
      'Die Verläufe sind gelöscht. Reste in der Datenbankdatei ließen sich nicht entfernen. Freien Speicherplatz prüfen.',
    )
  }
  return { runs: found.runs.length, rooms: found.rooms.length, tasks: found.tasks.length }
}
