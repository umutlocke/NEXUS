import { afterEach, describe, expect, it } from 'vitest'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
  lstatSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Changes, type ChangeHooks } from '../core/changes'
import { backupsDir, journalDir, proposalFile } from '../core/change-fs'
import { History } from '../core/history'
import type { Invoke } from '../core/harness'
import type { Snapshot } from '../shared/api'

type ModelFile = { path: string; kind?: 'modify' | 'create'; text: string; rationale?: string }

const ok = { ready: true, version: '1', label: 'Test' }
const providers: Snapshot['providers'] = {
  codex: ok,
  claude: ok,
  ollama: ok,
  studio: ok,
  openai: ok,
  anthropic: ok,
}

type Env = {
  root: string
  baseDir: string
  outside: string
  db: History
  project: string
  agent: string
  changes: Changes
}

let cleanup: (() => void) | undefined
afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

function write(root: string, path: string, text: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}

function model(files: ModelFile[], planFiles?: ModelFile[]): Invoke {
  const planned = planFiles ?? files
  return (async (_provider, prompt) => {
    const request = JSON.parse(prompt) as { schritt: string }
    if (request.schritt === 'plan')
      return JSON.stringify({
        dateien: planned.map((f) => ({
          pfad: f.path,
          art: f.kind === 'create' ? 'neu' : 'bestehend',
          begruendung: f.rationale ?? 'Nötige Anpassung',
        })),
      })
    return JSON.stringify({
      dateien: files.map((f) => ({
        pfad: f.path,
        text: f.text,
        begruendung: f.rationale ?? 'Nötige Anpassung',
      })),
    })
  }) as Invoke
}

function env(
  files: Record<string, string>,
  invoke: Invoke,
  options: { hooks?: ChangeHooks; baseDir?: string; root?: string } = {},
): Env {
  const root = options.root ?? mkdtempSync(join(tmpdir(), 'nexus-change-root-'))
  const baseDir = options.baseDir ?? mkdtempSync(join(tmpdir(), 'nexus-change-data-'))
  const outside = mkdtempSync(join(tmpdir(), 'nexus-change-outside-'))
  for (const [path, text] of Object.entries(files)) write(root, path, text)
  const db = new History(':memory:')
  const { id: project } = db.projects.add(root)[0]
  db.projects.permit(project, () => true)
  const position = String(
    db.team.save({
      type: 'position',
      name: 'Test',
      unit: null,
      policy: {
        online: 'allow',
        review: 'allow',
        context: 'allow',
        contact: 'allow',
        filesRead: 'allow',
        filesEdit: 'allow',
        filesCreate: 'allow',
      },
    }),
  )
  const agent = String(
    db.team.save({
      type: 'agent',
      position,
      name: 'Ada',
      model: 'mini',
      provider: 'codex',
      instructions: '',
    }),
  )
  const changes = new Changes(
    db,
    invoke,
    () => {},
    () => true,
    baseDir,
    options.hooks,
  )
  const previousCleanup = cleanup
  cleanup = () => {
    previousCleanup?.()
    db.close()
    rmSync(root, { recursive: true, force: true })
    rmSync(baseDir, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
  return { root, baseDir, outside, db, project, agent, changes }
}

async function draft(e: Env, files: ModelFile[], planFiles?: ModelFile[]) {
  return e.changes.start(
    {
      project: e.project,
      agent: e.agent,
      task: 'Mehrdatei-Aufgabe',
      instruction: 'Bitte die drei Dateien anpassen.',
    },
    providers,
  )
}

const three = (): ModelFile[] => [
  { path: 'src/a.ts', text: 'const a = 2\n' },
  { path: 'src/b.ts', text: 'const b = 2\n' },
  { path: 'src/c.ts', text: 'const c = 2\n' },
]

describe('J15 Mehrdatei-Vorschläge und Prüfung', () => {
  it('ändert drei Dateien nur als Vorschlag, gruppiert und mit Diff', async () => {
    const e = env(
      { 'src/a.ts': 'const a = 1\n', 'src/b.ts': 'const b = 1\n', 'src/c.ts': 'const c = 1\n' },
      model(three()),
    )
    const proposal = await draft(e, three())
    expect(proposal.files).toHaveLength(3)
    expect(proposal.files.every((f) => f.kind === 'modify')).toBe(true)
    expect(proposal.files.every((f) => f.decision === 'pending')).toBe(true)
    expect(proposal.added).toBe(3)
    expect(proposal.removed).toBe(3)
    expect(proposal.files[0].hunks[0].removed).toEqual(['const a = 1\n'])
    expect(proposal.files[0].hunks[0].added).toEqual(['const a = 2\n'])
    expect(proposal.files[0].rationale).toBe('Nötige Anpassung')
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    expect(readFileSync(join(e.root, 'src/c.ts'), 'utf8')).toBe('const c = 1\n')
    expect(e.db.usage.recent().map((r) => r.source)).toEqual(['Dateivorschlag', 'Dateivorschlag'])
    const list = await e.changes.list({ project: e.project })
    expect(list.groups).toHaveLength(1)
    expect(list.groups[0].task).toBe('Mehrdatei-Aufgabe')
    expect(list.groups[0].agentName).toBe('Ada')
    expect(list.groups[0].proposals[0].fileCount).toBe(3)
    expect(list.problems).toEqual([])
  })

  it('erkennt neue Dateien, Abhängigkeiten und warnt bei getrennten Entscheidungen', async () => {
    const files: ModelFile[] = [
      {
        path: 'src/a.ts',
        text: "import { neu } from './new'\nexport const a = neu()\n",
        rationale: 'Nutzt die neue Hilfsdatei.',
      },
      { path: 'src/new.ts', kind: 'create', text: 'export const neu = () => 1\n' },
    ]
    const e = env({ 'src/a.ts': 'export const a = 1\n' }, model(files))
    const proposal = await draft(e, files)
    expect(proposal.files.find((f) => f.path === 'src/new.ts')?.kind).toBe('create')
    expect(proposal.files.find((f) => f.path === 'src/a.ts')?.kind).toBe('modify')
    expect(proposal.dependencies).toContainEqual(
      expect.objectContaining({ from: 'src/a.ts', to: 'src/new.ts', required: true }),
    )
    await e.changes.decideFile({
      project: e.project,
      id: proposal.id,
      path: 'src/a.ts',
      decision: 'accept',
    })
    const warning = await e.changes.get({ project: e.project, id: proposal.id })
    expect(warning.warnings.some((w) => w.code === 'dependency')).toBe(true)
    await expect(
      e.changes.decideFile({
        project: e.project,
        id: proposal.id,
        path: 'src/new.ts',
        decision: 'reject',
      }),
    ).rejects.toThrow(/Abhängige Änderung/)
    await e.changes.decideFile({
      project: e.project,
      id: proposal.id,
      path: 'src/new.ts',
      decision: 'accept',
    })
    const result = await e.changes.apply({ project: e.project, id: proposal.id })
    expect(result.applied.sort()).toEqual(['src/a.ts', 'src/new.ts'])
    expect(readFileSync(join(e.root, 'src/new.ts'), 'utf8')).toBe('export const neu = () => 1\n')
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toContain("from './new'")
  })

  it('wählt einzelne Änderungsblöcke sicher aus und verweigert ungültige Auswahl', async () => {
    const original = 'one\ntwo\nthree\nfour\nfive\n'
    const proposed = 'ONE\ntwo\nthree\nfour\nFIVE\n'
    const e = env({ 'src/a.ts': original }, model([{ path: 'src/a.ts', text: proposed }]))
    const proposal = await draft(e, [{ path: 'src/a.ts', text: proposed }])
    const file = proposal.files[0]
    expect(file.hunks).toHaveLength(2)
    await expect(
      e.changes.selectHunks({
        project: e.project,
        id: proposal.id,
        path: 'src/a.ts',
        hunks: [],
      }),
    ).rejects.toThrow(/Mindestens/)
    await expect(
      e.changes.selectHunks({
        project: e.project,
        id: proposal.id,
        path: 'src/a.ts',
        hunks: [9],
      }),
    ).rejects.toThrow(/Unbekannter/)
    const selected = await e.changes.selectHunks({
      project: e.project,
      id: proposal.id,
      path: 'src/a.ts',
      hunks: [0],
    })
    expect(selected.files[0].effectiveText).toBe('ONE\ntwo\nthree\nfour\nfive\n')
    expect(selected.files[0].added).toBe(1)
    expect(selected.files[0].removed).toBe(1)
    await e.changes.decideProposal({
      project: e.project,
      id: proposal.id,
      decision: 'accept',
    })
    await e.changes.apply({ project: e.project, id: proposal.id })
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('ONE\ntwo\nthree\nfour\nfive\n')
  })

  it('erlaubt erneute Bearbeitung und Ablehnung des gesamten Vorschlags', async () => {
    const e = env(
      { 'src/a.ts': 'alt\n' },
      model([{ path: 'src/a.ts', text: 'neu\n', rationale: 'Erster Grund' }]),
    )
    const proposal = await draft(e, [{ path: 'src/a.ts', text: 'neu\n' }])
    await e.changes.editFile({
      project: e.project,
      id: proposal.id,
      path: 'src/a.ts',
      text: 'neu2\n',
      rationale: 'Zweiter Grund',
    })
    const edited = await e.changes.get({ project: e.project, id: proposal.id })
    expect(edited.files[0].proposedText).toBe('neu2\n')
    expect(edited.files[0].rationale).toBe('Zweiter Grund')
    expect(edited.files[0].decision).toBe('pending')
    await expect(
      e.changes.editFile({
        project: e.project,
        id: proposal.id,
        path: 'src/a.ts',
        text: 'alt\n',
        rationale: 'Leer',
      }),
    ).rejects.toThrow(/Keine Änderung/)
    const rejected = await e.changes.decideProposal({
      project: e.project,
      id: proposal.id,
      decision: 'reject',
    })
    expect(rejected.state).toBe('rejected')
    expect(rejected.files[0].decision).toBe('reject')
    const reopened = await e.changes.reopen({ project: e.project, id: proposal.id })
    expect(reopened.state).toBe('open')
    expect(reopened.files[0].decision).toBe('pending')
  })

  it('prüft Freigabe, erlaubte Dateiliste und Rechte je Datei', async () => {
    let called = false
    const denied = env({ 'src/a.ts': 'alt\n' }, (async () => {
      called = true
      return '{}'
    }) as Invoke)
    denied.db.projects.permit(denied.project, () => true)
    await expect(draft(denied, [{ path: 'src/a.ts', text: 'neu\n' }])).rejects.toThrow(
      /freischalten/,
    )
    denied.db.projects.permit(denied.project, () => true)
    const d2 = new Changes(
      denied.db,
      model([{ path: 'src/a.ts', text: 'neu\n' }]),
      () => {},
      () => false,
      denied.baseDir,
    )
    await expect(
      d2.start(
        { project: denied.project, agent: denied.agent, task: 'T', instruction: 'Bitte ändern.' },
        providers,
      ),
    ).rejects.toThrow(/Freigabe abgelehnt/)
    expect(called).toBe(false)
    const limited = env(
      { 'src/a.ts': 'alt\n', 'src/b.ts': 'b alt\n' },
      model([{ path: 'src/b.ts', text: 'b neu\n' }]),
    )
    await expect(
      limited.changes.start(
        {
          project: limited.project,
          agent: limited.agent,
          task: 'T',
          instruction: 'Bitte ändern.',
          paths: ['src/a.ts'],
        },
        providers,
      ),
    ).rejects.toThrow(/nicht freigegeben/)
    const noRight = env(
      { 'src/a.ts': 'alt\n' },
      model([{ path: 'src/neu.ts', kind: 'create', text: 'neu\n' }]),
    )
    const role = noRight.db.team.list().positions[0]
    noRight.db.rights.set(noRight.project, role.id, 'filesCreate', 'deny')
    await expect(
      noRight.changes.start(
        { project: noRight.project, agent: noRight.agent, task: 'T', instruction: 'Bitte ändern.' },
        providers,
      ),
    ).rejects.toThrow(/verbietet.*Dateien anlegen/)
  })

  it('begrenzt Dateianzahl und Gesamtgröße', async () => {
    const files = Array.from({ length: 13 }, (_, i) => ({
      path: `src/f${i}.ts`,
      text: 'x\n',
    }))
    const existing: Record<string, string> = {}
    for (const f of files) existing[f.path] = 'alt\n'
    const e = env(existing, model(files))
    await expect(draft(e, files)).rejects.toThrow(/Ungültiger Vorschlag|Dateianzahl/)
    const big = env(
      { 'src/a.ts': 'alt\n' },
      model([{ path: 'src/a.ts', text: 'x'.repeat(256 * 1024 + 1) }]),
    )
    await expect(draft(big, [{ path: 'src/a.ts', text: 'x' }])).rejects.toThrow(/256 KiB/)
  })
})

describe('J15c Sicherheits- und Übernahmefälle', () => {
  it('meldet Konflikt in der zweiten Datei vor der ersten Schreiboperation', async () => {
    const e = env(
      { 'src/a.ts': 'const a = 1\n', 'src/b.ts': 'const b = 1\n', 'src/c.ts': 'const c = 1\n' },
      model(three()),
    )
    const proposal = await draft(e, three())
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    writeFileSync(join(e.root, 'src/b.ts'), 'extern\n')
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow(
      /Konflikt: src\/b\.ts/,
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('extern\n')
    expect(readFileSync(join(e.root, 'src/c.ts'), 'utf8')).toBe('const c = 1\n')
    const history = await e.changes.historyList({ project: e.project })
    expect(history).toEqual([])
  })

  it('verweigert Übernahme ohne Schreibrecht des Projekts oder einer Datei', async () => {
    const e = env(
      { 'src/a.ts': 'const a = 1\n', 'src/b.ts': 'const b = 1\n' },
      model([
        { path: 'src/a.ts', text: 'const a = 2\n' },
        { path: 'src/b.ts', text: 'const b = 2\n' },
      ]),
    )
    const proposal = await e.changes.start(
      { project: e.project, agent: e.agent, task: 'T', instruction: 'Bitte ändern.' },
      providers,
    )
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    chmodSync(join(e.root, 'src/b.ts'), 0o444)
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow(
      /Keine Schreibberechtigung: src\/b\.ts/,
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    chmodSync(join(e.root, 'src/b.ts'), 0o644)
    e.db.projects.permit(e.project, () => true)
    await expect(draft(e, three())).rejects.toThrow(/freischalten/)
  })

  it('erkennt externe Änderung zwischen Vorschau und Übernahme', async () => {
    const e = env(
      { 'src/a.ts': 'alt\n', 'src/b.ts': 'alt\n' },
      model([
        { path: 'src/a.ts', text: 'neu\n' },
        { path: 'src/b.ts', text: 'neu\n' },
      ]),
    )
    const proposal = await draft(e, [
      { path: 'src/a.ts', text: 'neu\n' },
      { path: 'src/b.ts', text: 'neu\n' },
    ])
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    const changed = await e.changes.get({ project: e.project, id: proposal.id })
    expect(changed.warnings.some((w) => w.code === 'external')).toBe(false)
    writeFileSync(join(e.root, 'src/b.ts'), 'neu extern\n')
    const stale = await e.changes.get({ project: e.project, id: proposal.id })
    expect(stale.warnings.some((w) => w.code === 'external')).toBe(true)
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow(
      /Konflikt/,
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('alt\n')
  })

  it('bricht während der Übernahme ab und stellt alle Dateien wieder her', async () => {
    let service: Changes | undefined
    const hooks: ChangeHooks = {
      beforeWrite: ({ index }) => {
        if (index === 1) void service?.cancel({ project: projectId! })
      },
    }
    let projectId: string | undefined
    const e = env(
      { 'src/a.ts': 'const a = 1\n', 'src/b.ts': 'const b = 1\n', 'src/c.ts': 'const c = 1\n' },
      model(three()),
      { hooks },
    )
    projectId = e.project
    service = e.changes
    const proposal = await draft(e, three())
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow(
      /abgebrochen/,
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    expect(readFileSync(join(e.root, 'src/c.ts'), 'utf8')).toBe('const c = 1\n')
    const history = await e.changes.historyList({ project: e.project })
    expect(history[0].state).toBe('rolled_back')
    const after = await e.changes.get({ project: e.project, id: proposal.id })
    expect(after.state).toBe('open')
  })

  it('stellt nach Absturz beim Neustart den Originalstand wieder her', async () => {
    let crash = true
    const e = env(
      { 'src/a.ts': 'const a = 1\n', 'src/b.ts': 'const b = 1\n', 'src/c.ts': 'const c = 1\n' },
      model(three()),
      {
        hooks: {
          afterWrite: ({ index }) => {
            if (crash && index === 0) {
              const error = new Error('Simulierter Absturz')
              error.name = 'SimulatedCrash'
              throw error
            }
          },
        },
      },
    )
    const proposal = await draft(e, three())
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow(
      /Simulierter Absturz/,
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 2\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    crash = false
    const restarted = new Changes(
      e.db,
      model(three()),
      () => {},
      () => true,
      e.baseDir,
    )
    const reports = await restarted.recover({ project: e.project })
    expect(reports).toContainEqual(
      expect.objectContaining({ project: e.project, state: 'rolled_back' }),
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    const reopened = await restarted.get({ project: e.project, id: proposal.id })
    expect(reopened.state).toBe('open')
    const history = await restarted.historyList({ project: e.project })
    expect(history[0].state).toBe('rolled_back')
    await restarted.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    const result = await restarted.apply({ project: e.project, id: proposal.id })
    expect(result.applied).toHaveLength(3)
    expect(readFileSync(join(e.root, 'src/c.ts'), 'utf8')).toBe('const c = 2\n')
  })

  it('meldet fehlgeschlagene Wiederherstellung und blockiert weitere Übernahme', async () => {
    const e = env(
      { 'src/a.ts': 'const a = 1\n', 'src/b.ts': 'const b = 1\n' },
      model([
        { path: 'src/a.ts', text: 'const a = 2\n' },
        { path: 'src/b.ts', text: 'const b = 2\n' },
      ]),
      {
        hooks: {
          afterWrite: ({ index }) => {
            if (index === 0) {
              const error = new Error('Absturz')
              error.name = 'SimulatedCrash'
              throw error
            }
          },
        },
      },
    )
    const proposal = await draft(e, [
      { path: 'src/a.ts', text: 'const a = 2\n' },
      { path: 'src/b.ts', text: 'const b = 2\n' },
    ])
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow()
    const journalName = readdirSync(journalDir(e.baseDir, e.project)).find((n) =>
      n.endsWith('.json'),
    )!
    const operation = journalName.slice(0, -5)
    unlinkSync(join(backupsDir(e.baseDir, e.project, operation), '0.bak'))
    const restarted = new Changes(
      e.db,
      model(three()),
      () => {},
      () => true,
      e.baseDir,
    )
    const reports = await restarted.recover({ project: e.project })
    expect(reports).toContainEqual(expect.objectContaining({ operation, state: 'recovery_failed' }))
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 2\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    const history = await restarted.historyList({ project: e.project })
    expect(history[0].state).toBe('recovery_failed')
    const writer = new Changes(
      e.db,
      model([
        { path: 'src/a.ts', text: 'const a = 3\n' },
        { path: 'src/b.ts', text: 'const b = 3\n' },
      ]),
      () => {},
      () => true,
      e.baseDir,
    )
    const fresh = await writer.start(
      { project: e.project, agent: e.agent, task: 'Neu', instruction: 'Bitte ändern.' },
      providers,
    )
    await writer.decideProposal({ project: e.project, id: fresh.id, decision: 'accept' })
    await expect(writer.apply({ project: e.project, id: fresh.id })).rejects.toThrow(
      /Wiederherstellung/,
    )
  })

  it('trennt Projekte bei Projektwechsel und Manipulation', async () => {
    const a = env({ 'src/a.ts': 'a alt\n' }, model([{ path: 'src/a.ts', text: 'a neu\n' }]))
    const otherRoot = mkdtempSync(join(tmpdir(), 'nexus-change-other-'))
    write(otherRoot, 'src/a.ts', 'b alt\n')
    const { id: other } = a.db.projects.add(otherRoot)[0]
    a.db.projects.permit(other, () => true)
    const proposal = await draft(a, [{ path: 'src/a.ts', text: 'a neu\n' }])
    await expect(a.changes.get({ project: other, id: proposal.id })).rejects.toThrow(
      /nicht gefunden/,
    )
    await a.changes.decideProposal({ project: a.project, id: proposal.id, decision: 'accept' })
    await expect(a.changes.apply({ project: other, id: proposal.id })).rejects.toThrow(
      /nicht gefunden/,
    )
    expect(readFileSync(join(otherRoot, 'src/a.ts'), 'utf8')).toBe('b alt\n')
    await a.changes.apply({ project: a.project, id: proposal.id })
    expect(readFileSync(join(otherRoot, 'src/a.ts'), 'utf8')).toBe('b alt\n')
    expect(readFileSync(join(a.root, 'src/a.ts'), 'utf8')).toBe('a neu\n')
    rmSync(otherRoot, { recursive: true, force: true })
  })

  it('sperrt manipulierte Pfade, sensible Namen und Symlinks', async () => {
    const bad = [
      { path: '../ausbruch.ts', kind: 'create' as const, text: 'x\n' },
      { path: 'src/../../ausbruch.ts', kind: 'create' as const, text: 'x\n' },
      { path: '.env', kind: 'create' as const, text: 'x\n' },
      { path: 'src\\b.ts', kind: 'create' as const, text: 'x\n' },
    ]
    for (const file of bad) {
      const e = env({ 'src/a.ts': 'alt\n' }, model([file]))
      await expect(draft(e, [file])).rejects.toThrow(/Pfad|zugelassen/)
      expect(() => lstatSync(join(dirname(e.root), 'ausbruch.ts'))).toThrow()
    }
    const e = env(
      { 'src/a.ts': 'alt\n', 'src/b.ts': 'b alt\n' },
      model([{ path: 'src/a.ts', text: 'neu\n' }]),
    )
    symlinkSync(e.outside, join(e.root, 'verknuepft'))
    writeFileSync(join(e.outside, 'geheim.txt'), 'geheim')
    const linked = await e.changes
      .start(
        {
          project: e.project,
          agent: e.agent,
          task: 'Link',
          instruction: 'Bitte ändern.',
          paths: ['verknuepft/geheim.txt'],
        },
        providers,
      )
      .catch((error: Error) => error)
    expect(String(linked)).toMatch(/Verknüpfungen|Hardlinks|Pfad/)
    symlinkSync(join(e.outside, 'geheim.txt'), join(e.root, 'src/link.ts'))
    const linkFile = model([{ path: 'src/link.ts', text: 'neu\n' }])
    const e2 = env({ 'src/a.ts': 'alt\n' }, linkFile)
    symlinkSync(join(e2.outside, 'geheim.txt'), join(e2.root, 'src/link.ts'))
    writeFileSync(join(e2.outside, 'geheim.txt'), 'geheim')
    await expect(draft(e2, [{ path: 'src/link.ts', text: 'neu\n' }])).rejects.toThrow(
      /Pfad nicht zugelassen|Verknüpfungen/,
    )
  })

  it('verhindert Teilübernahme bei normalem Schreibfehler und stellt Zurückgenommenes vollständig her', async () => {
    let fail = true
    const e = env(
      { 'src/a.ts': 'const a = 1\nconst x = 1\n', 'src/b.ts': 'const b = 1\n' },
      model([
        { path: 'src/a.ts', text: 'const a = 10\nconst x = 1\n' },
        { path: 'src/b.ts', text: 'const b = 10\n' },
      ]),
      {
        hooks: {
          beforeWrite: ({ index }) => {
            if (fail && index === 1) throw Error('Schreibfehler simuliert')
          },
        },
      },
    )
    const proposal = await draft(e, [
      { path: 'src/a.ts', text: 'const a = 10\nconst x = 1\n' },
      { path: 'src/b.ts', text: 'const b = 10\n' },
    ])
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow(
      /Schreibfehler simuliert/,
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 1\nconst x = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    fail = false
    const applied = await e.changes.apply({ project: e.project, id: proposal.id })
    expect(applied.applied).toEqual(['src/a.ts', 'src/b.ts'])
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 10\nconst x = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 10\n')
    const history = await e.changes.historyList({ project: e.project })
    expect(history[0].state).toBe('applied')
    expect(history[0].undoable).toBe(true)
    const undone = await e.changes.undo({ project: e.project })
    expect(undone.restored.sort()).toEqual(['src/a.ts', 'src/b.ts'])
    expect(undone.removed).toEqual([])
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('const a = 1\nconst x = 1\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('const b = 1\n')
    const after = await e.changes.get({ project: e.project, id: proposal.id })
    expect(after.state).toBe('undone')
    expect((await e.changes.historyList({ project: e.project }))[0].state).toBe('undone')
  })

  it('nimmt auch neue Dateien zurück und verweigert Rücknahme bei externer Änderung', async () => {
    const files: ModelFile[] = [
      { path: 'src/a.ts', text: 'neu\n' },
      { path: 'src/neu.ts', kind: 'create', text: 'export const x = 1\n' },
    ]
    const e = env({ 'src/a.ts': 'alt\n' }, model(files))
    const proposal = await draft(e, files)
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    const applied = await e.changes.apply({ project: e.project, id: proposal.id })
    expect(readFileSync(join(e.root, 'src/neu.ts'), 'utf8')).toBe('export const x = 1\n')
    writeFileSync(join(e.root, 'src/a.ts'), 'extern geändert\n')
    await expect(e.changes.undo({ project: e.project })).rejects.toThrow(/Rücknahme nicht möglich/)
    expect(readFileSync(join(e.root, 'src/neu.ts'), 'utf8')).toBe('export const x = 1\n')
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('extern geändert\n')
    writeFileSync(join(e.root, 'src/a.ts'), 'neu\n')
    const undone = await e.changes.undo({ project: e.project, operation: applied.operation })
    expect(undone.removed).toEqual(['src/neu.ts'])
    expect(undone.restored).toEqual(['src/a.ts'])
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('alt\n')
    expect(() => lstatSync(join(e.root, 'src/neu.ts'))).toThrow()
  })

  it('sperrt nach der Vorschau ausgetauschte Verknüpfungen bei der Übernahme', async () => {
    const e = env(
      { 'src/a.ts': 'a alt\n', 'src/b.ts': 'b alt\n' },
      model([
        { path: 'src/a.ts', text: 'a neu\n' },
        { path: 'src/b.ts', text: 'b neu\n' },
      ]),
    )
    const proposal = await draft(e, [
      { path: 'src/a.ts', text: 'a neu\n' },
      { path: 'src/b.ts', text: 'b neu\n' },
    ])
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    writeFileSync(join(e.outside, 'ziel.txt'), 'fremd\n')
    unlinkSync(join(e.root, 'src/b.ts'))
    symlinkSync(join(e.outside, 'ziel.txt'), join(e.root, 'src/b.ts'))
    await expect(e.changes.apply({ project: e.project, id: proposal.id })).rejects.toThrow(
      /Verknüpfungen|gesperrt/,
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('a alt\n')
    expect(readFileSync(join(e.outside, 'ziel.txt'), 'utf8')).toBe('fremd\n')
    expect((await e.changes.historyList({ project: e.project })).length).toBe(0)
  })

  it('erholt sich nach fehlgeschlagener Rücknahme kontrolliert', async () => {
    let failRestore = true
    const hooks: ChangeHooks = {
      beforeRestore: ({ phase }) => {
        if (failRestore && (phase === 'undo' || phase === 'recover'))
          throw Error('Wiederherstellung simuliert fehlgeschlagen')
      },
    }
    const e = env(
      { 'src/a.ts': 'a alt\n', 'src/b.ts': 'b alt\n' },
      model([
        { path: 'src/a.ts', text: 'a neu\n' },
        { path: 'src/b.ts', text: 'b neu\n' },
      ]),
      { hooks },
    )
    const proposal = await draft(e, [
      { path: 'src/a.ts', text: 'a neu\n' },
      { path: 'src/b.ts', text: 'b neu\n' },
    ])
    await e.changes.decideProposal({ project: e.project, id: proposal.id, decision: 'accept' })
    const applied = await e.changes.apply({ project: e.project, id: proposal.id })
    await expect(e.changes.undo({ project: e.project })).rejects.toThrow(
      /Wiederherstellung unvollständig/,
    )
    const failed = await e.changes.historyList({ project: e.project })
    expect(failed[0].state).toBe('recovery_failed')
    expect(failed[0].undoable).toBe(false)
    failRestore = false
    const restarted = new Changes(
      e.db,
      model([]),
      () => {},
      () => true,
      e.baseDir,
    )
    const reports = await restarted.recover({ project: e.project })
    expect(reports).toContainEqual(
      expect.objectContaining({ operation: applied.operation, state: 'rolled_back' }),
    )
    expect(readFileSync(join(e.root, 'src/a.ts'), 'utf8')).toBe('a alt\n')
    expect(readFileSync(join(e.root, 'src/b.ts'), 'utf8')).toBe('b alt\n')
    const after = await restarted.get({ project: e.project, id: proposal.id })
    expect(after.state).toBe('undone')
    expect((await restarted.historyList({ project: e.project }))[0].state).toBe('rolled_back')
  })

  it('verweigert beschädigte Vorschlagsdateien und zeigt kein stilles Ergebnis', async () => {
    const e = env({ 'src/a.ts': 'alt\n' }, model([{ path: 'src/a.ts', text: 'neu\n' }]))
    const proposal = await draft(e, [{ path: 'src/a.ts', text: 'neu\n' }])
    writeFileSync(proposalFile(e.baseDir, e.project, proposal.id), '{kaputt')
    await expect(e.changes.get({ project: e.project, id: proposal.id })).rejects.toThrow(
      /beschädigt/,
    )
    const list = await e.changes.list({ project: e.project })
    expect(list.problems.some((p) => p.file === proposal.id + '.json')).toBe(true)
  })
})
