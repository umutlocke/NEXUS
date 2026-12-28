import { DatabaseSync, backup } from 'node:sqlite'
import { createHash, randomBytes } from 'node:crypto'
import { join, resolve } from 'node:path'
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  renameSync,
  copyFileSync,
  constants,
} from 'node:fs'
import { z } from 'zod'
import { config, setup } from './team-server'
import { entry, identity, snapshot } from '../shared/collab'

const manifest = z.strictObject({
  format: z.literal(1),
  date: z.iso.datetime(),
  space: z.string().min(1).max(64),
  members: z.array(identity).min(1).max(100),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
})
const filename = 'team.sqlite'
const members = 'nexus-members.json'
const checksum = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')
const write = (file: string, data: string) => writeFileSync(file, data, { mode: 0o600, flag: 'wx' })
function check(file: string) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
      throw Error('SQLite-Integritätsprüfung fehlgeschlagen.')
    for (const row of db
      .prepare('SELECT id,version,data FROM items WHERE data IS NOT NULL')
      .iterate()) {
      const item = entry.parse(JSON.parse(String(row.data)))
      if (item.id !== row.id || item.version !== row.version)
        throw Error('Ungültiger Versionsstand.')
    }
    snapshot.shape.messages.parse(db.prepare('SELECT * FROM messages').all())
  } finally {
    db.close()
  }
}
export async function saveTeam(dir: string, destination: string) {
  const raw = readFileSync(join(dir, members), 'utf8')
  const people = config.parse(JSON.parse(raw))
  const db = new DatabaseSync(join(dir, filename), { readOnly: true })
  try {
    mkdirSync(destination, { mode: 0o700 })
    const target = join(destination, filename)
    await backup(db, target)
    check(target)
    if (raw !== readFileSync(join(dir, members), 'utf8'))
      throw Error('Mitglieder wurden geändert. Sicherung wiederholen.')
    const data = manifest.parse({
      format: 1,
      date: new Date().toISOString(),
      space: people.space,
      members: people.users.map(({ name, role }) => ({ name, role })),
      sha256: checksum(target),
    })
    write(join(destination, 'manifest.json'), JSON.stringify(data, null, 2))
  } finally {
    db.close()
  }
}
export function verifyTeam(dir: string) {
  const data = manifest.parse(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')))
  const file = join(dir, filename)
  if (checksum(file) !== data.sha256) throw Error('Prüfsumme der Sicherung stimmt nicht.')
  check(file)
  return data
}
export function restoreTeam(dir: string, destination: string) {
  const data = verifyTeam(dir)
  // Never restore old authentication material, even if a member was revoked later.
  const keys = setup(destination, data.space, data.members)
  const target = join(destination, filename)
  copyFileSync(join(dir, filename), target, constants.COPYFILE_EXCL)
  if (checksum(target) !== data.sha256) throw Error('Fehler beim Kopieren.')
  keys.forEach((value, i) => write(join(destination, 'nexus-access-' + (i + 1) + '.key'), value))
}
export function rotate(dir: string, name: string, target: string) {
  const path = join(dir, members)
  const users = config.parse(JSON.parse(readFileSync(path, 'utf8')))
  const person = users.users.find((u) => u.name === name)
  if (!person) throw Error('Mitglied nicht gefunden.')
  const key = randomBytes(32).toString('base64url')
  person.digest = createHash('sha256').update(key).digest('hex')
  write(target, key)
  write(path + '.new', JSON.stringify(users, null, 2))
  renameSync(path + '.new', path)
}
async function run() {
  const [action, folder, value, keyFile] = process.argv.slice(2)
  if (!folder) throw Error('Teamordner fehlt.')
  const dir = resolve(folder)
  if (action === 'backup' && value) await saveTeam(dir, resolve(value))
  else if (action === 'verify') verifyTeam(dir)
  else if (action === 'restore' && value) restoreTeam(dir, resolve(value))
  else if (action === 'rotate' && value && keyFile) rotate(dir, value, resolve(keyFile))
  else
    throw Error(
      'backup <Team> <neu> | verify <Sicherung> | restore <Sicherung> <neu> | rotate <Team> <Name> <neue Schlüsseldatei>',
    )
  console.log('NEXUS Team · ' + action + ' OK')
}
if (require.main === module)
  run().catch((error) => {
    console.error(error instanceof z.ZodError ? 'Ungültige Teamdaten.' : error.message)
    process.exitCode = 1
  })
