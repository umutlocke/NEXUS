const { app, dialog } = require('electron')
const { writeFileSync, mkdtempSync } = require('node:fs')
const { join } = require('node:path')
const { EventEmitter } = require('node:events')
const updater = require('../dist/core/update.js')
Object.defineProperty(app, 'isPackaged', { value: true })
app.getVersion = () => '0.9.0-beta.7'
const marker = () => join(app.getPath('userData'), 'installer-requested')
updater.checkRelease = async () => ({ version: '0.9.0-beta.8', size: 1024 })
updater.stage = async (_, base) => ({ dir: mkdtempSync(join(base, 'update-')), file: 'test-only' })
updater.verifyInstaller = async () => {}
updater.runInstaller = () => {
  writeFileSync(marker(), 'requested')
  const child = new EventEmitter()
  setImmediate(() => child.emit('spawn'))
  return child
}
dialog.showMessageBox = async () => ({ response: globalThis.approved ? 1 : 0 })
require('./capabilities-host.cjs')
