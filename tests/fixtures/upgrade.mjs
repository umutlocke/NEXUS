// Artificial rows in the format of the older version. They replace answers that would need a model.
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

// Older than one day, so the activity of the last 24 hours stays empty.
const day = Date.UTC(2026, 0, 15, 12)
export const long = 'Länge ä ß 🚀 "Zitat" \\ \r\n'.repeat(1800)

export function open(file, work, options = {}) {
  const db = new DatabaseSync(file, options)
  try {
    return work(db)
  } finally {
    db.close()
  }
}
const tables = (db) =>
  db
    .prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")
    .all()
    .map((r) => String(r.name))
    // The index tables of the search belong to SQLite. Their content is read through note_index.
    .filter((name) => !/^(sqlite_|note_index_)/.test(name))
const columns = (db, table) => db.prepare(`PRAGMA table_info("${table}")`).all()

/** Writes only what the older version knows. Returns false if the table does not exist there. */
function insert(db, table, row) {
  const known = columns(db, table).map((c) => String(c.name))
  if (!known.length) return false
  const unknown = Object.keys(row).filter((key) => !known.includes(key))
  assert.deepEqual(unknown, [], table + ' hat in dieser Version andere Spalten')
  const keys = Object.keys(row)
  db.prepare(`INSERT INTO "${table}"(${keys.join()}) VALUES(${keys.map(() => '?').join()})`).run(
    ...Object.values(row),
  )
  return true
}
const letter = (room, agent, body, more = {}) => ({
  id: randomUUID(),
  room,
  sender: agent?.id ?? 'user',
  name: agent?.name ?? 'Du',
  body,
  created: day,
  kind: agent ? 'answer' : 'message',
  model: agent?.model ?? '',
  priority: 'normal',
  reply: null,
  task: '',
  ...more,
})

/** Finished runs, chats, a task with a long history and every table the version has. */
export function seedRows(file, { agent, room, project }) {
  return open(file, (db) => {
    const ids = { runs: [], letters: [] }
    const run = (title, mode, state, error, messages) => {
      const id = randomUUID()
      const created = day + ids.runs.length
      insert(db, 'runs', { id, created, title, author: 'codex', mode, state, error })
      for (const [sender, body] of messages)
        insert(db, 'messages', { run_id: id, sender, body, created })
      ids.runs.push(id)
      return id
    }
    const first = run('Erster Auftrag', 'direct', 'done', '', [
      ['user', 'Frage mit Umlaut ä und 🚀'],
      ['codex', long],
    ])
    run('Geprüfter Auftrag', 'review', 'done', '', [
      ['user', 'Bitte prüfen'],
      ['codex', 'Entwurf'],
      ['claude', 'Prüfung\n\n```ts\nconst a = 1\n```'],
    ])
    run('Fehlgeschlagen', 'direct', 'failed', 'Künstlicher Fehler', [['user', 'Ohne Antwort']])
    const child = run('Folgefrage', 'direct', 'done', '', [
      ['user', 'Und weiter?'],
      ['codex', 'Fortsetzung'],
    ])
    insert(db, 'continuations', { child, source: first, senders: '["codex"]' })
    insert(db, 'run_agents', {
      run: first,
      profiles: JSON.stringify({ codex: { ...agent, role: 'Testrolle' } }),
    })
    insert(db, 'run_notes', { run: first, refs: '[]' })
    insert(db, 'review_starts', { run: ids.runs[1], at: day })

    for (let i = 0; i < 30; i++) {
      const question = letter(room, null, 'Frage ' + i + ' ä 🚀')
      const answer = letter(room, agent, i ? 'Antwort ' + i : long, { reply: question.id })
      question.task = answer.task = question.id
      insert(db, 'letters', question)
      insert(db, 'deliveries', {
        message: question.id,
        target: agent.id,
        state: ['done', 'failed', 'stopped', 'paused'][i % 4],
        error: i % 4 ? 'Künstlicher Zustand' : '',
      })
      insert(db, 'letters', answer)
      if (!i)
        insert(db, 'chat_plans', {
          task: question.id,
          plan: JSON.stringify({ targets: [agent.id], maxCalls: 2, seconds: 30 }),
        })
      ids.letters.push(question.id, answer.id)
    }

    // A card that already has a history, based on a card the older version has written itself.
    const [{ data }] = db.prepare('SELECT data FROM tasks ORDER BY rowid LIMIT 1').all()
    ids.task = randomUUID()
    const task = {
      ...JSON.parse(String(data)),
      id: ids.task,
      version: 42,
      title: 'Karte mit Verlauf',
      state: 'Abgeschlossen',
      progress: 100,
      result: long.slice(0, 40000),
      updated: day,
      events: Array.from({ length: 200 }, (_, i) => ({
        time: day + i,
        text: 'Schritt ' + i,
        kind: 'Beitrag',
        body: 'Zwischenergebnis ä 🚀 ' + i,
      })),
    }
    insert(db, 'tasks', { id: ids.task, version: 42, data: JSON.stringify(task) })

    const filled = {
      model_calls: {
        source: 'Direkt',
        item: first,
        project: project ?? '',
        provider: 'codex',
        model: 'test',
        started: day,
        ms: 1200,
        state: 'beendet',
        tokens: 100,
        usd: 0.5,
      },
      secret_refs: { slot: 'openai', id: randomUUID(), saved: day },
      onboarding_templates: {
        id: randomUUID(),
        name: 'Eigene Vorlage',
        data: '{"units":[],"roles":[]}',
      },
    }
    for (const [table, row] of Object.entries(filled)) insert(db, table, row)
    if (columns(db, 'call_ratings').length)
      db.exec('INSERT INTO call_ratings SELECT id,1,0,1 FROM model_calls')
    if (project)
      insert(db, 'worktrees', {
        id: randomUUID(),
        project,
        agent: agent.id,
        agent_name: agent.name,
        task: 'Künstlich',
        branch: 'nexus/test',
        path: 'Z:\\nicht-vorhanden\\' + randomUUID(),
        state: 'removed',
        created: day,
        updated: day,
      })
    return ids
  })
}

/** What a version leaves behind when its process ends during work. */
export function seedCrash(file, { agent, room }) {
  return open(file, (db) => {
    const run = randomUUID()
    insert(db, 'runs', {
      id: run,
      created: day + 100,
      title: 'Abgestürzt',
      author: 'codex',
      mode: 'direct',
      state: 'running',
      error: '',
    })
    insert(db, 'messages', { run_id: run, sender: 'user', body: 'Offen', created: day })
    const open = letter(room, null, 'Nicht zugestellt')
    open.task = open.id
    insert(db, 'letters', open)
    insert(db, 'deliveries', { message: open.id, target: agent.id, state: 'running', error: '' })
    const waiting = letter(room, null, 'Noch in der Schlange')
    waiting.task = waiting.id
    insert(db, 'letters', waiting)
    insert(db, 'deliveries', { message: waiting.id, target: agent.id, state: 'queued', error: '' })

    const [{ data }] = db.prepare('SELECT data FROM tasks ORDER BY rowid LIMIT 1').all()
    const task = {
      ...JSON.parse(String(data)),
      id: randomUUID(),
      title: 'Karte im Ablauf',
      state: 'In Bearbeitung',
      checkpoint: { plan: '{}', active: true },
      updated: day,
    }
    insert(db, 'tasks', { id: task.id, version: task.version, data: JSON.stringify(task) })
    insert(db, 'model_calls', {
      source: 'Direkt',
      item: run,
      project: '',
      provider: 'codex',
      model: 'test',
      started: day,
      state: 'läuft',
    })
    for (const state of ['läuft', 'wartet'])
      insert(db, 'jobs', {
        id: randomUUID(),
        kind: 'Auftrag',
        item: state === 'läuft' ? run : randomUUID(),
        project: '',
        state,
        created: day,
      })
    return { run, task: task.id }
  })
}

/** Every row of every table by its rowid. */
export const dump = (file) =>
  open(
    file,
    (db) => {
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
      return Object.fromEntries(
        tables(db).map((name) => [
          name,
          new Map(
            db
              .prepare(`SELECT rowid "#",* FROM "${name}" ORDER BY rowid`)
              .all()
              .map(({ '#': key, ...row }) => [key, row]),
          ),
        ]),
      )
    },
    { readOnly: true },
  )
export const readSchema = (file) =>
  open(file, (db) => db.prepare('PRAGMA user_version').get().user_version, { readOnly: true })

/** Columns, indexes and triggers. Added columns may stand in another order. */
export const shape = (file) =>
  open(
    file,
    (db) => ({
      tables: Object.fromEntries(
        tables(db).map((name) => [
          name,
          columns(db, name)
            .map((c) => [c.name, c.type, c.notnull, c.dflt_value, c.pk].join('|'))
            .sort(),
        ]),
      ),
      rest: db
        .prepare(
          "SELECT type,name,sql FROM sqlite_schema WHERE type<>'table' AND sql IS NOT NULL ORDER BY name",
        )
        .all()
        .map((r) => [r.type, r.name, String(r.sql).replace(/\s+/g, ' ')].join(' ')),
    }),
    { readOnly: true },
  )

const interrupted = {
  runs: (row) =>
    row.state === 'running' && {
      ...row,
      state: 'stopped',
      error: 'Beim letzten Beenden unterbrochen.',
    },
  deliveries: (row) =>
    ['running', 'queued'].includes(row.state) && {
      ...row,
      state: 'paused',
      error: 'Beim Beenden unterbrochen. Zustellung prüfen.',
    },
  model_calls: (row) => row.state === 'läuft' && { ...row, state: 'unterbrochen' },
}
/**
 * Fails for every lost, added or changed row of the older version. Only the documented repair of
 * interrupted work is accepted.
 */
export function assertKept(before, after) {
  for (const [table, rows] of Object.entries(before)) {
    // Runtime list of started programs. NEXUS updates it on every start.
    if (table === 'processes') continue
    assert.ok(after[table], 'Tabelle fehlt: ' + table)
    assert.deepEqual([...after[table].keys()], [...rows.keys()], 'Zeilen in ' + table)
    for (const [key, row] of rows) {
      const now = after[table].get(key)
      const same = Object.fromEntries(Object.keys(row).map((column) => [column, now[column]]))
      let want = interrupted[table]?.(row) || row
      if (table === 'jobs' && ['läuft', 'wartet'].includes(row.state)) {
        // The end is stored in full seconds.
        assert.ok(now.ended >= Math.floor(row.created / 1000) * 1000)
        assert.ok(now.reason.startsWith('NEXUS wurde'))
        want = { ...row, state: 'pausiert', reason: now.reason, ended: now.ended }
      }
      if (table === 'tasks') {
        const [old, next] = [row, now].map((r) => JSON.parse(r.data))
        if (old.checkpoint?.active) {
          assert.deepEqual(next.events.slice(0, old.events.length), old.events)
          assert.equal(next.events.length, old.events.length + 1)
          const { version, updated } = next
          assert.ok(version === old.version + 1 && updated > old.updated)
          assert.deepEqual(next, {
            ...old,
            version,
            updated,
            events: next.events,
            state: 'Wartet auf Benutzer',
            checkpoint: {
              plan: old.checkpoint.plan,
              active: false,
              ...(old.checkpoint.outage && { outage: old.checkpoint.outage }),
            },
            // Use without a confirmed answer is unknown. The time is checked against the limit.
            ...(old.checkpoint.inFlight && {
              meter: { calls: old.meter.calls, ms: next.meter.ms },
            }),
          })
          if (old.checkpoint.inFlight)
            assert.ok(next.meter.ms >= old.meter.ms && next.meter.ms <= old.seconds * 1000)
          want = { ...row, version, data: now.data }
        }
      }
      assert.deepEqual(same, want, table + ' · Zeile ' + key)
    }
  }
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/** Ends only the program that was started here, together with its own child processes. */
export async function endProgram(child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const gone = once(child, 'exit')
  if (process.platform === 'win32')
    spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true })
  // taskkill may give up if one of the child processes ends at the same moment.
  child.kill('SIGKILL')
  await gone
}
/** Starts a packaged program that must not open the profile. Returns the text of its message. */
export async function refused(executable, dir) {
  if (process.platform !== 'win32') throw Error('Die Meldung lässt sich nur unter Windows lesen.')
  const child = spawn(executable, ['--smoke', '--user-data-dir=' + dir], { stdio: 'ignore' })
  const script = `
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    Add-Type -Namespace Nexus -Name Win -MemberDefinition '
      [DllImport("user32.dll", CharSet = CharSet.Unicode)]
      public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string name, string title);
      [DllImport("user32.dll")]
      public static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);'
    # The main window of the process may be a helper of Windows, so look for the dialog itself.
    $h = [IntPtr]::Zero
    $id = 0
    do {
      $h = [Nexus.Win]::FindWindowEx([IntPtr]::Zero, $h, '#32770', [NullString]::Value)
      if ($h -eq [IntPtr]::Zero) { exit 3 }
      [void][Nexus.Win]::GetWindowThreadProcessId($h, [ref]$id)
    } while ($id -ne ${child.pid})
    $w = [Windows.Automation.AutomationElement]::FromHandle($h)
    $w.Current.Name
    $w.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name }`
  try {
    const end = Date.now() + 20000
    while (Date.now() < end) {
      if (child.exitCode !== null) throw Error('Programm beendet ohne Meldung: ' + child.exitCode)
      const { status, stdout } = spawnSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { encoding: 'utf8', windowsHide: true },
      )
      if (!status && stdout.trim()) return stdout.trim()
      await wait(200)
    }
    throw Error('Keine Meldung des Programms.')
  } finally {
    await endProgram(child)
  }
}
