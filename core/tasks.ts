import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { saveTask, decision, scope, fields, type Task, type Trace } from '../shared/tasks'

function read(data: unknown): Task {
  const task = JSON.parse(String(data))
  return { ...task, ...fields(task) }
}
export class Tasks {
  constructor(private db: DatabaseSync) {
    db.exec(
      'CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)',
    )
    for (const t of this.list()) {
      const cp = t.checkpoint
      if (!cp?.active) continue
      if (cp.inFlight && t.meter) {
        t.meter.ms += Math.max(0, Date.now() - cp.inFlight)
        delete t.meter.usd
        delete t.meter.tokens
      }
      this.record(
        { ...t, state: 'Wartet auf Benutzer', checkpoint: { plan: cp.plan, active: false } },
        'Nach Neustart pausiert · ausstehende Antwort und Verbrauch prüfen.',
      )
    }
  }
  list(): Task[] {
    return this.db
      .prepare('SELECT data FROM tasks ORDER BY rowid DESC')
      .all()
      .map((row) => read(row.data))
  }
  get(id: string): Task {
    const row = this.db.prepare('SELECT data FROM tasks WHERE id=?').get(id)
    if (!row) throw Error('Aufgabe nicht gefunden.')
    return read(row.data)
  }
  check(t: Pick<Task, 'id' | 'depends'>, ready = true) {
    const queue = [...t.depends],
      seen = new Set<string>()
    while (queue.length) {
      const id = queue.pop()!
      if (id === t.id) throw Error('Zyklische Abhängigkeit.')
      if (seen.has(id)) continue
      seen.add(id)
      const other = this.get(id)
      if (ready && other.state !== 'Abgeschlossen')
        throw Error('Zuerst abschließen · ' + other.title)
      queue.push(...other.depends)
    }
  }
  decide(data: unknown) {
    const { id, version, choice, note, confirmed } = decision.parse(data)
    const t = this.get(id)
    if (
      t.version !== version ||
      t.state !== 'Wartet auf Benutzer' ||
      (!t.readyForApproval && !t.question)
    )
      throw Error('Keine aktuelle Entscheidung.')
    if (choice === 'Freigeben') {
      this.check(t)
      if (
        !confirmed ||
        !t.readyForApproval ||
        t.question ||
        !t.result.trim() ||
        !t.criteria.trim() ||
        (t.reviewer && !t.reviewed)
      )
        throw Error('Kriterien und vollständige Ergebnisse prüfen.')
      t.accepted = true
      t.progress = 100
      t.state = 'Abgeschlossen'
    } else {
      t.state = choice === 'Ablehnen' ? 'Abgebrochen' : 'Geplant'
      t.accepted = false
    }
    t.readyForApproval = false
    t.question = undefined
    return this.record(t, 'Benutzer · ' + choice + ' · ' + note, {
      kind: 'Entscheidung',
      body: note,
    })
  }
  save(data: unknown) {
    const { id, version, form } = saveTask.parse(data)
    const old = id ? this.get(id) : undefined
    if (old?.version !== version) throw Error('Aufgabe wurde geändert. Bitte neu öffnen.')
    if (
      form.owner &&
      !this.db
        .prepare("SELECT 1 FROM agents WHERE id=? AND position IS NOT NULL AND state='active'")
        .get(form.owner)
    )
      throw Error('Profil nicht verfügbar.')
    this.check({ ...form, id: id ?? '' }, form.state === 'Abgeschlossen')
    if (
      old?.state === 'Abgeschlossen' &&
      form.state !== 'Abgeschlossen' &&
      this.list().some((t) => t.state === 'Abgeschlossen' && t.depends.includes(old.id))
    )
      throw Error('Zuerst die abhängige Karte wieder öffnen.')
    if (
      form.reviewer &&
      (form.owner === form.reviewer ||
        !this.db
          .prepare("SELECT 1 FROM agents WHERE id=? AND position IS NOT NULL AND state='active'")
          .get(form.reviewer))
    )
      throw Error('Anderes aktives Prüfprofil wählen.')
    const reviewed = !!old?.reviewed && scope(old) === scope(form) && old.result === form.result
    if (form.state === 'Abgeschlossen' && form.reviewer && !reviewed)
      throw Error('Zuerst Review durchführen.')
    if (
      form.state === 'Abgeschlossen' &&
      old?.meter &&
      (old.state !== 'Abgeschlossen' || old.result !== form.result || scope(old) !== scope(form))
    )
      throw Error('Agentenergebnisse separat freigeben.')
    const pending =
      old?.state === 'Wartet auf Benutzer' &&
      form.state === old.state &&
      scope(old) === scope(form) &&
      form.result === old.result
    if (form.room && !this.db.prepare('SELECT 1 FROM rooms WHERE id=?').get(form.room))
      throw Error('Chat nicht gefunden.')
    if (form.state === 'Abgeschlossen') {
      if (!form.criteria.trim() || !form.accepted || !form.result.trim())
        throw Error('Ergebnis eintragen und Akzeptanzkriterien bestätigen.')
      form.progress = 100
    } else {
      form.accepted = false
      form.progress = Math.min(99, form.progress)
    }
    const task: Task = {
      ...old,
      ...form,
      routing: form.routing,
      reviewed,
      checkpoint:
        old?.checkpoint &&
        form.state === old.state &&
        scope(old) === scope(form) &&
        form.result === old.result
          ? old.checkpoint
          : undefined,
      readyForApproval: pending && old?.readyForApproval,
      question: pending ? old?.question : undefined,
      id: id ?? randomUUID(),
      version: version ?? 0,
      updated: Date.now(),
      events: old?.events ?? [],
    }
    return this.record(task, old ? 'Gespeichert · ' + task.state : 'Erstellt · ' + task.state, {
      kind: 'Benutzer',
    })
  }
  record(task: Task, text: string, trace: Trace = {}) {
    const next = {
      ...task,
      updated: Date.now(),
      version: task.version + 1,
      events: [
        ...task.events,
        {
          time: Date.now(),
          text,
          title: task.title,
          state: task.state,
          meter: task.meter ? { ...task.meter } : undefined,
          ...trace,
        },
      ],
    }
    const result = this.db
      .prepare(
        `INSERT INTO tasks(id,version,data) VALUES(?,?,?)
    ON CONFLICT(id) DO UPDATE SET version=excluded.version,data=excluded.data WHERE tasks.version=?`,
      )
      .run(next.id, next.version, JSON.stringify(next), task.version)
    if (!result.changes) throw Error('Aufgabe wurde geändert. Bitte neu öffnen.')
    return next
  }
}
