import { app, BrowserWindow, ipcMain, session, dialog } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { History } from './history'
import { Harness } from './harness'
import { Providers } from './providers'
import type { Snapshot } from '../shared/api'
import { terminalAction } from '../shared/api'
import { Terminals } from './terminals'
import { teamAction } from '../shared/api'

if (!app.requestSingleInstanceLock()) app.quit()
else
  app.whenReady().then(async () => {
    const base = app.getPath('userData')
    const cwd = join(base, 'cli')
    mkdirSync(cwd, { recursive: true })
    const history = new History(join(base, 'nexus.sqlite'))
    const provider = new Providers(cwd)
    const pending = { version: '', ready: false, label: 'Wird geprüft …' }
    let providers: Snapshot['providers'] = { codex: pending, claude: pending }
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
    let quitting = false
    function notify() {
      if (!win.isDestroyed()) win.webContents.send('changed')
      if (quitting && !harness.active) win.close()
    }
    const harness = new Harness(
      history,
      provider.invoke.bind(provider),
      notify,
      (details) =>
        dialog.showMessageBoxSync(win, {
          type: 'question',
          title: 'NEXUS · Freigabe',
          message: 'Diese Aktionen für einen Auftrag erlauben?',
          detail: details.join('\n') + '\n\nDie Anfragen verbrauchen möglicherweise Kontingent.',
          buttons: ['Abbrechen', 'Einmal erlauben'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        }) === 1,
    )
    let checking = false
    async function refresh() {
      if (checking || harness.active) return
      checking = true
      providers = { codex: pending, claude: pending }
      notify()
      try {
        const [codex, claude] = await Promise.all([
          provider.probe('codex'),
          provider.probe('claude'),
        ])
        providers = { codex, claude }
      } finally {
        checking = false
        notify()
      }
    }
    function handle<T>(channel: string, shape: z.ZodType<T>, fn: (arg: T) => unknown) {
      ipcMain.handle(channel, (e, ...args) => {
        if (
          e.sender !== win.webContents ||
          e.senderFrame !== win.webContents.mainFrame ||
          e.senderFrame.url !== page ||
          args.length > 1
        )
          throw Error('Ungültiger Aufruf')
        return fn(shape.parse(args[0]))
      })
    }
    const terminals = new Terminals(app.getAppPath(), (event) => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed())
        win.webContents.send('terminal-output', event)
    })
    handle('shells', z.undefined(), () => terminals.options())
    handle('terminal', terminalAction, (action) => terminals.dispatch(action))
    win.webContents.on('did-start-loading', () => terminals.dispose())
    win.webContents.on('render-process-gone', () => terminals.dispose())
    handle('save-team', teamAction, (action) => {
      if (harness.active)
        throw Error('Vor Änderungen den laufenden Auftrag abschließen oder stoppen.')
      history.team.save(action)
      notify()
    })
    handle('snapshot', z.undefined(), (): Snapshot => ({
      team: history.team.list(),
      runs: history.runs(),
      active: harness.active,
      preview: harness.preview,
      providers,
    }))
    handle('messages', z.uuid(), (id) => history.messages(id))
    handle('start', z.unknown(), (input) => harness.start(input, (p) => providers[p].ready))
    handle('stop', z.undefined(), () => harness.stop())
    handle('refresh', z.undefined(), refresh)
    win.on('close', (e) => {
      if (harness.active) {
        e.preventDefault()
        quitting = true
        harness.stop()
      }
    })
    win.on('closed', () => {
      terminals.dispose()
      history.close()
      app.quit()
    })
    await win.loadURL(page)
    void refresh()
  })
