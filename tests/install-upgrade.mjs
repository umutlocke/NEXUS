// Installs an older package, replaces it with the new one and removes it again.
// Uses the default folders and the default profile, so it only runs on a fresh GitHub machine.
import { _electron } from 'playwright'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { verifyProfile } from '../dist/core/backup.js'
import { schema } from '../dist/core/schema.js'
import { assertKept, dump, readSchema, wait } from './fixtures/upgrade.mjs'

if (process.env.GITHUB_ACTIONS !== 'true')
  throw Error('Nur auf einem frischen GitHub-Rechner. Der Test ersetzt eine installierte Version.')
const [oldPackage, newPackage, previous] = process.argv.slice(2)
if (!oldPackage || !newPackage || !previous)
  throw Error('Altes Paket, neues Paket und alte Version angeben.')
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const win = process.platform === 'win32'
const folder = win ? join(process.env.LOCALAPPDATA, 'Programs', 'NEXUS') : '/Applications/NEXUS.app'
const program = win ? join(folder, 'NEXUS.exe') : join(folder, 'Contents', 'MacOS', 'NEXUS')
const data = win ? process.env.APPDATA : join(homedir(), 'Library', 'Application Support')
const links = win
  ? [
      join(data, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'NEXUS.lnk'),
      join(homedir(), 'Desktop', 'NEXUS.lnk'),
    ]
  : []

/** Installed versions as Windows lists them, or the version inside the macOS app. */
function installed() {
  if (!win)
    return existsSync(folder)
      ? [
          execFileSync(
            '/usr/libexec/PlistBuddy',
            ['-c', 'Print CFBundleShortVersionString', join(folder, 'Contents', 'Info.plist')],
            { encoding: 'utf8' },
          ).trim(),
        ]
      : []
  const key = 'Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
  return execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Get-ItemProperty 'HKCU:\\${key}','HKLM:\\${key}' -ErrorAction SilentlyContinue | Where-Object DisplayName -like 'NEXUS*' | ForEach-Object DisplayVersion; exit 0`,
    ],
    { encoding: 'utf8' },
  )
    .split(/\r?\n/)
    .filter(Boolean)
}
function install(file) {
  if (win) {
    const { status } = spawnSync(resolve(file), ['/S'], { windowsHide: true })
    assert.equal(status, 0, 'Installation fehlgeschlagen')
    return
  }
  const volume = mkdtempSync(join(tmpdir(), 'nexus-image-'))
  const attach = ['attach', '-readonly', '-nobrowse', '-mountpoint', volume, resolve(file)]
  execFileSync('hdiutil', attach)
  try {
    rmSync(folder, { recursive: true, force: true })
    execFileSync('ditto', [join(volume, 'NEXUS.app'), folder])
  } finally {
    execFileSync('hdiutil', ['detach', volume])
  }
  // Apple Silicon only starts signed programs. Intel packages are not signed yet.
  if (process.arch === 'arm64') execFileSync('codesign', ['--verify', '--deep', '--strict', folder])
}
async function uninstall() {
  if (!win) return rmSync(folder, { recursive: true })
  const { status } = spawnSync(join(folder, 'Uninstall NEXUS.exe'), ['/S', '/currentuser'], {
    windowsHide: true,
  })
  assert.equal(status, 0, 'Deinstallation fehlgeschlagen')
  // The uninstaller continues from a temporary copy of itself.
  const end = Date.now() + 60000
  while ((existsSync(folder) || installed().length) && Date.now() < end) await wait(500)
}
async function run(expected, action) {
  const app = await _electron.launch({
    executablePath: program,
    args: ['--smoke', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
  })
  try {
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), expected)
    const page = await app.firstWindow()
    await page.locator('header').first().waitFor()
    const result = await action(page)
    return { result, profile: await app.evaluate(({ app }) => app.getPath('userData')) }
  } finally {
    await app.close()
  }
}
const read = async (page) =>
  page.evaluate(async () => {
    const api = window.nexus
    const { team, rooms } = await api.snapshot()
    const [note] = await api.notes({ query: 'Installation' })
    return {
      agents: team.agents.map((a) => a.name),
      positions: team.positions.map((p) => p.name),
      rooms: rooms.map((r) => r.title),
      tasks: (await api.tasks()).map((t) => t.title),
      note: (await api.readNote({ id: note.id })).body,
      theme: localStorage.getItem('theme'),
    }
  })

assert.deepEqual(installed(), [], 'NEXUS ist hier schon installiert.')
assert.ok(!readdirSync(data).some((name) => /^nexus$/i.test(name)), 'Profil vorhanden.')
install(oldPackage)
assert.deepEqual(installed(), [previous])
const { result: before, profile } = await run(previous, async (page) => {
  await page.evaluate(async () => {
    const api = window.nexus
    const policy = { online: 'deny', review: 'deny', context: 'deny', contact: 'deny' }
    await api.saveTeam({ type: 'position', name: 'Testrolle', unit: null, policy })
    const position = (await api.snapshot()).team.positions[0].id
    await api.saveTeam({
      type: 'agent',
      provider: 'codex',
      name: 'Testprofil',
      instructions: '',
      model: '',
      position,
    })
    const agent = (await api.snapshot()).team.agents[0].id
    const room = await api.createRoom({ title: 'Testraum', members: [agent] })
    await api.saveTask({ form: { title: 'Testkarte', owner: agent, room } })
    await api.editNote({ type: 'save', form: { title: 'Installation', body: 'Bleibt erhalten ä' } })
    localStorage.setItem('theme', 'light')
  })
  return read(page)
})
assert.equal(before.note, 'Bleibt erhalten ä')
const file = join(profile, 'nexus.sqlite')
const from = readSchema(file)
const old = dump(file)
console.log('Alte Version installiert und gefüllt OK', previous, 'Schema', from)

install(newPackage)
assert.deepEqual(installed(), [version], 'Genau eine installierte Version erwartet.')
for (const link of links) assert.ok(existsSync(link), link)
assert.equal(readSchema(file), from, 'Der Installer darf das Profil nicht anfassen.')
assert.deepEqual(dump(file), old)
assert.deepEqual((await run(version, read)).result, before)
assertKept(old, dump(file))
assert.equal(readSchema(file), schema)
const saved = join(profile, 'backups', 'vor-schema-' + schema)
assert.equal((await verifyProfile(saved)).schema, from)
assert.deepEqual((await run(version, read)).result, before)
console.log('Neue Version darüber installiert, Inhalte und Sicherung OK', version, 'Schema', schema)

const last = dump(file)
await uninstall()
assert.ok(!existsSync(folder), 'Programmordner noch vorhanden.')
assert.deepEqual(installed(), [])
for (const link of links) assert.ok(!existsSync(link), link)
assert.deepEqual(dump(file), last)
assert.equal((await verifyProfile(saved)).schema, from)
console.log('Deinstalliert, Profil und Sicherung erhalten OK')

install(newPackage)
assert.deepEqual((await run(version, read)).result, before)
console.log('Erneut installiert, Profil wiedergefunden OK', process.platform, process.arch)
