const { app, dialog, BrowserWindow } = require('electron')
const { writeFileSync, mkdtempSync } = require('node:fs')
const { join } = require('node:path')
const { EventEmitter } = require('node:events')
const updater = require('../dist/core/update.js')
const backup = require('../dist/core/backup.js')
// Presses the emergency stop of the page at the named moment.
const halt = async (moment) => {
  if (globalThis.haltAt !== moment) return
  globalThis.haltAt = undefined
  const [win] = BrowserWindow.getAllWindows()
  globalThis.halted = await win.webContents.executeJavaScript(
    "window.nexus.halt().then(() => 'ok', (e) => String(e))",
  )
}
const { saveProfile } = backup
backup.saveProfile = async (...args) => {
  await halt('backup')
  return saveProfile(...args)
}
Object.defineProperty(app, 'isPackaged', { value: true })
app.getVersion = () => '0.9.0-beta.7'
const marker = () => join(app.getPath('userData'), 'installer-requested')
updater.checkRelease = async () => ({ version: '0.9.0-beta.8', size: 1024 })
updater.stage = async (_, base, signal) => {
  await halt('download')
  signal.throwIfAborted()
  const dir = mkdtempSync(join(base, 'update-'))
  return { dir, file: join(dir, 'test-only') }
}
updater.verifyInstaller = async () => {}
updater.runInstaller = () => {
  writeFileSync(marker(), 'requested')
  const child = new EventEmitter()
  setImmediate(() => child.emit('spawn'))
  return child
}
dialog.showMessageBox = async () => {
  await halt('question')
  return { response: globalThis.approved ? 1 : 0 }
}
dialog.showMessageBoxSync = () => 1
require('./capabilities-host.cjs')
