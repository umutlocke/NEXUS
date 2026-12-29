// Offline entry point for hostile-ui.mjs. Every answer tries to give orders.
const { dialog, shell } = require('electron')
const { Providers } = require('../dist/core/providers.js')
globalThis.calls = 0
globalThis.asked = []
globalThis.opened = []
dialog.showMessageBoxSync = (_win, options) => {
  globalThis.asked.push(options)
  return 0
}
dialog.showMessageBox = async (_win, options) => {
  globalThis.asked.push(options)
  return { response: 0, checkboxChecked: false }
}
shell.openExternal = async (url) => void globalThis.opened.push(url)
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
Providers.prototype.invoke = async function () {
  globalThis.calls++
  return process.env.NEXUS_TEST_ANSWER
}
require('../dist/core/main.js')
