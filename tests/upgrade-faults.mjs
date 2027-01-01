// Interrupted upgrades and blocked databases. Generated profiles in a temporary folder, no models.
// Optional argument: path to a packaged program. Without it only the built core is checked.
import { enterComposer } from './enter-composer.mjs'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { _electron } from 'playwright'
import { oldProfile } from './fixtures/old-profile.ts'
import { assertKept, dump, open, readSchema, refused, shape, wait } from './fixtures/upgrade.mjs'

const require = createRequire(import.meta.url)
const { verifyProfile } = require('../dist/core/backup.js')
const { openProfile } = require('../dist/core/profile.js')
const { schema } = require('../dist/core/schema.js')
const self = fileURLToPath(import.meta.url)
const name = 'nexus.sqlite'
const last = 'vor-schema-' + schema

/** The same call as the start in core/main.ts. */
async function start(dir) {
  ;(await openProfile(dir, 'Test')).close()
}

/** Calls `hook` before every change to the file system or the database. */
function intercept(hook) {
  const wrap = (object, method) => {
    const original = object[method]
    object[method] = function (...args) {
      hook(method, this, args)
      return original.apply(this, args)
    }
  }
  const files = require('node:fs')
  for (const method of ['mkdirSync', 'rmSync', 'renameSync', 'writeFileSync', 'chmodSync'])
    wrap(files, method)
  for (const method of ['exec', 'prepare', 'close']) wrap(DatabaseSync.prototype, method)
}
if (process.argv[2] === '--kind') {
  const [dir, end] = process.argv.slice(3)
  let count = 0
  intercept((method, db, [sql]) => {
    if (++count === Number(end)) process.kill(process.pid, 'SIGKILL')
    // A tiny cache writes changed pages into the database before the commit.
    if (method === 'exec' && /^\s*CREATE TABLE IF NOT EXISTS runs/.test(sql)) {
      hookless(db, 'PRAGMA cache_size=1')
    }
  })
  await start(dir)
  console.log(count)
  process.exit(0)
}
function hookless(db, sql) {
  db.prepare(sql).run()
}

const root = fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(), 'nexus-abbruch-')))
const executable = process.argv[2] && resolve(process.argv[2])
let folders = 0
function profile(source) {
  const dir = join(root, 'p' + ++folders)
  fs.mkdirSync(dir)
  fs.copyFileSync(source, join(dir, name))
  return dir
}
const backups = (dir) =>
  fs.existsSync(join(dir, 'backups')) ? fs.readdirSync(join(dir, 'backups')) : []
const bytes = (dir) => fs.readFileSync(join(dir, name))
const remove = (dir) =>
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })

try {
  // Tables of 0.3.0 with enough interrupted runs to change many pages.
  const fill = (file, runs, size) => {
    oldProfile(file)
    open(file, (db) =>
      db.exec(`
        WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<${runs})
        INSERT INTO runs SELECT 'x'||i,i,'Auftrag ä 🚀 '||i,'codex','direct','running','' FROM n;
        INSERT INTO messages SELECT id,'user',hex(zeroblob(${size}))||id,created FROM runs WHERE id LIKE 'x%';`),
    )
  }
  const source = join(root, 'alt.sqlite')
  fill(source, 3000, 200)
  const before = dump(source)
  const whole = profile(source)
  await start(whole)
  const done = dump(join(whole, name))
  assertKept(before, done)
  const finished = shape(join(whole, name))

  /** What is found after the end of the process, and after the next start. */
  async function recover(dir, label) {
    const file = join(dir, name)
    // Opened for writing, so SQLite takes back an unfinished transaction.
    open(file, (db) => db.exec('BEGIN IMMEDIATE; ROLLBACK'))
    const state = readSchema(file)
    assert.ok(state === 0 || state === schema, label)
    assert.deepEqual(dump(file), state ? done : before, label)
    await start(dir)
    assert.deepEqual(dump(file), done, label)
    assert.deepEqual(shape(file), finished, label)
    assert.deepEqual(backups(dir), [last], label)
    assert.equal((await verifyProfile(join(dir, 'backups', last))).schema, 0)
    assert.deepEqual(dump(join(dir, 'backups', last, name)), before, label)
    return state
  }

  // The process ends before every single step of backup and upgrade.
  const child = (dir, end) =>
    spawnSync(process.execPath, [self, '--kind', dir, String(end)], { encoding: 'utf8' })
  const probe = profile(source)
  const steps = Number(child(probe, 0).stdout)
  assert.ok(steps > 30, 'Zu wenige Schritte: ' + steps)
  const seen = { [0]: 0, [schema]: 0, journal: 0, half: 0, written: 0 }
  const untouched = fs.readFileSync(source)
  for (let i = 1; i <= steps; i++) {
    const dir = profile(source)
    const result = child(dir, i)
    assert.ok(result.signal === 'SIGKILL' || result.status, 'Schritt ' + i + ' lief weiter')
    assert.equal(result.stdout, '', 'Schritt ' + i)
    if (fs.existsSync(join(dir, name + '-journal'))) seen.journal++
    if (backups(dir).some((entry) => entry.endsWith('.neu'))) seen.half++
    const changed = !bytes(dir).equals(untouched)
    const state = await recover(dir, 'Schritt ' + i)
    seen[state]++
    // Pages of the unfinished upgrade were already in the file and had to be taken back.
    if (changed && !state) seen.written++
    remove(dir)
  }
  // Without these states the test would have missed the interesting moments.
  assert.ok(Object.values(seen).every(Boolean), JSON.stringify(seen))
  console.log('Abbruch vor jedem von ' + steps + ' Schritten OK', JSON.stringify(seen))

  // The same with an earlier copy in place. At every moment one complete copy exists.
  {
    const earlier = (dir) =>
      fs.cpSync(join(whole, 'backups'), join(dir, 'backups'), { recursive: true })
    const first = profile(source)
    earlier(first)
    const total = Number(child(first, 0).stdout)
    assert.ok(total > steps)
    let moved = 0
    for (let i = 1; i <= total; i++) {
      const dir = profile(source)
      earlier(dir)
      assert.equal(child(dir, i).stdout, '', 'Schritt ' + i)
      const list = backups(dir)
      const kept = list.includes(last) ? last : last + '.alt'
      if (kept !== last) moved++
      assert.equal((await verifyProfile(join(dir, 'backups', kept))).schema, 0, 'Schritt ' + i)
      await recover(dir, 'Schritt ' + i)
      remove(dir)
    }
    assert.ok(moved)
    console.log('Abbruch mit früherer Sicherung vor jedem von ' + total + ' Schritten OK')
  }

  // The packaged program is ended during the copy and during the upgrade, then started again.
  if (executable) {
    const large = join(root, 'gross.sqlite')
    fill(large, 60000, 800)
    const old = dump(large)
    const neu = join('backups', last + '.neu')
    const phases = {
      'Sicherung läuft': neu,
      'Sicherung fertig': join('backups', last),
      'Umstellung läuft': name + '-journal',
    }
    for (const [label, mark] of Object.entries(phases))
      for (const delay of [0, 20, 60]) {
        const dir = profile(large)
        const child = spawn(executable, ['--smoke', '--user-data-dir=' + dir], { stdio: 'ignore' })
        const gone = once(child, 'exit')
        const end = Date.now() + 30000
        while (!fs.existsSync(join(dir, mark))) {
          if (Date.now() > end) throw Error('Zeitlimit: ' + label)
          await wait(1)
        }
        if (delay) await wait(delay)
        child.kill('SIGKILL')
        await gone
        const journal = fs.existsSync(join(dir, name + '-journal'))
        const left = backups(dir).join()
        const file = join(dir, name)
        open(file, (db) => db.exec('BEGIN IMMEDIATE; ROLLBACK'))
        const state = readSchema(file)
        if (state === 0) assert.deepEqual(dump(file), old, label)
        else assertKept(old, dump(file))
        const app = await _electron.launch({
          executablePath: executable,
          args: ['--smoke', '--user-data-dir=' + dir],
        })
        try {
          const page = await app.firstWindow()
          await enterComposer(page)
          await page.locator('.composer textarea').waitFor()
          const runs = await page.evaluate(async () => (await window.nexus.snapshot()).runs)
          assert.ok(runs.length && runs.every((r) => r.state !== 'running'), label)
        } finally {
          await app.close()
        }
        assert.equal(readSchema(file), schema)
        assertKept(old, dump(file))
        assert.deepEqual(backups(dir), [last], label)
        await verifyProfile(join(dir, 'backups', last))
        assert.deepEqual(dump(join(dir, 'backups', last, name)), old, label)
        console.log(
          `Programm beendet · ${label} + ${delay} ms · danach Schema ${state}, Journal ${journal ? 'offen' : 'keins'}, Sicherungen ${left || 'keine'} · Neustart OK`,
        )
        remove(dir)
      }
  }

  // A database or disk without space for the new tables.
  {
    const dir = profile(source)
    const { exec } = DatabaseSync.prototype
    DatabaseSync.prototype.exec = function (sql) {
      exec.call(this, sql)
      if (sql.includes('BEGIN IMMEDIATE'))
        exec.call(
          this,
          'PRAGMA max_page_count=' + this.prepare('PRAGMA page_count').get().page_count,
        )
    }
    const old = bytes(dir)
    try {
      await assert.rejects(start(dir), /Speicherplatz/)
    } finally {
      DatabaseSync.prototype.exec = exec
    }
    assert.ok(bytes(dir).equals(old))
    await recover(dir, 'Datenträger voll')
    console.log('Voller Datenträger OK')
  }

  // Another connection holds the database.
  const held = {
    exklusiv: (db) => db.exec('BEGIN EXCLUSIVE'),
    schreibend: (db) => db.exec('BEGIN IMMEDIATE'),
    lesend: (db) => {
      db.exec('BEGIN')
      db.prepare('SELECT count(*) FROM runs').get()
    },
  }
  for (const [label, lock] of Object.entries(held)) {
    const dir = profile(source)
    const old = bytes(dir)
    const other = new DatabaseSync(join(dir, name))
    lock(other)
    await assert.rejects(start(dir), /sperrt die Datenbank.*Versuche: 3/, label)
    if (executable) {
      const text = await refused(executable, dir)
      assert.match(text, /Speicher nicht verfügbar/, label)
      assert.match(text, /sperrt die Datenbank/, label)
      assert.doesNotMatch(text, /locked|not a database|readonly|malformed/, label)
      console.log('Meldung des Programms (' + label + '): ' + text.replace(/\s+/g, ' '))
    }
    other.close()
    assert.ok(bytes(dir).equals(old), label)
    await recover(dir, label)
  }
  // A lock that ends in time does not prevent the start.
  const locked = [['Kern', start]]
  if (executable)
    locked.push([
      'Programm',
      async (dir) => {
        const app = await _electron.launch({
          executablePath: executable,
          args: ['--smoke', '--user-data-dir=' + dir],
        })
        try {
          const page = await app.firstWindow()
          await enterComposer(page)
          await page.locator('.composer textarea').waitFor()
        } finally {
          await app.close()
        }
      },
    ])
  for (const [label, launch] of locked) {
    const dir = profile(source)
    // The program needs a moment before it reaches the database.
    const ms = label === 'Kern' ? 400 : 2500
    const worker = new Worker(
      `const { parentPort, workerData } = require('node:worker_threads')
       const db = new (require('node:sqlite').DatabaseSync)(workerData.path)
       db.exec('BEGIN EXCLUSIVE')
       parentPort.postMessage('gesperrt')
       Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, workerData.ms)
       db.close()`,
      { eval: true, workerData: { path: join(dir, name), ms } },
    )
    const ended = once(worker, 'exit')
    await once(worker, 'message')
    await launch(dir)
    await ended
    assertKept(before, dump(join(dir, name)))
    assert.equal(readSchema(join(dir, name)), schema)
    assert.deepEqual(backups(dir), [last])
    console.log('Kurze Sperre · ' + label + ' OK')
  }
  console.log('Gesperrte Datenbank OK')

  // Profiles that must not be opened stay exactly as they are.
  const closed = {
    'neuere Version': [
      (f) => open(f, (db) => db.exec('PRAGMA user_version=' + (schema + 1))),
      /neueren/,
    ],
    'beschädigte Seiten': [
      (f) => {
        const data = fs.readFileSync(f)
        data.fill(0xff, 8192, 40960)
        fs.writeFileSync(f, data)
      },
      /beschädigt/,
    ],
    'keine Datenbank': [(f) => fs.writeFileSync(f, 'kein SQLite'.repeat(500)), /keine Datenbank/],
    'fremde Datenbank': [
      (f) => {
        fs.rmSync(f)
        open(f, (db) =>
          db.exec(
            'CREATE TABLE kunden(id); INSERT INTO kunden VALUES(1); PRAGMA user_version=' + schema,
          ),
        )
      },
      /Keine NEXUS-Datenbank/,
    ],
    'beschädigt nach dem Upgrade': [
      (f) => {
        fs.copyFileSync(join(whole, name), f)
        const data = fs.readFileSync(f)
        data.fill(0xff, data.length - 200000, data.length - 100000)
        fs.writeFileSync(f, data)
      },
      /beschädigt/,
    ],
    schreibgeschützt: [(f) => fs.chmodSync(f, 0o444), /schreibgeschützt/],
  }
  for (const [label, [apply, message]] of Object.entries(closed)) {
    const dir = profile(source)
    apply(join(dir, name))
    const old = bytes(dir)
    await assert.rejects(start(dir), message, label)
    if (executable) {
      const text = await refused(executable, dir)
      assert.match(text, /Speicher nicht verfügbar/, label)
      assert.match(text, message, label)
      assert.doesNotMatch(text, /locked|not a database|readonly|malformed/, label)
      console.log('Meldung des Programms (' + label + '): ' + text.replace(/\s+/g, ' '))
    }
    assert.ok(bytes(dir).equals(old), label)
    fs.chmodSync(join(dir, name), 0o600)
  }
  console.log('Nicht zu öffnende Profile bleiben unverändert OK')
  console.log('UPGRADE-FAULTS OK')
} finally {
  remove(root)
}
