import { it, expect, afterEach } from 'vitest'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createTeamServer, setup } from '../core/team-server'
import { createServer } from 'node:http'
import { exchange } from '../core/collab'
import { access, unconfirmed, type Command, type Draft } from '../shared/collab'
const people = [
  { name: 'Ada', role: 'Inhaber' as const },
  { name: 'Bob', role: 'Mitglied' as const },
  { name: 'Carla', role: 'Leser' as const },
]
const draft = (): Draft => ({
  id: randomUUID(),
  title: 'Gemeinsam',
  kind: 'Aufgabe',
  body: 'Test',
  version: 0,
  owner: 'Bob',
  done: false,
})
let server: ReturnType<typeof createTeamServer>, root: string
async function start(dir: string) {
  server = createTeamServer(dir)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (typeof address !== 'object' || !address) throw Error()
  return 'http://127.0.0.1:' + address.port
}
async function stop() {
  const closing = once(server, 'close')
  server.close()
  server.closeAllConnections()
  await closing
}
afterEach(async () => {
  if (server?.listening) await stop()
  if (root) rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})
it('synchronisiert zwei Mitglieder, verhindert Überschreiben und hält gelöschte IDs gesperrt', async () => {
  root = mkdtempSync(join(tmpdir(), 'nexus-collab-'))
  const dir = join(root, 'space')
  const keys = setup(dir, 'Werkstatt', people)
  let origin = await start(dir)
  const send = (i: number, command: Command = { action: 'read' }) =>
    exchange({ origin, token: keys[i], command })
  const item = draft()
  expect((await send(0, { action: 'write', item })).items[0]).toMatchObject({
    version: 1,
    editor: 'Ada',
  })
  expect((await send(1)).items[0].owner).toBe('Bob')
  const race = await Promise.allSettled(
    [0, 1].map((i) =>
      send(i, { action: 'write', item: { ...item, version: 1, body: 'Änderung ' + i } }),
    ),
  )
  expect(race.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
  expect(race.find((x) => x.status === 'rejected')?.reason.message).toMatch(/Versionskonflikt/)
  await stop()
  origin = await start(dir)
  expect((await send(2)).items[0].version).toBe(2)
  const remove = { action: 'remove' as const, id: item.id, version: 2 }
  await expect(send(1, remove)).rejects.toThrow(/Berechtigung/)
  await expect(send(2, { action: 'write', item: draft() })).rejects.toThrow(/Berechtigung/)
  await expect(send(0, { ...remove, version: 1 })).rejects.toThrow(/Versionskonflikt/)
  expect((await send(0, remove)).items).toHaveLength(0)
  await expect(send(1, { action: 'write', item })).rejects.toThrow(/Versionskonflikt/)
})
it('erkennt nach verlorener Antwort die eigene Änderung, aber keine fremde', async () => {
  root = mkdtempSync(join(tmpdir(), 'nexus-lost-'))
  const dir = join(root, 'space')
  const keys = setup(dir, 'Werkstatt', people)
  const target = await start(dir)
  let drop = false
  const proxy = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const part of req) chunks.push(part)
    const answer = await fetch(target + req.url, {
      method: 'POST',
      headers: {
        authorization: String(req.headers.authorization),
        'content-type': 'application/json',
      },
      body: Buffer.concat(chunks),
    })
    const body = await answer.text()
    if (drop) return req.socket.destroy()
    res.writeHead(answer.status)
    res.end(body)
  })
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  try {
    const { port } = proxy.address() as { port: number }
    const send = (i: number, command: Command) =>
      exchange({ origin: 'http://127.0.0.1:' + port, token: keys[i], command })
    const lose = async (command: Command) => {
      drop = true
      await expect(send(0, command)).rejects.toThrow(unconfirmed)
      drop = false
    }
    const item = draft()
    await lose({ action: 'write', item })
    expect((await send(0, { action: 'write', item })).items).toMatchObject([{ version: 1 }])
    const next = { ...item, version: 1, body: 'Zweite Fassung' }
    await lose({ action: 'write', item: next })
    // Different content, another member and an even newer version stay real conflicts.
    await expect(send(0, { action: 'write', item: { ...next, body: 'X' } })).rejects.toThrow(
      /Versionskonflikt/,
    )
    await expect(send(1, { action: 'write', item: next })).rejects.toThrow(/Versionskonflikt/)
    expect((await send(0, { action: 'write', item: next })).items[0].version).toBe(2)
    await send(1, { action: 'write', item: { ...next, version: 2, body: 'Von Bob' } })
    await expect(send(0, { action: 'write', item: next })).rejects.toThrow(/Versionskonflikt/)
    await lose({ action: 'remove', id: item.id, version: 3 })
    expect((await send(0, { action: 'remove', id: item.id, version: 3 })).items).toEqual([])
    drop = true
    await expect(send(0, { action: 'read' })).rejects.toThrow(/nicht erreichbar/)
  } finally {
    proxy.close()
    proxy.closeAllConnections()
  }
})
it('trennt Rollen, prüft Zuweisungen und widerruft Schlüssel ohne Neustart', async () => {
  root = mkdtempSync(join(tmpdir(), 'nexus-revoke-'))
  const dir = join(root, 'space')
  const keys = setup(dir, 'Team', people)
  const origin = await start(dir)
  const read = { origin, token: keys[1], command: { action: 'read' as const } }
  expect(JSON.stringify(await exchange(read))).not.toContain('digest')
  await expect(
    exchange({ ...read, command: { action: 'write', item: { ...draft(), owner: 'Fremd' } } }),
  ).rejects.toThrow(/Zuweisung/)
  const file = join(dir, 'nexus-members.json')
  const data = JSON.parse(readFileSync(file, 'utf8'))
  data.users.splice(1, 1)
  writeFileSync(file, JSON.stringify(data))
  await expect(exchange(read)).rejects.toThrow(/widerrufen/)
})
it('prüft Absender und Schreibrechte des Teamchats und begrenzt den Verlauf', async () => {
  root = mkdtempSync(join(tmpdir(), 'nexus-talk-'))
  const dir = join(root, 'space')
  const keys = setup(dir, 'Werkstatt', people)
  const origin = await start(dir)
  const send = (i: number, command: Command) => exchange({ origin, token: keys[i], command })
  const post = { action: 'post' as const, id: randomUUID(), text: 'Hallo' }
  await expect(send(2, post)).rejects.toThrow(/Berechtigung/)
  expect((await send(0, post)).messages[0].author).toBe('Ada')
  // The server refuses the same id twice. The author sees the stored message, nobody else can use the id.
  const again = await fetch(origin + '/v1/team', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + keys[0], 'Content-Type': 'application/json' },
    body: JSON.stringify(post),
  })
  expect(again.status).toBe(409)
  expect((await send(0, post)).messages).toHaveLength(1)
  await expect(send(0, { ...post, text: 'Anders' })).rejects.toThrow(/Versionskonflikt/)
  await expect(send(1, post)).rejects.toThrow(/Versionskonflikt/)
  expect(
    access.safeParse({ origin, token: keys[1], command: { ...post, author: 'Ada' } }).success,
  ).toBe(false)
  for (let i = 0; i < 100; i++) await send(1, { ...post, id: randomUUID(), text: 'Text ' + i })
  const { messages } = await send(0, { action: 'read' })
  expect(messages).toHaveLength(100)
  expect(messages[0]).toMatchObject({ author: 'Bob', text: 'Text 99' })
  expect(messages.at(-1)?.text).toBe('Text 0')
}, 30000)
it('verwirft unsichere Zieladressen und eingeschleuste Felder', () => {
  for (const origin of [
    'http://example.org',
    'https://a@b.test',
    'https://example.org?token=a',
    'file:///tmp',
    'https://example.org/some',
  ]) {
    expect(
      access.safeParse({ origin, token: 'a'.repeat(43), command: { action: 'read' } }).success,
    ).toBe(false)
  }
  expect(
    access.safeParse({
      origin: 'https://example.org',
      token: 'a'.repeat(43),
      command: { action: 'write', item: { ...draft(), role: 'Inhaber' } },
    }).success,
  ).toBe(false)
})
