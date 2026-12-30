import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  changeLimits,
  type ChangeApplyResult,
  ChangeJournalView,
  ChangeListRequest,
  ChangeRecoverRequest,
  ChangeRecovery,
  ChangeRef,
  ChangeUndoRequest,
  ChangeUndoResult,
} from '../shared/changes'
import { diffLines, hunkCounts } from './change-diff'
import {
  backupsDir,
  createTextFile,
  ensureDir,
  hashBuffer,
  hashText,
  journalFile,
  readChangeFile,
  readRegularBuffer,
  removeFileIfExists,
  replaceTextFile,
  resolveChangePath,
  validUuid,
  writeJsonAtomic,
  writePrivateFile,
} from './change-fs'
import { fail, type StoredJournal, type StoredJournalItem } from './change-model'
import { ChangeWorkflow } from './change-workflow'

export class Changes extends ChangeWorkflow {
  protected canWriteDir(dir: string) {
    const stat = lstatSync(dir)
    return stat.isDirectory() && !stat.isSymbolicLink() && (Number(stat.mode) & 0o222) !== 0
  }

  private async cleanupBackups(project: string, operation: string, count: number) {
    const dir = backupsDir(this.baseDir, project, operation)
    for (let i = 0; i < count; i++)
      try {
        removeFileIfExists(join(dir, `${i}.bak`))
      } catch {}
    try {
      rmdirSync(dir)
    } catch {}
  }

  private preflightRestore(project: string, journal: StoredJournal) {
    const root = this.projects.root(project)
    if (root !== journal.root) fail('Projektordner passt nicht zum Journal.')
    const bdir = backupsDir(this.baseDir, project, journal.operation)
    const actions: {
      index: number
      item: StoredJournalItem
      target: string | null
      remove: boolean
    }[] = []
    journal.files.forEach((item, index) => {
      const resolved = resolveChangePath(this.projects, project, item.path, item.kind === 'create')
      if (item.kind === 'modify') {
        if (!resolved.exists) fail(`Datei fehlt: ${item.path}.`)
        const current = readChangeFile(this.projects, project, item.path)
        if (current.version !== item.originalVersion && current.version !== item.writtenVersion)
          fail(`Datei extern geändert: ${item.path}.`)
        if (!(current.mode & 0o222))
          fail(`Keine Schreibberechtigung: ${item.path} ist schreibgeschützt.`)
        if (!this.canWriteDir(dirname(resolved.target)))
          fail(`Keine Schreibberechtigung im Ordner für ${item.path}.`)
        if (!item.backupFile) fail('Sicherung im Journal fehlt.')
        const backupFile = join(bdir, item.backupFile)
        if (dirname(backupFile) !== bdir) fail('Ungültiger Sicherungspfad.')
        const data = readRegularBuffer(backupFile, changeLimits.fileBytes)
        if (
          hashBuffer(data) !== item.originalVersion ||
          data.toString('utf8') !== item.originalText
        )
          fail(`Sicherung fehlt oder ist beschädigt: ${item.path}.`)
        actions.push({ index, item, target: resolved.target, remove: false })
      } else {
        if (resolved.exists) {
          const current = readChangeFile(this.projects, project, item.path)
          if (current.version !== item.writtenVersion) fail(`Datei extern geändert: ${item.path}.`)
          if (!this.canWriteDir(dirname(resolved.target)))
            fail(`Keine Schreibberechtigung im Ordner für ${item.path}.`)
          actions.push({ index, item, target: resolved.target, remove: true })
        } else {
          actions.push({ index, item, target: null, remove: false })
        }
      }
    })
    return { root, actions }
  }

  private async performRestore(
    project: string,
    journal: StoredJournal,
    pre: ReturnType<Changes['preflightRestore']>,
    phase: 'apply-rollback' | 'undo' | 'recover',
  ) {
    for (const action of [...pre.actions].reverse()) {
      await this.hooks.beforeRestore?.({
        project,
        operation: journal.operation,
        path: action.item.path,
        index: action.index,
        phase,
      })
      if (action.item.kind === 'modify') {
        if (!action.target) fail(`Ziel fehlt: ${action.item.path}.`)
        const resolved = resolveChangePath(this.projects, project, action.item.path)
        const current = readChangeFile(this.projects, project, action.item.path)
        if (
          current.version !== action.item.originalVersion &&
          current.version !== action.item.writtenVersion
        )
          fail(`Datei extern geändert: ${action.item.path}.`)
        if (!(current.mode & 0o222))
          fail(`Keine Schreibberechtigung: ${action.item.path} ist schreibgeschützt.`)
        if (!this.canWriteDir(dirname(resolved.target)))
          fail(`Keine Schreibberechtigung im Ordner für ${action.item.path}.`)
        const bdir = backupsDir(this.baseDir, project, journal.operation)
        const backup = readRegularBuffer(
          join(bdir, action.item.backupFile!),
          changeLimits.fileBytes,
        )
        if (
          hashBuffer(backup) !== action.item.originalVersion ||
          backup.toString('utf8') !== action.item.originalText
        )
          fail(`Sicherung fehlt oder ist beschädigt: ${action.item.path}.`)
        replaceTextFile(resolved.target, action.item.originalText, action.item.mode)
        const check = readChangeFile(this.projects, project, action.item.path)
        if (check.version !== action.item.originalVersion)
          fail(`Wiederherstellung fehlgeschlagen: ${action.item.path}.`)
      } else if (action.remove) {
        const resolved = resolveChangePath(this.projects, project, action.item.path, true)
        if (resolved.exists) {
          const current = readChangeFile(this.projects, project, action.item.path)
          if (current.version !== action.item.writtenVersion)
            fail(`Datei extern geändert: ${action.item.path}.`)
          if (!this.canWriteDir(dirname(resolved.target)))
            fail(`Keine Schreibberechtigung im Ordner für ${action.item.path}.`)
          unlinkSync(resolved.target)
        }
      }
    }
  }

  private updateProposalAfterRollback(project: string, journal: StoredJournal, wasUndo: boolean) {
    const stored = this.tryLoadStored(project, journal.proposal)
    if (!stored) return
    const timestamp = this.now()
    if (wasUndo) {
      stored.state = 'undone'
      stored.operation = journal.operation
      stored.undoneAt = timestamp
    } else {
      stored.state = 'open'
      stored.operation = undefined
      stored.appliedAt = undefined
      stored.undoneAt = undefined
    }
    stored.updatedAt = timestamp
    try {
      this.saveStored(stored)
    } catch {}
  }

  private async recoverJournal(project: string, journal: StoredJournal): Promise<ChangeRecovery> {
    const wasUndo =
      journal.state === 'undoing' || journal.state === 'recovery_failed'
        ? !!journal.appliedAt
        : false
    try {
      const pre = this.preflightRestore(project, journal)
      await this.performRestore(project, journal, pre, 'recover')
      journal.state = 'rolled_back'
      journal.recoveredAt = this.now()
      journal.error = undefined
      this.saveJournal(project, journal)
      this.updateProposalAfterRollback(project, journal, wasUndo)
      return { operation: journal.operation, project, state: 'rolled_back' }
    } catch (error) {
      journal.state = 'recovery_failed'
      journal.error = (error as Error).message.slice(0, 2000)
      try {
        this.saveJournal(project, journal)
      } catch {}
      return {
        operation: journal.operation,
        project,
        state: 'recovery_failed',
        error: journal.error,
      }
    }
  }

  private saveJournal(project: string, journal: StoredJournal) {
    writeJsonAtomic(journalFile(this.baseDir, project, journal.operation), journal)
  }

  async recover(input: ChangeRecoverRequest): Promise<ChangeRecovery[]> {
    const project = input.project
    this.requireProject(project)
    const reports: ChangeRecovery[] = []
    const scan = this.scanJournals(project)
    for (const problem of scan.problems)
      reports.push({
        operation: problem.file,
        project,
        state: 'recovery_failed',
        error: problem.message,
      })
    for (const journal of scan.journals)
      if (
        journal.state === 'applying' ||
        journal.state === 'undoing' ||
        journal.state === 'recovery_failed'
      )
        reports.push(await this.recoverJournal(project, journal))
    return reports
  }

  async recoverAll(): Promise<ChangeRecovery[]> {
    const reports: ChangeRecovery[] = []
    if (!existsSync(this.baseDir)) return reports
    let entries: string[] = []
    try {
      entries = readdirSync(this.baseDir)
    } catch {
      return reports
    }
    for (const name of entries) {
      if (!validUuid(name)) continue
      try {
        reports.push(...(await this.recover({ project: name })))
      } catch (error) {
        reports.push({
          operation: '-',
          project: name,
          state: 'recovery_failed',
          error: (error as Error).message,
        })
      }
    }
    return reports
  }

  async historyList(input: ChangeListRequest): Promise<ChangeJournalView[]> {
    this.requireProject(input.project)
    return this.scanJournals(input.project).journals.map((j) => this.journalView(j))
  }

  async apply(input: ChangeRef): Promise<ChangeApplyResult> {
    if (this.active) fail('Auftrag läuft.')
    if (!validUuid(input.project) || !validUuid(input.id)) fail('Vorschlag nicht gefunden.')
    const stored = this.loadStored(input.project, input.id)
    if (stored.state !== 'open') fail('Nur offene Vorschläge können übernommen werden.')
    if (this.applying.has(input.project)) fail('Übernahme läuft bereits.')
    this.applying.set(input.project, { control: new AbortController(), operation: '' })
    const lock = this.applying.get(input.project)!
    this.notify()
    let journal: StoredJournal | undefined
    let root = ''
    let operation = ''
    try {
      const recovery = await this.recover(input)
      if (recovery.some((r) => r.state === 'recovery_failed'))
        fail(
          'Offene Wiederherstellung. Zuerst Wiederherstellung erneut versuchen: ' +
            (recovery.find((r) => r.state === 'recovery_failed')?.error ?? 'Unbekannter Fehler.'),
        )
      this.requireWritableProject(input.project)
      this.validateStored(stored)
      const view = this.buildView(stored, false)
      const pending = stored.files.filter((f) => f.decision === 'pending')
      if (pending.length) fail('Bitte für jede Datei annehmen oder ablehnen.')
      const accepted = stored.files.filter((f) => f.decision === 'accept')
      if (!accepted.length) fail('Keine Datei angenommen.')
      const acceptedSet = new Set(accepted.map((f) => f.path))
      for (const dep of view.dependencies)
        if (dep.required && acceptedSet.has(dep.from) && !acceptedSet.has(dep.to))
          fail(`Abhängige Änderung: ${dep.from} benötigt ${dep.to}. Übernahme gestoppt.`)
      root = this.projects.root(input.project)
      const prepared = new Map<string, { target: string; mode: number; effectiveText: string }>()
      for (const file of stored.files) {
        const viewFile = view.files.find((f) => f.path === file.path)!
        const resolved = resolveChangePath(
          this.projects,
          input.project,
          file.path,
          file.kind === 'create',
        )
        if (file.kind === 'modify') {
          const current = readChangeFile(this.projects, input.project, file.path)
          if (current.version !== file.originalVersion || current.text !== file.originalText)
            fail(`Konflikt: ${file.path} wurde extern geändert. Keine Datei geschrieben.`)
          if (file.decision === 'accept') {
            if (!(current.mode & 0o222))
              fail(
                `Keine Schreibberechtigung: ${file.path} ist schreibgeschützt. Keine Datei geschrieben.`,
              )
            if (!this.canWriteDir(dirname(resolved.target)))
              fail(`Keine Schreibberechtigung im Ordner für ${file.path}. Keine Datei geschrieben.`)
            if (viewFile.effectiveText === file.originalText)
              fail(`Keine Änderung für ${file.path} ausgewählt. Keine Datei geschrieben.`)
            if (Buffer.byteLength(viewFile.effectiveText, 'utf8') > changeLimits.fileBytes)
              fail(`Datei zu groß: ${file.path}. Keine Datei geschrieben.`)
            prepared.set(file.path, {
              target: resolved.target,
              mode: current.mode,
              effectiveText: viewFile.effectiveText,
            })
          }
        } else {
          if (resolved.exists)
            fail(`Konflikt: Ziel ${file.path} existiert bereits. Keine Datei geschrieben.`)
          if (file.decision === 'accept') {
            if (!this.canWriteDir(dirname(resolved.target)))
              fail(`Keine Schreibberechtigung im Ordner für ${file.path}. Keine Datei geschrieben.`)
            if (viewFile.effectiveText === '')
              fail(`Keine Änderung für ${file.path} ausgewählt. Keine Datei geschrieben.`)
            if (Buffer.byteLength(viewFile.effectiveText, 'utf8') > changeLimits.fileBytes)
              fail(`Datei zu groß: ${file.path}. Keine Datei geschrieben.`)
            prepared.set(file.path, {
              target: resolved.target,
              mode: 0o600,
              effectiveText: viewFile.effectiveText,
            })
          }
        }
      }
      const total = accepted.reduce(
        (sum, f) => sum + Buffer.byteLength(prepared.get(f.path)!.effectiveText, 'utf8'),
        0,
      )
      if (total > changeLimits.totalBytes) fail('Gesamtgröße überschreitet 512 KiB.')
      operation = randomUUID()
      lock.operation = operation
      const items: StoredJournalItem[] = accepted.map((file, index) => {
        const prep = prepared.get(file.path)!
        return {
          path: file.path,
          kind: file.kind,
          originalVersion: file.kind === 'modify' ? file.originalVersion : null,
          originalText: file.kind === 'modify' ? file.originalText : '',
          proposedText: prep.effectiveText,
          writtenVersion: hashText(prep.effectiveText),
          mode: prep.mode,
          backupFile: file.kind === 'modify' ? `${index}.bak` : null,
        }
      })
      const bdir = backupsDir(this.baseDir, input.project, operation)
      ensureDir(bdir)
      let backupCount = 0
      try {
        for (const item of items) {
          if (item.kind !== 'modify') continue
          const data = Buffer.from(item.originalText, 'utf8')
          if (hashBuffer(data) !== item.originalVersion)
            fail('Originalstand stimmt nicht mit der Sicherung überein.')
          writePrivateFile(join(bdir, item.backupFile!), data)
          backupCount++
          const check = readRegularBuffer(join(bdir, item.backupFile!), changeLimits.fileBytes)
          if (hashBuffer(check) !== item.originalVersion)
            fail('Sicherung fehlerhaft. Keine Datei geschrieben.')
        }
      } catch (error) {
        await this.cleanupBackups(input.project, operation, backupCount)
        throw error
      }
      const createdAt = this.now()
      journal = {
        operation,
        project: input.project,
        root,
        proposal: stored.id,
        task: stored.task,
        agent: stored.agent,
        agentName: stored.agentName,
        createdAt,
        state: 'applying',
        files: items,
      }
      try {
        this.saveJournal(input.project, journal)
      } catch (error) {
        await this.cleanupBackups(input.project, operation, backupCount)
        journal = undefined
        throw error
      }
      const applied: string[] = []
      try {
        for (let index = 0; index < items.length; index++) {
          const item = items[index]
          const checkAbort = () => {
            if (lock.control.signal.aborted)
              fail('Übernahme abgebrochen. Änderungen zurückgenommen.')
          }
          checkAbort()
          await Promise.resolve()
          checkAbort()
          await this.hooks.beforeWrite?.({
            project: input.project,
            operation,
            path: item.path,
            index,
          })
          checkAbort()
          if (this.projects.root(input.project) !== root)
            fail('Projekt entfernt oder ersetzt. Übernahme abgebrochen.')
          this.projects.requireWrite(input.project)
          const resolved = resolveChangePath(
            this.projects,
            input.project,
            item.path,
            item.kind === 'create',
          )
          if (item.kind === 'modify') {
            const current = readChangeFile(this.projects, input.project, item.path)
            if (current.version !== item.originalVersion)
              fail(`Konflikt: ${item.path} wurde zwischen Prüfung und Übernahme geändert.`)
            if (!(current.mode & 0o222))
              fail(`Keine Schreibberechtigung: ${item.path} ist schreibgeschützt.`)
            if (!this.canWriteDir(dirname(resolved.target)))
              fail(`Keine Schreibberechtigung im Ordner für ${item.path}.`)
            replaceTextFile(resolved.target, item.proposedText, item.mode)
          } else {
            if (resolved.exists) fail(`Konflikt: Ziel ${item.path} existiert bereits.`)
            if (!this.canWriteDir(dirname(resolved.target)))
              fail(`Keine Schreibberechtigung im Ordner für ${item.path}.`)
            createTextFile(resolved.target, item.proposedText, item.mode)
          }
          applied.push(item.path)
          await this.hooks.afterWrite?.({
            project: input.project,
            operation,
            path: item.path,
            index,
          })
        }
        for (const item of items) {
          const check = readChangeFile(this.projects, input.project, item.path)
          if (check.version !== item.writtenVersion)
            fail(`Übernahmeprüfung fehlgeschlagen: ${item.path}.`)
        }
        journal.state = 'applied'
        journal.appliedAt = this.now()
        journal.error = undefined
        this.saveJournal(input.project, journal)
        stored.state = 'applied'
        stored.operation = operation
        stored.appliedAt = journal.appliedAt
        stored.undoneAt = undefined
        stored.updatedAt = journal.appliedAt
        this.saveStored(stored)
        return {
          operation,
          applied,
          proposal: this.viewFor(input.project, stored),
          journal: this.journalView(journal),
        }
      } catch (error) {
        if ((error as Error)?.name === 'SimulatedCrash') throw error
        let report: ChangeRecovery
        try {
          const pre = this.preflightRestore(input.project, journal)
          await this.performRestore(input.project, journal, pre, 'apply-rollback')
          journal.state = 'rolled_back'
          journal.recoveredAt = this.now()
          journal.error = undefined
          this.saveJournal(input.project, journal)
          this.updateProposalAfterRollback(input.project, journal, false)
          report = { operation, project: input.project, state: 'rolled_back' }
        } catch (rollbackError) {
          journal.state = 'recovery_failed'
          journal.error = (rollbackError as Error).message.slice(0, 2000)
          try {
            this.saveJournal(input.project, journal)
          } catch {}
          report = {
            operation,
            project: input.project,
            state: 'recovery_failed',
            error: journal.error,
          }
        }
        if (report.state === 'recovery_failed')
          throw new Error(
            'Übernahme fehlgeschlagen. Wiederherstellung unvollständig: ' +
              (report.error ?? (error as Error).message),
          )
        throw error
      }
    } finally {
      this.applying.delete(input.project)
      this.notify()
    }
  }

  async undo(input: ChangeUndoRequest): Promise<ChangeUndoResult> {
    if (this.active) fail('Auftrag läuft.')
    const project = input.project
    this.ensureNotApplying(project)
    this.requireWritableProject(project)
    const scanBefore = this.scanJournals(project)
    if (scanBefore.problems.length) fail('Rücknahmejournal beschädigt. Zuerst prüfen.')
    for (const j of scanBefore.journals)
      if (j.state === 'applying' || j.state === 'undoing' || j.state === 'recovery_failed') {
        const reports = await this.recover(input as ChangeRecoverRequest)
        if (reports.some((r) => r.state === 'recovery_failed'))
          fail('Offene Wiederherstellung. Zuerst Wiederherstellung erneut versuchen.')
        break
      }
    const scan = this.scanJournals(project)
    if (scan.problems.length) fail('Rücknahmejournal beschädigt. Zuerst prüfen.')
    let journal: StoredJournal | undefined
    if (input.operation) {
      journal = scan.journals.find((j) => j.operation === input.operation)
      if (!journal) fail('Vorgang nicht gefunden.')
    } else {
      journal = scan.journals
        .filter((j) => j.state === 'applied')
        .sort((a, b) => (b.appliedAt ?? '').localeCompare(a.appliedAt ?? ''))[0]
      if (!journal) fail('Kein übernehmbarer Vorgang zur Rücknahme.')
    }
    if (journal.state === 'undone') fail('Bereits zurückgenommen.')
    if (journal.state !== 'applied')
      fail('Vorgang kann nicht zurückgenommen werden (' + journal.state + ').')
    if (journal.project !== project) fail('Vorgang gehört nicht zum Projekt.')
    let pre: ReturnType<Changes['preflightRestore']>
    try {
      pre = this.preflightRestore(project, journal)
    } catch (error) {
      throw new Error('Rücknahme nicht möglich: ' + (error as Error).message)
    }
    const operation = journal.operation
    this.applying.set(project, { control: new AbortController(), operation })
    const finishUndo = () => {
      journal!.state = 'undone'
      journal!.undoneAt = this.now()
      journal!.error = undefined
      this.saveJournal(project, journal!)
      const stored = this.tryLoadStored(project, journal!.proposal)
      if (stored) {
        stored.state = 'undone'
        stored.operation = journal!.operation
        stored.undoneAt = journal!.undoneAt
        stored.updatedAt = journal!.undoneAt!
        this.saveStored(stored)
      }
      return {
        operation,
        restored: journal!.files.filter((f) => f.kind === 'modify').map((f) => f.path),
        removed: journal!.files.filter((f) => f.kind === 'create').map((f) => f.path),
        proposal: stored ? this.viewFor(project, stored) : undefined,
        journal: this.journalView(journal!),
      } satisfies ChangeUndoResult
    }
    try {
      journal.state = 'undoing'
      this.saveJournal(project, journal)
      await this.performRestore(project, journal, pre, 'undo')
      return finishUndo()
    } catch (error) {
      const report = await this.recoverJournal(project, journal)
      if (report.state === 'rolled_back') return finishUndo()
      throw new Error(
        'Wiederherstellung unvollständig: ' + (report.error ?? (error as Error).message),
      )
    } finally {
      this.applying.delete(project)
      this.notify()
    }
  }
}
