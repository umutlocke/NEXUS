import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, opendirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { rules, type Provider, type Right, type Snapshot } from '../shared/api'
import { capabilities } from '../shared/capabilities'
import { local, labels } from '../shared/models'
import { steeringCount } from '../shared/text'
import {
  changeLimits,
  type ChangeDecideAllRequest,
  type ChangeDependency,
  type ChangeEditFileRequest,
  type ChangeFileDecisionRequest,
  type ChangeFileView,
  type ChangeGroup,
  type ChangeJournalView,
  type ChangeList,
  type ChangeListRequest,
  type ChangeProposal,
  type ChangeRef,
  type ChangeSelectHunksRequest,
  type ChangeStartRequest,
  type ChangeWarning,
} from '../shared/changes'
import { applyHunks, diffLines, hunkCounts } from './change-diff'
import {
  hashText,
  journalDir,
  proposalFile,
  proposalsDir,
  readChangeFile,
  readJsonRegular,
  resolveChangePath,
  validChangePath,
  validUuid,
  writeJsonAtomic,
} from './change-fs'
import type { History } from './history'
import type { Invoke } from './harness'
import {
  computeDependencies,
  draftOutput,
  fail,
  maxJournalBytes,
  maxProposalBytes,
  planOutput,
  journalSchema,
  storedProposalSchema,
  type ChangeHooks,
  type StoredFile,
  type StoredJournal,
  type StoredProposal,
} from './change-model'

export class ChangeStore {
  active: Provider | null = null
  protected control?: AbortController
  protected applying = new Map<string, { control: AbortController; operation: string }>()

  constructor(
    protected history: History,
    protected invoke: Invoke,
    protected notify: () => void,
    protected approve: (items: string[]) => boolean,
    protected baseDir: string,
    protected hooks: ChangeHooks = {},
  ) {}

  protected get projects() {
    return this.history.projects
  }

  protected now() {
    return new Date().toISOString()
  }

  protected requireProject(project: string) {
    if (!validUuid(project)) fail('Ungültige Projektkennung.')
    return this.projects.root(project)
  }

  protected requireWritableProject(project: string) {
    this.requireProject(project)
    this.projects.requireWrite(project)
    const listed = this.projects.list().find((p) => p.id === project)
    if (!listed?.writable) fail('Projekt zuerst freischalten.')
    return listed.root
  }

  protected ensureNotApplying(project: string) {
    if (this.applying.has(project)) fail('Übernahme läuft bereits.')
  }

  protected loadStored(project: string, id: string): StoredProposal {
    if (!validUuid(project) || !validUuid(id)) fail('Vorschlag nicht gefunden.')
    const file = proposalFile(this.baseDir, project, id)
    if (!existsSync(file)) fail('Vorschlag nicht gefunden.')
    let raw: unknown
    try {
      raw = readJsonRegular(file, maxProposalBytes)
    } catch (error) {
      throw new Error('Vorschlag beschädigt oder nicht lesbar.', { cause: error })
    }
    let parsed: StoredProposal
    try {
      parsed = storedProposalSchema.parse(raw)
    } catch (error) {
      throw new Error('Vorschlag beschädigt oder nicht lesbar.', { cause: error })
    }
    if (parsed.id !== id || parsed.project !== project) fail('Vorschlag nicht gefunden.')
    this.validateStored(parsed)
    return parsed
  }

  protected tryLoadStored(project: string, id: string): StoredProposal | undefined {
    try {
      return this.loadStored(project, id)
    } catch {
      return undefined
    }
  }

  protected validateStored(stored: StoredProposal) {
    if (!stored.files.length || stored.files.length > changeLimits.files)
      fail('Vorschlag beschädigt: Dateianzahl ungültig.')
    const seen = new Set<string>()
    let total = 0
    let originalTotal = 0
    for (const file of stored.files) {
      if (!validChangePath(file.path) || seen.has(file.path))
        fail('Vorschlag beschädigt: ungültiger oder doppelter Pfad.')
      seen.add(file.path)
      if (!file.rationale.trim()) fail('Vorschlag beschädigt: Begründung fehlt.')
      if (file.kind === 'modify') {
        if (!file.originalVersion || hashText(file.originalText) !== file.originalVersion)
          fail('Vorschlag beschädigt: Originalstand passt nicht.')
        if (file.proposedText === file.originalText) fail('Vorschlag beschädigt: keine Änderung.')
      } else {
        if (file.originalVersion !== null || file.originalText !== '')
          fail('Vorschlag beschädigt: neuer Datei fehlt ein gültiger Ausgangsstand.')
        if (file.proposedText === '') fail('Vorschlag beschädigt: leere neue Datei.')
      }
      const proposedBytes = Buffer.byteLength(file.proposedText, 'utf8')
      const originalBytes = Buffer.byteLength(file.originalText, 'utf8')
      if (
        proposedBytes > changeLimits.fileBytes ||
        originalBytes > changeLimits.fileBytes ||
        file.proposedText.includes('\0') ||
        Buffer.from(file.proposedText, 'utf8').toString('utf8') !== file.proposedText
      )
        fail('Vorschlag beschädigt: Text ungültig oder zu groß.')
      total += proposedBytes
      originalTotal += originalBytes
      if (file.selectedHunks !== null) {
        if (new Set(file.selectedHunks).size !== file.selectedHunks.length)
          fail('Vorschlag beschädigt: doppelte Blockauswahl.')
        const hunks = diffLines(file.originalText, file.proposedText)
        for (const index of file.selectedHunks)
          if (!hunks.some((h) => h.index === index))
            fail('Vorschlag beschädigt: unbekannter Änderungsblock.')
      }
    }
    if (total > changeLimits.totalBytes || originalTotal > changeLimits.totalBytes)
      fail(`Gesamtgröße überschreitet ${Math.round(changeLimits.totalBytes / 1024)} KiB.`)
  }

  protected saveStored(stored: StoredProposal) {
    writeJsonAtomic(proposalFile(this.baseDir, stored.project, stored.id), stored)
  }

  protected normalizeProposed(text: string, original: string, kind: 'modify' | 'create') {
    if (typeof text !== 'string' || text.includes('\0'))
      fail('Ungültiger Vorschlag. Datei bleibt unverändert.')
    if (Buffer.from(text, 'utf8').toString('utf8') !== text)
      fail('Ungültiger Vorschlag. Datei bleibt unverändert.')
    let body = text.replace(/^\uFEFF+/, '')
    if (kind === 'modify') {
      body = original.includes('\r\n')
        ? body.replace(/\r\n?|\n/g, '\r\n')
        : body.replace(/\r\n/g, '\n')
      if (original.startsWith('\uFEFF')) body = '\uFEFF' + body
    } else {
      body = body.replace(/\r\n/g, '\n')
    }
    if (steeringCount(body) > steeringCount(original))
      fail('Vorschlag enthält unsichtbare Steuerzeichen. Datei bleibt unverändert.')
    if (Buffer.byteLength(body, 'utf8') > changeLimits.fileBytes)
      fail('Datei größer als 256 KiB. Datei bleibt unverändert.')
    return body
  }

  protected buildView(stored: StoredProposal, checkExternal = true): ChangeProposal {
    const files: ChangeFileView[] = stored.files.map((file) => {
      const hunks = diffLines(file.originalText, file.proposedText)
      let effectiveText: string
      try {
        effectiveText = applyHunks(file.originalText, hunks, file.selectedHunks)
      } catch (error) {
        throw new Error('Vorschlag beschädigt: ungültige Blockauswahl.', { cause: error })
      }
      const counts = hunkCounts(hunks, file.selectedHunks)
      return {
        path: file.path,
        kind: file.kind,
        originalVersion: file.originalVersion,
        originalText: file.originalText,
        proposedText: file.proposedText,
        effectiveText,
        rationale: file.rationale,
        decision: file.decision,
        selectedHunks: file.selectedHunks,
        hunks,
        added: counts.added,
        removed: counts.removed,
      }
    })
    const dependencies = computeDependencies(files)
    const warnings: ChangeWarning[] = []
    for (const dep of dependencies) {
      const from = files.find((f) => f.path === dep.from)!
      const to = files.find((f) => f.path === dep.to)!
      if (dep.required && from.decision === 'accept' && to.decision !== 'accept')
        warnings.push({
          code: 'dependency',
          path: dep.from,
          message: `Abhängige Änderung: ${dep.from} benötigt ${dep.to}. ${dep.to} annehmen oder ${dep.from} ablehnen.`,
        })
      else if (dep.required && from.decision === 'pending' && to.decision === 'reject')
        warnings.push({
          code: 'dependency',
          path: dep.from,
          message: `${dep.from} kann ohne ${dep.to} nicht angenommen werden.`,
        })
    }
    if (checkExternal && stored.state !== 'applied') {
      for (const file of files) {
        try {
          if (file.kind === 'modify') {
            const current = readChangeFile(this.projects, stored.project, file.path)
            if (current.version !== file.originalVersion)
              warnings.push({
                code: 'external',
                path: file.path,
                message: `${file.path} wurde extern geändert.`,
              })
          } else {
            const resolved = resolveChangePath(this.projects, stored.project, file.path, true)
            if (resolved.exists)
              warnings.push({
                code: 'external',
                path: file.path,
                message: `Ziel ${file.path} existiert inzwischen.`,
              })
          }
        } catch (error) {
          warnings.push({
            code: 'validation',
            path: file.path,
            message: (error as Error).message,
          })
        }
      }
    }
    const added = files.reduce((sum, f) => sum + f.added, 0)
    const removed = files.reduce((sum, f) => sum + f.removed, 0)
    const totalBytes = files.reduce((sum, f) => sum + Buffer.byteLength(f.proposedText), 0)
    const view: ChangeProposal = {
      id: stored.id,
      project: stored.project,
      task: stored.task,
      instruction: stored.instruction,
      agent: stored.agent,
      agentName: stored.agentName,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
      state: stored.state,
      operation: stored.operation,
      appliedAt: stored.appliedAt,
      undoneAt: stored.undoneAt,
      files,
      dependencies,
      warnings,
      added,
      removed,
      totalBytes,
    }
    return view
  }

  protected scanJournals(project: string) {
    const dir = journalDir(this.baseDir, project)
    const journals: StoredJournal[] = []
    const problems: { file: string; message: string }[] = []
    if (!existsSync(dir)) return { journals, problems }
    let names: string[] = []
    try {
      names = readdirSync(dir)
    } catch (error) {
      return { journals, problems: [{ file: 'journal', message: (error as Error).message }] }
    }
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const operation = name.slice(0, -5)
      if (!validUuid(operation)) {
        problems.push({ file: name, message: 'Ungültiger Journalname.' })
        continue
      }
      try {
        const raw = readJsonRegular(join(dir, name), maxJournalBytes)
        const journal = journalSchema.parse(raw)
        if (journal.operation !== operation || journal.project !== project)
          fail('Journal passt nicht zum Projekt.')
        this.validateJournal(journal)
        journals.push(journal)
      } catch (error) {
        problems.push({
          file: name,
          message: 'Rücknahmejournal beschädigt oder nicht lesbar: ' + (error as Error).message,
        })
      }
    }
    journals.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return { journals, problems }
  }

  protected validateJournal(journal: StoredJournal) {
    if (!journal.files.length || journal.files.length > changeLimits.files)
      fail('Ungültige Dateianzahl im Journal.')
    const seen = new Set<string>()
    const backups = new Set<string>()
    for (const item of journal.files) {
      if (!validChangePath(item.path) || seen.has(item.path))
        fail('Ungültiger oder doppelter Pfad im Journal.')
      seen.add(item.path)
      if (hashText(item.proposedText) !== item.writtenVersion)
        fail('Geschriebener Stand im Journal stimmt nicht.')
      if (Buffer.byteLength(item.proposedText, 'utf8') > changeLimits.fileBytes)
        fail('Datei im Journal zu groß.')
      if (item.kind === 'modify') {
        if (!item.originalVersion || !item.backupFile) fail('Sicherung im Journal fehlt.')
        if (hashText(item.originalText) !== item.originalVersion)
          fail('Originalstand im Journal stimmt nicht.')
        if (backups.has(item.backupFile)) fail('Doppelte Sicherung im Journal.')
        backups.add(item.backupFile)
      } else {
        if (item.originalVersion !== null || item.originalText !== '' || item.backupFile !== null)
          fail('Neue Datei im Journal ungültig.')
      }
    }
  }

  protected journalWarnings(project: string): ChangeWarning[] {
    const { journals, problems } = this.scanJournals(project)
    const warnings: ChangeWarning[] = []
    for (const problem of problems)
      warnings.push({
        code: 'recovery',
        message: 'Rücknahmejournal beschädigt: ' + problem.file + '.',
      })
    for (const journal of journals)
      if (journal.state === 'recovery_failed')
        warnings.push({
          code: 'recovery',
          message:
            'Offene Wiederherstellung für Vorgang ' +
            journal.operation.slice(0, 8) +
            ': ' +
            (journal.error ?? 'Unbekannter Fehler.'),
        })
    return warnings
  }

  protected viewFor(project: string, stored: StoredProposal) {
    const view = this.buildView(stored)
    const extra = this.journalWarnings(project)
    if (extra.length) view.warnings = [...view.warnings, ...extra]
    return view
  }

  protected journalView(journal: StoredJournal): ChangeJournalView {
    return {
      operation: journal.operation,
      project: journal.project,
      proposal: journal.proposal,
      task: journal.task,
      agent: journal.agent,
      agentName: journal.agentName,
      createdAt: journal.createdAt,
      appliedAt: journal.appliedAt,
      undoneAt: journal.undoneAt,
      recoveredAt: journal.recoveredAt,
      state: journal.state,
      files: journal.files.map((item) => {
        const counts = hunkCounts(diffLines(item.originalText, item.proposedText), null)
        return {
          path: item.path,
          kind: item.kind,
          decision: 'accept' as const,
          added: counts.added,
          removed: counts.removed,
          originalVersion: item.originalVersion,
          writtenVersion: item.writtenVersion,
        }
      }),
      error: journal.error,
      undoable: journal.state === 'applied',
    }
  }

  protected summary(stored: StoredProposal, view: ChangeProposal) {
    return {
      id: stored.id,
      project: stored.project,
      task: stored.task,
      instruction: stored.instruction,
      agent: stored.agent,
      agentName: stored.agentName,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
      state: stored.state,
      operation: stored.operation,
      fileCount: view.files.length,
      newFiles: view.files.filter((f) => f.kind === 'create').length,
      added: view.added,
      removed: view.removed,
      accepted: view.files.filter((f) => f.decision === 'accept').length,
      rejected: view.files.filter((f) => f.decision === 'reject').length,
      pending: view.files.filter((f) => f.decision === 'pending').length,
      warningCount: view.warnings.length,
    }
  }

  async list(input: ChangeListRequest): Promise<ChangeList> {
    this.requireProject(input.project)
    const dir = proposalsDir(this.baseDir, input.project)
    const groups = new Map<string, ChangeGroup>()
    const problems: { file: string; message: string }[] = []
    if (existsSync(dir)) {
      let names: string[] = []
      try {
        names = readdirSync(dir)
      } catch (error) {
        problems.push({ file: 'proposals', message: (error as Error).message })
      }
      for (const name of names) {
        if (!name.endsWith('.json')) continue
        const id = name.slice(0, -5)
        if (!validUuid(id)) {
          problems.push({ file: name, message: 'Ungültiger Vorschlagsname.' })
          continue
        }
        try {
          const stored = this.loadStored(input.project, id)
          const view = this.viewFor(input.project, stored)
          const key = stored.task + '\0' + stored.agent + '\0' + stored.agentName
          let group = groups.get(key)
          if (!group) {
            group = {
              task: stored.task,
              agent: stored.agent,
              agentName: stored.agentName,
              proposals: [],
            }
            groups.set(key, group)
          }
          group.proposals.push(this.summary(stored, view))
        } catch (error) {
          problems.push({ file: name, message: (error as Error).message })
        }
      }
    }
    const journalScan = this.scanJournals(input.project)
    problems.push(...journalScan.problems)
    const list = [...groups.values()].sort((a, b) => {
      const aTime = a.proposals[0]?.updatedAt ?? ''
      const bTime = b.proposals[0]?.updatedAt ?? ''
      return bTime.localeCompare(aTime) || a.task.localeCompare(b.task)
    })
    for (const group of list) group.proposals.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    return { groups: list, problems }
  }

  async get(input: ChangeRef): Promise<ChangeProposal> {
    this.requireProject(input.project)
    const stored = this.loadStored(input.project, input.id)
    return this.viewFor(input.project, stored)
  }

  protected allowedFiles(project: string, inputPaths?: string[]): string[] {
    const root = this.requireProject(project)
    if (inputPaths) {
      if (new Set(inputPaths).size !== inputPaths.length) fail('Doppelter Pfad in der Auswahl.')
      for (const path of inputPaths) {
        if (!validChangePath(path)) fail('Pfad nicht zugelassen: ' + path)
        readChangeFile(this.projects, project, path)
      }
      return [...inputPaths].sort((a, b) => a.localeCompare(b))
    }
    const found: string[] = []
    const walk = (rel: string, depth: number) => {
      if (depth > 8) return
      let dir: ReturnType<typeof opendirSync>
      try {
        dir = opendirSync(join(root, rel))
      } catch {
        return
      }
      try {
        for (let item; (item = dir.readSync());) {
          if (!validChangePath(item.name)) continue
          const relPath = rel ? rel + '/' + item.name : item.name
          if (found.length >= changeLimits.allowedPaths)
            fail(`Mehr als ${changeLimits.allowedPaths} Dateien. Dateiauswahl eingrenzen.`)
          const full = join(root, relPath)
          let stat: ReturnType<typeof lstatSync>
          try {
            stat = lstatSync(full)
          } catch {
            continue
          }
          if (stat.isSymbolicLink()) continue
          if (stat.isDirectory()) {
            walk(relPath, depth + 1)
            continue
          }
          if (!stat.isFile() || stat.nlink !== 1) continue
          if (Number(stat.mode) & 0o7000) continue
          if (stat.size > changeLimits.fileBytes) continue
          found.push(relPath)
        }
      } finally {
        dir.closeSync()
      }
    }
    walk('', 0)
    return found.sort((a, b) => a.localeCompare(b))
  }
}
