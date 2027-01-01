import { afterEach, beforeEach, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { History } from '../core/history'
import { openProfile } from '../core/profile'
import { schema } from '../core/schema'
import { policy, provider } from '../shared/api'
import { queueSettings } from '../shared/queue'
import { taskForm } from '../shared/tasks'
import { usageRule } from '../shared/usage'

type Node = {
  properties?: Record<string, Node>
  items?: Node
  anyOf?: Node[]
  enum?: unknown[]
  const?: unknown
}
/** Every field and every fixed value an older version would have to know. */
function paths(node: Node, path: string): string[] {
  return [
    ...Object.entries(node.properties ?? {}).flatMap(([key, value]) => [
      path + '.' + key,
      ...paths(value, path + '.' + key),
    ]),
    ...(node.items ? paths(node.items, path + '[]') : []),
    ...(node.anyOf ?? []).flatMap((n) => paths(n, path)),
    ...(node.enum ?? []).map((v) => path + '=' + v),
    ...(node.const === undefined ? [] : [path + '=' + node.const]),
  ]
}
const stored = {
  aufgabe: taskForm,
  rechte: policy,
  anbieter: provider,
  warteschlange: queueSettings,
  grenze: usageRule,
}
const format = () =>
  Object.entries(stored)
    .flatMap(([name, shape]) =>
      paths(z.toJSONSchema(shape, { io: 'input', unrepresentable: 'any' }) as Node, name),
    )
    .sort()

/*
 * NEXUS reads most of these values strictly. A version that does not know a field or value may
 * fail to show the card or the whole team. It has to refuse the profile, and only the schema
 * number tells it to.
 * After a change here: increase `schema` in core/schema.ts, then update the list.
 */
it('ändert das gespeicherte Format nur mit einer neuen Schemanummer', () => {
  expect({ schema, format: format() }).toMatchSnapshot()
})

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-format-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
function card(change: string) {
  const path = join(root, 'nexus.sqlite')
  const history = new History(path)
  const task = history.tasks.save({
    form: { title: 'Fremde Karte', routing: { localOnly: false, pool: [] } },
  })
  const other = history.tasks.save({ form: { title: 'Andere' } })
  history.close()
  const db = new DatabaseSync(path)
  db.exec('UPDATE tasks SET data=json_set(data,' + change + ") WHERE id='" + task.id + "'")
  const data = () => db.prepare('SELECT data FROM tasks WHERE id=?').get(task.id)?.data
  return { path, task, other, db, data }
}
it('nennt eine Karte mit unbekannten Angaben und lässt die übrigen nutzbar', () => {
  const { path, task, other, db, data } = card("'$.routing.neu',1")
  const before = data()
  const history = new History(path)
  try {
    expect(() => history.tasks.get(task.id)).toThrow(
      /„Fremde Karte“ lässt sich nicht lesen \(routing\.neu\).*neueren NEXUS-Version/,
    )
    expect(history.tasks.get(other.id).title).toBe('Andere')
    expect(history.tasks.cards()).toHaveLength(2)
    expect(data()).toBe(before)
  } finally {
    history.close()
    db.close()
  }
})
it('startet mit einer unlesbaren unterbrochenen Karte nicht und ändert nichts', async () => {
  const { db, data } = card(`'$.routing.neu',1,'$.checkpoint',json('{"plan":"[]","active":true}')`)
  const before = data()
  await expect(openProfile(root, 'test', [])).rejects.toThrow(/„Fremde Karte“ lässt sich nicht/)
  expect(data()).toBe(before)
  db.close()
})
