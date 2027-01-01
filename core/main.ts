import { updateRequest, type UpdateResult } from '../shared/update'
import { checkRelease, stage, verifyInstaller, runInstaller, type Candidate } from './update'
import { paidApi } from '../shared/models'
import { connection, command, type Login } from '../shared/collab'
import { exchange } from './collab'
import {
  app,
  shell,
  BrowserWindow,
  ipcMain,
  session,
  dialog,
  clipboard,
  Notification,
  safeStorage,
} from 'electron'
import { alertKind, alertTexts, limiter } from '../shared/alerts'
import { existsSync, lstatSync, mkdirSync, realpathSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { rating } from '../shared/ratings'
import { probeAll, geminiVersion } from './extensions'
import { usageRule, usageQuery } from '../shared/usage'
import { Proposals } from './proposals'
import { Git } from './git'
import { Worktrees } from './worktrees'
import { Manifests } from './manifest'
import { Exchange } from './exchange'
import {
  exchangeExportRequest,
  exchangeImportApplyRequest,
  exchangeImportPreviewRequest,
} from '../shared/exchange'
import { Clones, bindCloneTarget, type BoundTarget } from './clone'
import {
  worktreeCreateRequest,
  worktreeCompareRequest,
  worktreeAdoptRequest,
  worktreeRemovePreviewRequest,
  worktreeRemoveRequest,
} from '../shared/worktrees'
import {
  proposeFile,
  changeFile,
  cloneRepo,
  file,
  gitDiffRequest,
  gitStageRequest,
  gitCommitRequest,
  gitPushRequest,
  gitBranchRequest,
  projectRight,
  id as projectId,
} from '../shared/project'
import {
  manifestApplyRequest,
  manifestExportPreviewRequest,
  manifestImportPreviewRequest,
} from '../shared/manifest'
import { Worker } from 'node:worker_threads'
import { lookupResults, assignment, bookmark } from '../shared/results'
import { History } from './history'
import { plain } from '../shared/text'
import { factIds } from '../shared/graph'
import { redact, safeExport, slot, slots } from '../shared/secrets'
import { database, restoreProfile, saveProfile, verifyProfile } from './backup'
import { failure, openProfile } from './profile'
import { age, describeRemoval, type Removal } from '../shared/retention'
import { profileAction, type ProfileResult } from '../shared/backup'
import { capabilities as runCapabilities } from '../shared/capabilities'
import { Harness } from './harness'
import { catalog } from './skills'
import { binary as geminiBinary } from './gemini'
import { connection as compatibleConnection, endpoint } from './compatible'
import { compatibleSettings } from '../shared/compatible'
import { anthropicSession } from '../shared/anthropic'
import { SkillLibrary } from './skill-library'
import {
  skillReadRequest,
  skillSaveRequest,
  skillDuplicateRequest,
  skillStatusRequest,
  skillHistoryRequest,
  skillRestoreRequest,
  skillExportRequest,
  skillImportPreviewRequest,
  skillImportApplyRequest,
} from '../shared/skill-editor'
import { openaiSession } from '../shared/openai'
import { Providers } from './providers'
import { processes } from './processes'
import type { Interrupted } from '../shared/emergency'
import type { Snapshot } from '../shared/api'
import { terminalAction } from '../shared/api'
import { Terminals } from './terminals'
import { teamAction } from '../shared/api'
import { onboardingAction } from '../shared/onboarding'
import { chatInput, letterQuery, roomInput, roomWindow, manualInput } from '../shared/chat'
import { Chat } from './chat'
import { saveTask, decision } from '../shared/tasks'

import { TaskRunner } from './runner'
import { queueAction } from '../shared/queue'
import { taskAction } from '../shared/plan'
import { lookup, editNote, exportRefs, maxBytes } from '../shared/memory'
if (!app.requestSingleInstanceLock()) app.quit()
else
  app.whenReady().then(async () => {
    const base = app.getPath('userData')
    const cwd = join(base, 'cli')
    const shellDirectory = app.isPackaged ? join(base, 'terminal') : app.getAppPath()
    let history: History
    try {
      mkdirSync(cwd, { recursive: true })
      if (app.isPackaged) mkdirSync(shellDirectory, { recursive: true })
      history = await openProfile(base, app.getVersion())
      history.watch(processes)
    } catch (error) {
      dialog.showErrorBox('NEXUS · Speicher nicht verfügbar', failure(error, base))
      app.quit()
      return
    }
    const provider = new Providers(cwd)
    const pending = { version: '', ready: false, label: 'Wird geprüft …' }
    let providers: Snapshot['providers'] = {
      codex: pending,
      claude: pending,
      ollama: pending,
      studio: pending,
      openai: pending,
      anthropic: pending,
      compatible: pending,
    }
    const blocked = { version: '', ready: false, label: 'Notstopp' }
    const page = pathToFileURL(join(__dirname, '../ui/index.html')).href
    const win = new BrowserWindow({
      width: 1280,
      height: 840,
      minWidth: 930,
      minHeight: 660,
      backgroundColor: '#0d0e12',
      autoHideMenuBar: true,
      show: !app.commandLine.hasSwitch('smoke'),
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        preload: join(__dirname, 'preload.js'),
      },
    })
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
      callback(false),
    )
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    app.on('second-instance', () => {
      win.restore()
      win.focus()
    })
    win.webContents.on('will-prevent-unload', (event) => {
      if (
        dialog.showMessageBoxSync(win, {
          message: 'Ungespeicherten Entwurf verwerfen?',
          buttons: ['Zurück', 'Verwerfen'],
          defaultId: 0,
          cancelId: 0,
        }) === 1
      )
        event.preventDefault()
      else {
        dropInstall()
        relaunch = false
        finalizing = false
        quitting = false
        history.queue.pump()
      }
    })
    let pendingInstall: { file: string; candidate: Candidate } | undefined
    function dropInstall() {
      if (!pendingInstall) return
      try {
        rmSync(dirname(pendingInstall.file), { recursive: true, force: true })
      } catch {}
      pendingInstall = undefined
      // Otherwise the window could neither close nor be used any more.
      finalizing = false
    }
    let finalizing = false
    let updateController: AbortController | undefined
    let relaunch = false
    let working = 0
    let quitting = false
    let copying = false
    function notify() {
      if (!win.isDestroyed()) win.webContents.send('changed')
      if (quitting && !copying && !active()) win.close()
    }
    const question = (details: string[]) => ({
      type: 'question' as const,
      title: 'NEXUS · Freigabe',
      message: 'Diese Aktionen für einen Auftrag erlauben?',
      detail:
        details.map(plain).join('\n') + '\n\nDie Anfragen verbrauchen möglicherweise Kontingent.',
      buttons: ['Abbrechen', 'Einmal erlauben'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    })
    class Pending extends Error {
      constructor(readonly details: string[]) {
        super('Freigabe offen.')
      }
    }
    let granted: string | undefined
    const approve = (details: string[]) => {
      if (granted !== undefined) return JSON.stringify(details) === granted
      // A blocking dialog would freeze running jobs until their time is up. See `release`.
      if (active()) throw new Pending(details)
      return dialog.showMessageBoxSync(win, question(details)) === 1
    }
    /** Adds a job. If others are running, the question is asked without blocking them. */
    async function release<T>(add: () => T | Promise<T>) {
      try {
        return await add()
      } catch (error) {
        if (!(error instanceof Pending)) throw error
        const asked = question(error.details)
        // The dialog locks the window and its emergency stop.
        const { response } = await dialog.showMessageBox(win, {
          ...asked,
          buttons: [...asked.buttons, 'Notstopp'],
        })
        if (response === 2) halt()
        if (response !== 1) throw Error('Auftrag nicht freigegeben.')
        processes.guard()
        granted = JSON.stringify(error.details)
        let added: T | Promise<T>
        try {
          // Everything up to the approval runs without a pause.
          added = add()
        } finally {
          granted = undefined
        }
        return await added
      }
    }
    const harness = new Harness(
      history,
      provider.invoke.bind(provider),
      notify,
      approve,
      (text) => {
        if (!win.isDestroyed() && !win.webContents.isDestroyed())
          win.webContents.send('preview', text)
      },
    )
    // Chat, board and file proposals do not check paidModels yet, so only direct runs may use an API.
    const unpaid: typeof provider.invoke = async (...args) => {
      if (paidApi(args[0])) throw Error('API nur für Direktaufträge mit freigegebenem Profil.')
      return provider.invoke(...args)
    }
    const chat = new Chat(
      history,
      unpaid,
      notify,
      approve,
      (p) => !paidApi(p) && providers[p].ready,
    )
    const skillRoot = join(app.getAppPath(), 'skills')
    const skillLibrary = new SkillLibrary(base, skillRoot)
    const swaps = new Exchange(history.memory, base, () =>
      catalog(skillRoot).skills.map((skill) => {
        let updated = 0
        try {
          updated = Math.floor(lstatSync(join(skillRoot, skill.id, 'SKILL.md')).mtimeMs)
        } catch {}
        return { ...skill, updated }
      }),
    )
    const runtime = {
      get skills() {
        return skillLibrary.runtime().skills
      },
      get rejected() {
        return skillLibrary.runtime().rejected
      },
      get providers() {
        return providers
      },
    }
    const runner = new TaskRunner(
      history,
      unpaid,
      notify,
      approve,
      (p) => !paidApi(p) && providers[p].ready,
      runtime,
    )
    const proposals = new Proposals(history, unpaid, notify, approve)
    const active = () => harness.active ?? chat.active ?? runner.active ?? proposals.active
    handle('propose-file', proposeFile, (input) => {
      if (active()) throw Error('Auftrag läuft.')
      return proposals.start(input, providers).finally(() => history.queue.pump())
    })
    const stop = () => {
      proposals.stop()
      history.queue.stop()
    }
    history.queue.changed = notify
    history.queue.blocked = () =>
      finalizing || quitting || checking || !!proposals.active || processes.since !== null
    // These channels start a program, a model call or a change to a repository.
    const starting = new Set([
      'update-app',
      'propose-file',
      'clone-repo',
      'git-stage',
      'git-commit-preview',
      'git-commit',
      'git-create-branch',
      'git-switch-branch',
      'git-fetch',
      'git-pull',
      'git-push',
      'worktree-create',
      'worktree-adopt',
      'worktree-remove-preview',
      'worktree-remove',
      'run-task',
      'post',
      'start',
      'openai-session',
      'anthropic-session',
      'compatible-session',
      'resume-job',
      'refresh',
    ])
    const lock = () => {
      provider.api = undefined
      provider.anthropic = undefined
      provider.compatible = undefined
      providers = {
        codex: blocked,
        claude: blocked,
        ollama: blocked,
        studio: blocked,
        openai: blocked,
        anthropic: blocked,
        compatible: blocked,
      }
    }
    processes.changed = notify
    function halt() {
      const items: Interrupted[] = []
      if (processes.since === null)
        try {
          for (const { kind, title, state } of history.queue.view().jobs)
            if (state === 'läuft' || state === 'wartet') items.push({ kind, title })
          if (proposals.active) items.push({ kind: 'Dateivorschlag', title: '' })
          if (clones.active) items.push({ kind: 'Klon', title: '' })
        } catch {
          // Stopping comes first, even if a title cannot be read.
        }
      proposals.stop()
      updateController?.abort()
      dropInstall()
      lock()
      try {
        history.queue.halt()
      } finally {
        // Ends every process, even if the queue could not be stored.
        processes.halt(items)
      }
      if (processes.left.length) void processes.endLeft().catch(notify)
    }
    handle('halt', z.undefined(), halt)
    // The page only names the occasion. The text is fixed and holds no content.
    const alerts = new Set<Notification>()
    const allowed = limiter()
    handle('notify', alertKind, (kind) => {
      if (!Notification.isSupported() || (kind !== 'test' && win.isFocused())) return false
      if (!allowed(kind)) throw Error('Gerade erst gemeldet. Bitte kurz warten.')
      const alert = new Notification({ title: 'NEXUS', body: alertTexts[kind] })
      // Without a reference the click would be lost.
      alerts.add(alert)
      alert.on('close', () => alerts.delete(alert))
      alert.on('click', () => {
        alerts.delete(alert)
        win.restore()
        win.focus()
      })
      alert.show()
      return true
    })
    // Works in every view and dialog of the window.
    win.webContents.on('before-input-event', (event, input) => {
      if (
        input.type === 'keyDown' &&
        !input.isAutoRepeat &&
        input.shift &&
        (input.control || input.meta) &&
        input.code === 'KeyX'
      ) {
        event.preventDefault()
        halt()
      }
    })
    handle('halt-release', z.undefined(), async () => {
      if (processes.since === null) return
      if (active() || processes.running) throw Error(processes.pending)
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question',
        title: 'NEXUS · Notstopp',
        message: 'Notstopp aufheben?',
        detail:
          'Neue Aufträge sind danach wieder möglich. Unterbrochene Arbeit startet nicht von selbst.' +
          (processes.left.length
            ? '\n\nOhne Auftrag laufen noch Prozesse: ' + processes.left.length + '.'
            : ''),
        buttons: ['Abbrechen', 'Aufheben'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (choice !== 1) return
      processes.release()
      await probing
      void refresh()
    })
    handle('processes-inspect', z.undefined(), () => processes.inspect())
    handle('processes-end', z.undefined(), async () => {
      const { left } = processes
      if (!left.length) return
      const choice = dialog.showMessageBoxSync(win, {
        type: 'warning',
        title: 'NEXUS · Übrige Prozesse',
        message: 'Diese von NEXUS gestarteten Prozesse beenden?',
        detail: left
          .map(
            (p) =>
              plain(p.name) + ' · PID ' + p.pid + ' · ' + new Date(p.began).toLocaleString('de-DE'),
          )
          .join('\n'),
        buttons: ['Abbrechen', 'Beenden'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (choice === 1) await processes.endLeft()
    })
    let checking = false
    let probing: Promise<void> | undefined
    function refresh() {
      if (processes.since !== null) {
        lock()
        notify()
      } else if (!checking && !active()) probing = probe()
      return probing
    }
    async function probe() {
      checking = true
      providers = {
        codex: pending,
        claude: pending,
        ollama: pending,
        studio: pending,
        openai: pending,
        anthropic: pending,
        compatible: pending,
      }
      notify()
      try {
        providers = await probeAll((p, s) => provider.probe(p, s))
        providers.compatible = provider.compatibleStatus()
        if (!provider.anthropic)
          providers.anthropic = { ready: false, label: 'Deaktiviert', version: '' }
        if (!provider.api) providers.openai = { ready: false, label: 'Deaktiviert', version: '' }
      } finally {
        checking = false
        if (processes.since !== null) lock()
        notify()
        history.queue.pump()
      }
    }
    function handle<T>(channel: string, shape: z.ZodType<T>, fn: (arg: T) => unknown) {
      ipcMain.handle(channel, async (e, ...args) => {
        if (
          e.sender !== win.webContents ||
          e.senderFrame !== win.webContents.mainFrame ||
          e.senderFrame.url !== page ||
          args.length > 1
        )
          throw Error('Ungültiger Aufruf')
        const parsed = shape.safeParse(args[0])
        if (!parsed.success)
          throw Error('Ungültige Eingabe · ' + (parsed.error.issues[0]?.path.join('.') || channel))
        try {
          if (finalizing && channel !== 'update-app' && channel !== 'halt')
            throw Error('Installation läuft.')
          if (starting.has(channel) && !(channel === 'update-app' && args[0]?.action === 'cancel'))
            processes.guard()
          if (starting.has(channel)) working++
          try {
            return await fn(parsed.data)
          } finally {
            if (starting.has(channel)) working--
          }
        } catch (error) {
          // Electron logs handler errors and passes the text to the renderer.
          throw Error(redact(error instanceof Error ? error.message : 'Unbekannter Fehler.'))
        }
      })
    }
    let login: Login | undefined
    win.webContents.on('did-start-navigation', () => {
      login = undefined
    })
    handle('team-connect', connection, async (input) => {
      if (
        dialog.showMessageBoxSync(win, {
          type: 'question',
          message: 'Persönlichen Teamschlüssel an diesen Server senden?',
          detail: new URL(input.origin).origin,
          buttons: ['Abbrechen', 'Verbinden'],
          defaultId: 0,
          cancelId: 0,
        }) !== 1
      )
        throw Error('Verbindung abgebrochen.')
      login = input
      try {
        const state = await exchange({ ...input, command: { action: 'read' } })
        if (login !== input) throw Error('Verbindung beendet.')
        return state
      } catch (error) {
        if (login === input) login = undefined
        throw error
      }
    })
    handle('team-disconnect', z.undefined(), () => {
      login = undefined
    })
    handle('team-exchange', command, async (command) => {
      const current = login
      if (!current) return null
      safeExport(JSON.stringify(command))
      const state = await exchange({ ...current, command })
      return login === current ? state : null
    })
    const terminals = new Terminals(
      shellDirectory,
      (event) => {
        if (!win.isDestroyed() && !win.webContents.isDestroyed())
          win.webContents.send('terminal-output', event)
      },
      { resolveProject: (id) => history.projects.root(id) },
    )
    handle('shells', z.undefined(), () => terminals.options())
    handle('terminal', terminalAction, (action) => terminals.dispatch(action))
    win.webContents.on('did-start-loading', () => terminals.dispose())
    win.webContents.on('render-process-gone', () => terminals.dispose())
    handle('export-notes', exportRefs, (refs) => history.memory.exportFile(refs))
    handle('import-notes', z.string().max(maxBytes), (text) => {
      if (active()) throw Error('Auftrag zuerst beenden.')
      const count = history.memory.importFile(text)
      notify()
      return count
    })
    handle('notes', lookup, (input) => history.memory.list(input))
    handle(
      'read-note',
      z.strictObject({ id: z.uuid(), version: z.int().positive().optional() }),
      (input) => history.memory.read(input.id, input.version),
    )
    handle('edit-note', editNote, (input) => {
      if (active()) throw Error('Auftrag zuerst beenden.')
      const result = history.memory.edit(input)
      notify()
      return result
    })
    // K10: zentrale Skill-Verwaltung. Schreiben ist während laufender Aufträge gesperrt.
    const skillsWrite = () => {
      if (active()) throw Error('Vor einer Skill-Änderung den laufenden Auftrag beenden.')
    }
    handle('skill-library', z.undefined(), () => skillLibrary.inventory())
    handle('skill-read', skillReadRequest, (input) => skillLibrary.read(input.id))
    handle('skill-save', skillSaveRequest, (input) => {
      skillsWrite()
      const result = skillLibrary.save(input)
      notify()
      return result
    })
    handle('skill-duplicate', skillDuplicateRequest, (input) => {
      skillsWrite()
      const result = skillLibrary.duplicate(input)
      notify()
      return result
    })
    handle('skill-status', skillStatusRequest, (input) => {
      skillsWrite()
      const result = skillLibrary.status(input)
      notify()
      return result
    })
    handle('skill-history', skillHistoryRequest, (input) => skillLibrary.history(input.id))
    handle('skill-restore', skillRestoreRequest, (input) => {
      skillsWrite()
      const result = skillLibrary.restore(input)
      notify()
      return result
    })
    handle('skill-export', skillExportRequest, (input) => skillLibrary.exportText(input))
    handle('skill-import-preview', skillImportPreviewRequest, (input) =>
      skillLibrary.importPreview(input),
    )
    handle('skill-import-apply', skillImportApplyRequest, (input) => {
      skillsWrite()
      const result = skillLibrary.importApply(input)
      notify()
      return result
    })
    const pickFolder = (title: string) =>
      dialog.showOpenDialogSync(win, {
        title,
        properties: ['openDirectory', 'createDirectory'],
      })?.[0]
    handle('profile-backup', profileAction, async (action): Promise<ProfileResult | null> => {
      if (active()) throw Error('Auftrag zuerst beenden.')
      if (copying) throw Error('Eine Sicherung läuft bereits.')
      // Copy and check run to the end before the window may close.
      copying = true
      try {
        const stamp = new Date().toLocaleString('sv-SE').replace(/\D/g, '-')
        const source =
          action === 'save' ? join(base, database) : pickFolder('Ordner der Sicherung wählen')
        if (!source) return null
        if (action === 'verify') {
          const { date, app } = await verifyProfile(source)
          return { action, path: source, date, app }
        }
        const parent = pickFolder(
          action === 'save'
            ? 'Speicherort für die unverschlüsselte Sicherung wählen'
            : 'Speicherort für den neuen Profilordner wählen',
        )
        if (!parent) return null
        const path = join(
          parent,
          (action === 'save' ? 'NEXUS-Sicherung-' : 'NEXUS-Profil-') + stamp,
        )
        const { date, app: version } =
          action === 'save'
            ? await saveProfile(source, path, app.getVersion())
            : await restoreProfile(source, path)
        return { action, path, date, app: version }
      } finally {
        copying = false
        if (quitting) notify()
      }
    })
    handle('history-preview', age, (days) => history.previewRemoval(days))
    handle('history-remove', age, async (days): Promise<Removal | null> => {
      const free = () => {
        if (active()) throw Error('Auftrag zuerst beenden.')
        if (copying) throw Error('Eine Sicherung läuft bereits.')
      }
      free()
      const found = history.previewRemoval(days)
      if (!found.runs && !found.rooms && !found.tasks) return found
      const backups = join(base, 'backups')
      const { response, checkboxChecked } = await dialog.showMessageBox(win, {
        type: 'warning',
        title: 'NEXUS · Verläufe löschen',
        message: describeRemoval(found) + ' endgültig löschen?',
        detail:
          'Das lässt sich nur mit einer vorhandenen Profilsicherung rückgängig machen. Selbst angelegte Sicherungen und Exporte bleiben bestehen und enthalten die Daten weiterhin.',
        ...(existsSync(backups)
          ? { checkboxLabel: 'Auch automatische Sicherungen in diesem Profil löschen' }
          : {}),
        buttons: ['Abbrechen', 'Endgültig löschen'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (response !== 1) return null
      free()
      const current = history.previewRemoval(days)
      if (JSON.stringify(current) !== JSON.stringify(found))
        throw Error('Der Bestand hat sich geändert. Bitte erneut prüfen.')
      const removed = history.removeHistory(days)
      if (checkboxChecked) rmSync(backups, { recursive: true, force: true, maxRetries: 5 })
      notify()
      return removed
    })
    const secrets = history.secrets(join(base, 'secrets'), {
      // Without a real key store, Linux would only obfuscate the text.
      available: async () =>
        (process.platform !== 'linux' ||
          safeStorage.getSelectedStorageBackend() !== 'basic_text') &&
        (await safeStorage.isAsyncEncryptionAvailable()),
      encrypt: (text) => safeStorage.encryptStringAsync(text),
      decrypt: async (data) => (await safeStorage.decryptStringAsync(data)).result,
    })

    handle('compatible-session', compatibleSettings, async (config) => {
      if (active() || checking) throw Error('Laufende Prüfung oder Auftrag zuerst beenden.')
      if (config) {
        const target = endpoint(config)
        if (target.gemini) await geminiBinary()
        const copied = config.key ? await clipboard.readText() : ''
        const conn = compatibleConnection(config, copied.trim())
        const choice = dialog.showMessageBoxSync(win, {
          type: 'question',
          title: 'NEXUS · Kompatible API',
          message: 'Dieses Ziel für Direktaufträge freigeben?',
          detail:
            (target.local
              ? 'Lokaler Anschluss, Weiterleitung durch Dienst möglich'
              : (target.notice ?? 'Externer HTTPS-Dienst')) +
            '\n' +
            (target.gemini
              ? 'https://generativelanguage.googleapis.com/v1beta/interactions'
              : target.base + '/chat/completions') +
            '\nModell: ' +
            target.model +
            '\nEingaben, Rollenhinweise und freigegebener Kontext werden übertragen. Kosten möglich. ' +
            (config.key
              ? 'Den bereits kopierten Schlüssel ausschließlich für dieses Ziel freigeben. Die Zwischenablage wird anschließend geleert.'
              : 'Ohne Schlüssel.'),
          buttons: ['Abbrechen', 'Ziel freigeben'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        })
        if (choice !== 1) return
        processes.guard()
        if (active() || checking || provider.compatible)
          throw Error('Aktive Verbindung zuerst trennen.')
        provider.compatible = conn
        if (copied && (await clipboard.readText()) === copied) clipboard.clear()
      } else provider.compatible = undefined
      if (processes.since === null) providers.compatible = provider.compatibleStatus()
      notify()
    })
    function apiAccess(name: 'openai' | 'anthropic', on: boolean) {
      provider[name === 'openai' ? 'api' : 'anthropic'] = on ? secrets : undefined
      providers[name] =
        processes.since !== null
          ? blocked
          : {
              ready: on,
              effortLevels: name === 'openai' ? ['low', 'medium', 'high'] : [],
              label: on ? 'Freigegeben · Schlüssel ungeprüft' : 'Deaktiviert',
              version: '',
            }
      notify()
    }
    for (const name of ['openai', 'anthropic'] as const) {
      handle(
        name + '-session',
        name === 'openai' ? openaiSession : anthropicSession,
        async (enabled) => {
          if (!enabled) return apiAccess(name, false)
          const label = slots[name]
          if (!(await secrets.list()).some((s) => s.slot === name && s.state === 'hinterlegt'))
            throw Error('Zuerst Schlüssel für ' + label + ' hinterlegen.')
          processes.guard()
          if (active() || checking) throw Error('Laufende Prüfung oder Auftrag zuerst beenden.')
          const vendor = name === 'openai' ? 'OpenAI' : 'Anthropic'
          if (
            dialog.showMessageBoxSync(win, {
              type: 'question',
              title: 'NEXUS · ' + label,
              message: label + ' für diese Sitzung aktivieren?',
              detail:
                vendor +
                ' berechnet API-Aufträge separat vom Abo. Eingaben, Rollenhinweise und freigegebener Kontext gehen an ' +
                vendor +
                '. Keine direkten Obsidian-Anhänge. Nur Direktaufträge mit freigegebenem Profil.',
              buttons: ['Abbrechen', 'Kostenpflichtige API aktivieren'],
              defaultId: 0,
              cancelId: 0,
              noLink: true,
            }) === 1
          )
            apiAccess(name, true)
        },
      )
    }
    handle('secret-states', z.undefined(), () => secrets.list())
    // The renderer names the provider only. The key goes from the clipboard to the main process.
    handle('secret-save', slot, async (name) => {
      if (active()) throw Error('Auftrag zuerst beenden.')
      const copied = await clipboard.readText()
      const key = copied.trim()
      await secrets.check(name, key)
      if (active()) throw Error('Auftrag zuerst beenden.')
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question',
        title: 'NEXUS · API-Schlüssel',
        message: 'Schlüssel für ' + slots[name] + ' aus der Zwischenablage übernehmen?',
        detail:
          'Er endet auf ' +
          key.slice(-4) +
          '. NEXUS verschlüsselt ihn mit dem Schlüsselspeicher des Systems, ersetzt einen vorhandenen Schlüssel und leert danach die Zwischenablage. API-Aufträge rechnet der Anbieter getrennt vom Abo ab.',
        buttons: ['Abbrechen', 'Übernehmen'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (choice === 1) {
        apiAccess(name, false)
        await secrets.save(name, key)
        if ((await clipboard.readText()) === copied) clipboard.clear()
      }
      return secrets.list()
    })
    handle('secret-remove', slot, (name) => {
      if (active()) throw Error('Auftrag zuerst beenden.')
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question',
        title: 'NEXUS · API-Schlüssel',
        message: 'Schlüssel für ' + slots[name] + ' aus NEXUS entfernen?',
        detail: 'Beim Anbieter bleibt er gültig, bis du ihn dort widerrufst.',
        buttons: ['Abbrechen', 'Entfernen'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (choice === 1) {
        apiAccess(name, false)
        secrets.remove(name)
      }
      return secrets.list()
    })
    const projects = history.projects
    const git = new Git(projects)
    const manifests = new Manifests(projects)
    const clones = new Clones(projects)
    const worktrees = new Worktrees(
      history.inspect((db) => db),
      projects,
      history.team,
      git.locked.bind(git),
    )
    let cloneTargetPick: BoundTarget | undefined
    const rights = history.rights
    handle('pick-clone-target', z.undefined(), () => {
      const choice = dialog.showOpenDialogSync(win, {
        title: 'Leeren Zielordner für den Klon wählen',
        properties: ['openDirectory', 'createDirectory'],
      })
      if (!choice?.[0]) {
        cloneTargetPick = undefined
        return null
      }
      try {
        cloneTargetPick = bindCloneTarget(choice[0])
        return choice[0]
      } catch (error) {
        cloneTargetPick = undefined
        throw error
      }
    })
    handle('clone-repo', cloneRepo, async (input) => {
      if (clones.active) throw Error('Es läuft bereits ein Klon.')
      if (active()) throw Error('Vor dem Klonen den laufenden Auftrag abschließen oder stoppen.')
      const picked = cloneTargetPick
      cloneTargetPick = undefined
      if (!picked) throw Error('Zielordner nicht aus der Auswahl. Zielordner erneut wählen.')
      let requested: string
      try {
        requested = realpathSync.native(resolve(input.target))
      } catch {
        throw Error('Zielordner nicht aus der Auswahl. Zielordner erneut wählen.')
      }
      if (requested !== picked.path)
        throw Error('Zielordner nicht aus der Auswahl. Zielordner erneut wählen.')
      const list = await clones.run({ source: input.source, target: picked.path }, picked)
      notify()
      return list
    })
    handle('cancel-clone', z.undefined(), () => clones.cancel())
    handle('git-status', projectId, (id) => git.status(id))
    handle('git-diff', gitDiffRequest, (input) => git.diff(input))
    handle('git-stage', gitStageRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.id)
      return git.stage(input)
    })
    handle('git-commit-preview', projectId, async (id) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      return git.previewCommit(id)
    })
    handle('git-commit', gitCommitRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.id)
      return git.commit(input)
    })
    handle('git-branches', projectId, (id) => git.branches(id))
    handle('git-create-branch', gitBranchRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.id)
      return git.createBranch(input)
    })
    handle('git-switch-branch', gitBranchRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.id)
      return git.switchBranch(input)
    })
    handle('git-sync', projectId, (id) => git.syncInfo(id))
    handle('git-fetch', projectId, async (id) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(id)
      return git.fetch(id)
    })
    handle('git-pull', projectId, async (id) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(id)
      return git.pull(id)
    })
    handle('git-push-preview', projectId, async (id) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      return git.previewPush(id)
    })
    handle('git-push', gitPushRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.id)
      return git.push(input)
    })
    handle('worktree-list', projectId, (project) => worktrees.list(project))
    handle('worktree-compare', worktreeCompareRequest, (input) => worktrees.compare(input))
    handle('worktree-create', worktreeCreateRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.project)
      return worktrees.create(input)
    })
    handle('worktree-adopt', worktreeAdoptRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.project)
      return worktrees.adopt(input)
    })
    handle('worktree-remove-preview', worktreeRemovePreviewRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.project)
      return worktrees.previewRemove(input)
    })
    handle('worktree-remove', worktreeRemoveRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Git-Aktion.')
      if (active()) throw Error('Vor Git-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.project)
      return worktrees.remove(input)
    })
    handle('project-rights', z.undefined(), () => rights.list())
    handle('save-project-right', projectRight, (input) => {
      if (active()) throw Error('Vor Änderungen den laufenden Auftrag abschließen oder stoppen.')
      return rights.set(input.project, input.role, input.action, input.policy)
    })
    handle('projects', z.undefined(), () => projects.list())
    handle('pick-project', z.undefined(), () => {
      const choice = dialog.showOpenDialogSync(win, {
        title: 'Lokalen Projektordner öffnen',
        properties: ['openDirectory'],
      })
      return choice?.[0] ? projects.add(choice[0]) : projects.list()
    })
    handle('forget-project', projectId, (id) => {
      rights.forget(id)
      worktrees.forget(id)
      return projects.forget(id)
    })
    handle('permit-project', projectId, (id) =>
      projects.permit(
        id,
        (root) =>
          dialog.showMessageBoxSync(win, {
            type: 'question',
            message: 'Editor und Git-Schreiben für dieses Projekt freischalten?',
            detail:
              plain(root) +
              '\nFür diese Sitzung dürfen Textdateien erstellt und ersetzt, Änderungen vorgemerkt und committet, Branches angelegt oder gewechselt, der Remote-Stand abgerufen und per Fast-forward übernommen sowie bestätigte Commits per Push hochgeladen werden. Agenten liefern nur Vorschläge; Rechte je Rolle bleiben getrennt.',
            buttons: ['Abbrechen', 'Bearbeiten erlauben'],
            defaultId: 0,
            cancelId: 0,
          }) === 1,
      ),
    )
    handle('write-source', changeFile, (input) => projects.write(input))
    handle('create-source', file, (input) => projects.create(input))
    handle('entries', file, (ref) => projects.entries(ref))
    handle('source', file, (ref) => projects.source(ref))
    // J10: Manifest lesen, Vorschau und bestätigte Übernahme; Schreiben nur mit Schreibfreigabe.
    handle('manifest-status', projectId, (id) => manifests.status(id))
    handle('manifest-export-preview', manifestExportPreviewRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Manifest-Aktion.')
      if (active())
        throw Error('Vor Manifest-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      return manifests.exportPreview(input)
    })
    handle('manifest-export', manifestApplyRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Manifest-Aktion.')
      if (active())
        throw Error('Vor Manifest-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      projects.requireWrite(input.id)
      return git.locked(projects.root(input.id), async () => manifests.exportApply(input))
    })
    handle('manifest-import-preview', manifestImportPreviewRequest, (input) =>
      manifests.importPreview(input),
    )
    handle('manifest-import', manifestApplyRequest, async (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Manifest-Aktion.')
      if (active())
        throw Error('Vor Manifest-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      return manifests.importApply(input)
    })
    // J11: Austausch ausgewählter Wissenseinträge und Skills; Vorschau vor der Übernahme.
    handle('exchange-inventory', z.undefined(), () => swaps.inventory())
    handle('exchange-export', exchangeExportRequest, (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Austausch-Aktion.')
      let projectStable: string | null = null
      if (input.projectId !== undefined) {
        projectStable = projects.stable(input.projectId)
        if (!projectStable)
          throw Error(
            'Projekt hat noch keine Manifest-Kennung. Zuerst Manifest schreiben oder übernehmen.',
          )
      }
      return swaps.exportText({ notes: input.notes, skills: input.skills, projectStable })
    })
    handle('exchange-import-preview', exchangeImportPreviewRequest, (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Austausch-Aktion.')
      return swaps.importPreview(input.text, {
        projectStable: input.projectId !== undefined ? projects.stable(input.projectId) : null,
        projectContext: input.projectId !== undefined,
      })
    })
    handle('exchange-import-apply', exchangeImportApplyRequest, (input) => {
      if (clones.active) throw Error('Während ein Klon läuft, keine Austausch-Aktion.')
      if (active())
        throw Error('Vor Austausch-Aktionen den laufenden Auftrag abschließen oder stoppen.')
      const result = swaps.importApply({
        reference: input.reference,
        decisions: input.decisions,
        target: {
          projectStable: input.projectId !== undefined ? projects.stable(input.projectId) : null,
          projectContext: input.projectId !== undefined,
        },
      })
      notify()
      return result
    })
    let reader: Worker | undefined
    handle('bookmark', bookmark, (input) => {
      history.bookmark(input)
      notify()
    })
    handle('assign-project', assignment, (input) => history.assignProject(input))
    handle(
      'search-results',
      lookupResults,
      (input) =>
        new Promise((resolve, reject) => {
          void reader?.terminate()
          const current = (reader = new Worker(join(__dirname, 'result-worker.js'), {
            workerData: { path: join(base, database), input },
          }))
          current.once('message', resolve)
          current.once('error', () => reject(Error('Lokale Suche fehlgeschlagen.')))
          current.once('exit', () => {
            if (reader === current) reader = undefined
            reject(Error('Suche abgebrochen.'))
          })
        }),
    )
    handle('usage-rate', rating, (r) => history.usage.rate(r))
    handle('usage-overview', usageQuery, (q) => history.usage.overview(q))
    handle('usage-save', usageRule, (r) => {
      if (active()) throw Error('Zuerst laufenden Auftrag beenden.')
      history.usage.save(r)
      history.queue.pump()
    })
    handle('gemini-version', z.undefined(), () => geminiVersion())
    handle('dashboard', z.undefined(), () => history.dashboard())
    handle('graph', z.undefined(), () => history.graph())
    handle('graph-texts', factIds, (ids) => history.graphTexts(ids))
    handle('task-cards', z.undefined(), () => history.tasks.cards())
    handle('read-task', z.uuid(), (id) => history.tasks.get(id))
    handle('tasks', z.undefined(), () => history.tasks.list())
    handle('save-task', saveTask, (data) => {
      if (runner.active) throw Error('Aufgabenlauf aktiv.')
      const saved = history.tasks.save(data)
      history.queue.pump()
      notify()
      return saved
    })
    handle('decision', decision, (data) => {
      if (active()) throw Error('Auftrag läuft.')
      const task = history.tasks.decide(data)
      history.queue.pump()
      notify()
      return task
    })
    handle('pause-task', z.uuid(), (id) => {
      runner.pause('pause', id)
    })
    handle('run-task', taskAction, (action) => release(() => runner.start(action)))
    // Allowed during an emergency stop. Nothing starts while `blocked` is set.
    handle('queue-action', queueAction, (action) => {
      const { queue } = history
      if (action.type === 'hold') queue.hold()
      else if (action.type === 'release') queue.release()
      else if (action.type === 'cancel') queue.cancel(action.id)
      else {
        if (active()) throw Error('Zuerst laufenden Auftrag beenden.')
        const { type: _, ...settings } = action
        queue.configure(settings)
      }
      notify()
    })
    handle('resume-job', z.uuid(), (id) => {
      const { kind, item } = history.queue.resumable(id)
      return release(() => {
        if (kind === 'Auftrag')
          harness.resume(item, (p, model) => runCapabilities(p, providers[p], model).available)
        else if (kind === 'Chat') chat.resume(item)
        else return runner.resume(item)
      })
    })
    handle('save-team', teamAction, (action) => {
      if (active()) throw Error('Vor Änderungen den laufenden Auftrag abschließen oder stoppen.')
      history.team.save(action)
      notify()
    })
    handle('onboarding', onboardingAction, (action) => {
      if (action.type === 'pick-folder') {
        const folder = dialog.showOpenDialogSync(win, {
          title: 'Projektordner für die Einrichtung wählen',
          properties: ['openDirectory', 'createDirectory'],
        })?.[0]
        return folder ? history.onboarding.addFolder(folder) : history.onboarding.read()
      }
      if (action.type !== 'apply') return history.onboarding.act(action)
      if (active()) throw Error('Vor der Übernahme den laufenden Auftrag abschließen oder stoppen.')
      const result = history.onboarding.act(action)
      notify()
      return result
    })
    handle('snapshot', z.undefined(), (): Snapshot => ({
      ...skillLibrary.runtime(),
      build: {
        version: app.getVersion(),
        platform: process.platform,
        arch: process.arch,
        packaged: app.isPackaged,
      },
      rooms: history.bus.rooms(),
      team: history.team.list(),
      runs: history.runs(),
      active: active(),
      activeTask: runner.id,
      emergency: {
        since: processes.since,
        stored: processes.stored,
        items: processes.items,
        running: processes.running,
        terminals: terminals.open,
        left: processes.left,
        checked: processes.checked,
      },
      preview: harness.preview,
      queue: history.queue.view(),
      providers,
    }))
    handle('messages', z.uuid(), (id) => history.messages(id))
    handle('create-room', roomInput, (input) => {
      const id = chat.create(input.title, input.members)
      notify()
      return id
    })
    handle('read-room', z.uuid(), (id) => history.bus.read(id))
    handle('read-window', roomWindow, (input) => history.bus.window(input))
    handle('pinned-letters', z.uuid(), (room) => history.bus.pinned(room))
    const finders = new Map<string, Worker>()
    handle('find-letters', letterQuery, (find) => {
      // Refuses unknown rooms before anything is read.
      history.bus.room(find.room)
      void finders.get(find.room)?.terminate()
      return new Promise((resolve, reject) => {
        const worker = new Worker(join(__dirname, 'result-worker.js'), {
          workerData: { path: join(base, database), find },
        })
        finders.set(find.room, worker)
        worker.once('message', resolve)
        worker.once('error', () => reject(Error('Suche im Chat fehlgeschlagen.')))
        worker.once('exit', () => {
          if (finders.get(find.room) === worker) finders.delete(find.room)
          reject(Error('Suche abgebrochen.'))
        })
      })
    })
    handle('manual-chat', manualInput, async (input) => {
      const id = history.bus.manual(input)
      notify()
      if (input.type === 'request') {
        try {
          await clipboard.writeText(input.body)
          return { id, copied: true }
        } catch {
          return { id, copied: false }
        }
      }
      return { id, copied: false }
    })
    handle('post', chatInput, (input) => release(() => chat.start(input)))
    handle('start', z.unknown(), (input) =>
      release(() =>
        harness.start(input, (p, model) => runCapabilities(p, providers[p], model).available),
      ),
    )
    handle('stop', z.undefined(), stop)
    handle('refresh', z.undefined(), refresh)
    handle('releasePage', z.enum(['stable', 'beta', 'dev']), async (channel) => {
      const path = {
        stable: 'releases/latest',
        beta: 'releases',
        dev: 'actions/workflows/packages.yml?query=branch%3Amain',
      }[channel]
      await shell.openExternal('https://github.com/umutlocke/NEXUS/' + path)
    })
    let restarting = false
    const restartBlocked = () =>
      !app.isPackaged ||
      quitting ||
      copying ||
      checking ||
      !!active() ||
      processes.busy ||
      !!terminals.open ||
      clones.active
    let offer: Candidate | undefined
    handle('update-app', updateRequest, async ({ action, channel }): Promise<UpdateResult> => {
      if (action === 'cancel') {
        updateController?.abort()
        return { message: 'Abbruch angefordert.' }
      }
      if (!app.isPackaged || process.platform !== 'win32' || process.arch !== 'x64')
        return { message: 'Direkte Updates benötigen die installierte Windows-x64-Version.' }
      if (updateController || restarting || finalizing)
        return { message: 'Ein Vorgang läuft bereits.' }
      const ctrl = (updateController = new AbortController())
      const { signal } = ctrl
      let folder: string | undefined
      let failure = 'GitHub nicht erreichbar oder Release-Daten ungültig.'
      const busy = () =>
        restartBlocked() || working > 1 || processes.since !== null || win.isDestroyed()
      try {
        if (action === 'check') {
          offer = undefined
          const found = await checkRelease(app.getVersion(), channel, signal)
          signal.throwIfAborted()
          if (!found)
            return {
              message:
                found === null
                  ? 'Noch keine Veröffentlichung in diesem Kanal.'
                  : 'Keine neuere Version verfügbar.',
            }
          offer = found
          return {
            message:
              'NEXUS ' + found.version + ' verfügbar · ' + Math.ceil(found.size / 1048576) + ' MB',
            available: found.version,
          }
        }
        const candidate = offer
        offer = undefined
        if (!candidate || candidate.version.includes('-beta.') !== (channel === 'beta'))
          return { message: 'Bitte erneut prüfen.' }
        const wait = {
          message: 'Laufende Vorgänge beenden und Terminals schließen. Danach erneut prüfen.',
        }
        if (busy()) return wait
        failure = 'Download fehlgeschlagen oder Paket beschädigt.'
        const pkg = await stage(candidate, base, signal)
        folder = pkg.dir
        failure =
          'Signatur oder Version nicht bestätigt. Nur signierte NEXUS-Installationen desselben Herausgebers sind zulässig.'
        await verifyInstaller(pkg.file, candidate, signal)
        signal.throwIfAborted()
        if (busy()) return wait
        const backup = join(base, 'backups', 'vor-update-' + Date.now())
        const answer = await dialog.showMessageBox(win, {
          type: 'question',
          message: 'NEXUS ' + candidate.version + ' installieren und neu starten?',
          detail:
            'Speichere zuerst offene Entwürfe. Datenbank, eigene Skills und Austauschbestand werden unverschlüsselt gesichert unter ' +
            backup +
            '. Projektdateien sind nicht enthalten.',
          buttons: ['Abbrechen', 'Installieren und neu starten'],
          cancelId: 0,
          defaultId: 0,
        })
        if (answer.response !== 1 || signal.aborted) return { message: 'Installation abgebrochen.' }
        if (busy()) return wait
        finalizing = true
        copying = true
        failure = 'Sicherung fehlgeschlagen. Keine Installation.'
        try {
          mkdirSync(join(base, 'backups'), { recursive: true, mode: 0o700 })
          await saveProfile(join(base, database), backup, app.getVersion())
          await verifyProfile(backup)
        } finally {
          copying = false
        }
        signal.throwIfAborted()
        if (busy()) return wait
        pendingInstall = { file: pkg.file, candidate }
        win.close()
        return { message: 'Falls das Fenster offen bleibt, wurde die Installation abgebrochen.' }
      } catch {
        return { message: signal.aborted ? 'Update abgebrochen.' : failure }
      } finally {
        if (!pendingInstall) {
          finalizing = false
          if (folder)
            try {
              rmSync(folder, { recursive: true, force: true })
            } catch {}
          if (!win.isDestroyed()) history.queue.pump()
        }
        updateController = undefined
      }
    })
    handle('restartApp', z.undefined(), async () => {
      if (updateController || working || restarting || restartBlocked()) return false
      restarting = true
      try {
        const answer = await dialog.showMessageBox(win, {
          type: 'question',
          message: 'NEXUS neu starten?',
          detail:
            'Ungespeicherte Eingaben können verloren gehen. Der Neustart installiert kein Update.',
          buttons: ['Abbrechen', 'Neu starten'],
          defaultId: 0,
          cancelId: 0,
        })
        if (answer.response !== 1) return true
        if (win.isDestroyed() || working || restartBlocked()) return false
        relaunch = true
        win.close()
        return true
      } finally {
        restarting = false
      }
    })
    let forced = false
    win.on('close', (e) => {
      if (finalizing && !pendingInstall) {
        e.preventDefault()
        return
      }
      if (!pendingInstall) updateController?.abort()
      if (clones.active) clones.cancel()
      if (active()) {
        e.preventDefault()
        quitting = true
        proposals.stop()
        history.queue.abort(undefined, 'pause')
      } else if (copying) {
        e.preventDefault()
        quitting = true
      } else if (processes.busy && !forced) {
        // Ending them needs NEXUS for a moment. Do not wait forever for a stuck one.
        e.preventDefault()
        if (!quitting)
          setTimeout(() => {
            forced = true
            if (!win.isDestroyed()) win.close()
          }, 5000)
        quitting = true
        processes.end()
      }
    })
    win.on('closed', () => {
      clones.cancel()
      terminals.dispose()
      processes.detach()
      history.close()
      if (pendingInstall) {
        const child = runInstaller(pendingInstall.file, pendingInstall.candidate)
        child.once('error', () => {
          dialog.showErrorBox(
            'NEXUS',
            'Installation konnte nicht starten. Bitte NEXUS erneut öffnen.',
          )
          app.quit()
        })
        child.once('spawn', () => app.quit())
        return
      }
      if (relaunch) app.relaunch()
      app.quit()
    })
    await win.loadURL(page)
    void refresh()
    void processes.inspect()
  })
