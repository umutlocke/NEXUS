// Offline Electron entry point used only by queue-ui.mjs. A call waits until the test answers it.
const { Providers } = require('../dist/core/providers.js')
const { dialog } = require('electron')
globalThis.calls = []
globalThis.asked = []
globalThis.choice = 1
dialog.showMessageBoxSync = (_win, options) => {
  asked.push({ ...options, sync: true })
  return choice
}
dialog.showMessageBox = async (_win, options) => {
  asked.push(options)
  return { response: choice, checkboxChecked: false }
}
Providers.prototype.probe = async () => ({ ready: true, label: 'Test', version: 'Test' })
Providers.prototype.invoke = (_provider, prompt, signal) =>
  new Promise((resolve, reject) => {
    calls.push({ prompt, answer: resolve })
    signal.addEventListener('abort', () => reject(Error('Ende')), { once: true })
  })
require('../dist/core/main.js')
