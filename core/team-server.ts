import { createServer } from 'node:http'
import { isIP } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { z } from 'zod'
import { identity, command, token, type Entry, type Identity } from '../shared/collab'
const hash = (key: string) => createHash('sha256').update(key).digest('hex')
export const config = z
  .strictObject({
    space: z.string().trim().min(1).max(64),
    users: z
      .array(identity.extend({ digest: z.string().regex(/^[a-f0-9]{64}$/) }))
      .min(1)
      .max(100),
  })
  .refine(
    (c) =>
      new Set(c.users.map((u) => u.digest)).size === c.users.length &&
      new Set(c.users.map((u) => u.name.toLowerCase())).size === c.users.length &&
      c.users.some((u) => u.role === 'Inhaber'),
  )
export function setup(dir: string, space: string, people: Identity[]) {
  const keys = people.map(() => randomBytes(32).toString('base64url'))
  const data = config.parse({
    space,
    users: people.map((p, i) => ({ ...p, digest: hash(keys[i]) })),
  })
  mkdirSync(dir, { mode: 0o700 })
  writeFileSync(join(dir, 'nexus-members.json'), JSON.stringify(data, null, 2), {
    flag: 'wx',
    mode: 0o600,
  })
  return keys
}
export function createTeamServer(dir: string) {
  const path = join(dir, 'nexus-members.json')
  const read = () => config.parse(JSON.parse(readFileSync(path, 'utf8')))
  read()
  const db = new DatabaseSync(join(dir, 'team.sqlite'))
  db.exec(
    'CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT)',
  )
  const list = db.prepare('SELECT data FROM items WHERE data IS NOT NULL ORDER BY rowid DESC')
  db.exec(
    'CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,author TEXT NOT NULL,text TEXT NOT NULL,created INTEGER NOT NULL)',
  )
  const recent = db.prepare('SELECT * FROM messages ORDER BY rowid DESC LIMIT 100')
  // Only loopback can reach the service. Caddy replaces the incoming forwarded address.
  const counts = new Map<string, number>()
  let reset = Date.now() + 60000
  const server = createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      function reply(status: number, data: unknown = {}) {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify(data))
      }
      try {
        if (req.method === 'GET' && req.url === '/healthz') {
          read()
          db.prepare('SELECT 1 FROM items LIMIT 1').get()
          return reply(200, { ok: true })
        }
        if (
          req.url !== '/v1/team' ||
          req.method !== 'POST' ||
          req.headers['content-type'] !== 'application/json'
        )
          return reply(404)
        if (Date.now() >= reset) {
          counts.clear()
          reset = Date.now() + 60000
        }
        const forwarded = req.headers['x-forwarded-for']
        const address = typeof forwarded === 'string' && isIP(forwarded) ? forwarded : 'local'
        const bucket = counts.has(address) || counts.size < 4096 ? address : 'overflow'
        const attempts = (counts.get(bucket) ?? 0) + 1
        if (attempts > 120) {
          res.setHeader('Retry-After', Math.max(1, Math.ceil((reset - Date.now()) / 1000)))
          return reply(429)
        }
        counts.set(bucket, attempts)
        const key = token.safeParse(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1])
        if (!key.success) return reply(401)
        const chunks: Buffer[] = []
        let size = 0
        for await (const part of req) {
          size += part.length
          if (size > 85000) return reply(413)
          chunks.push(part)
        }
        const { space, users } = read()
        const user = users.find((u) => u.digest === hash(key.data))
        if (!user) return reply(401)
        const me = { name: user.name, role: user.role }
        let cmd: z.infer<typeof command>
        try {
          cmd = command.parse(JSON.parse(Buffer.concat(chunks).toString()))
        } catch {
          return reply(400)
        }
        if (cmd.action !== 'read' && user.role === 'Leser') return reply(403)
        if (cmd.action === 'post') {
          const result = db
            .prepare('INSERT OR IGNORE INTO messages VALUES(?,?,?,?)')
            .run(cmd.id, me.name, cmd.text, Date.now())
          if (!result.changes) return reply(409)
          db.exec(
            'DELETE FROM messages WHERE rowid < (SELECT rowid FROM messages ORDER BY rowid DESC LIMIT 1 OFFSET 99)',
          )
        }
        if (cmd.action === 'remove') {
          if (user.role !== 'Inhaber') return reply(403)
          const result = db
            .prepare(
              'UPDATE items SET data=NULL,version=version+1 WHERE id=? AND version=? AND data IS NOT NULL',
            )
            .run(cmd.id, cmd.version)
          if (!result.changes) return reply(409)
        }
        if (cmd.action === 'write') {
          const item = cmd.item
          if (item.owner && !users.some((u) => u.name === item.owner)) return reply(422)
          if (item.kind !== 'Aufgabe' && (item.owner || item.done)) return reply(422)
          const next: Entry = {
            ...item,
            version: item.version + 1,
            editor: me.name,
            updated: Date.now(),
          }
          if (
            !item.version &&
            Number(db.prepare('SELECT COUNT(*) n FROM items WHERE data IS NOT NULL').get()?.n) >=
              100
          )
            return reply(507)
          const result =
            item.version === 0
              ? db
                  .prepare('INSERT OR IGNORE INTO items VALUES(?,1,?)')
                  .run(item.id, JSON.stringify(next))
              : db
                  .prepare(
                    'UPDATE items SET version=version+1,data=? WHERE id=? AND version=? AND data IS NOT NULL',
                  )
                  .run(JSON.stringify(next), item.id, item.version)
          if (!result.changes) return reply(409)
        }
        reply(200, {
          messages: recent.all(),
          space,
          me,
          members: users.map(({ name, role }) => ({ name, role })),
          items: list.all().map((row) => JSON.parse(String(row.data))),
        })
      } catch {
        reply(500)
      }
    },
  )
  server.on('close', () => db.close())
  return server
}
if (require.main === module) {
  const [action, folder, space, first, second] = process.argv.slice(2)
  if (!folder || !['init', 'serve'].includes(action))
    throw Error('init <neuer Ordner> <Teamname> <Inhaber> <Mitglied> oder serve <Ordner>')
  const dir = resolve(folder)
  if (action === 'init') {
    if (existsSync(dir)) throw Error('Bitte einen neuen Ordner verwenden.')
    const keys = setup(dir, space, [
      { name: first, role: 'Inhaber' },
      { name: second, role: 'Mitglied' },
    ])
    keys.forEach((value, i) =>
      writeFileSync(join(dir, 'nexus-access-' + (i + 1) + '.key'), value, {
        flag: 'wx',
        mode: 0o600,
      }),
    )
    console.log(
      'Zwei persönliche Schlüssel im Teamordner erstellt. Separat übergeben und aus dem Serverordner entfernen.',
    )
  } else {
    const port = Number(process.env.PORT || 3971)
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Ungültiger Port.')
    const server = createTeamServer(dir)
    process.once('SIGTERM', () => server.close())
    process.once('SIGINT', () => server.close())
    server.listen(port, '127.0.0.1', () => console.log('NEXUS Team · http://127.0.0.1:' + port))
  }
}
