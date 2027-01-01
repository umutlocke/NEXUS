// Offline Electron entry point used only by fallback-restart-ui.mjs. A call waits for its answer.
const { appendFileSync, existsSync } = require('node:fs')
const { dialog } = require('electron')
const { Providers } = require('../dist/core/providers.js')
globalThis.asked = []
globalThis.calls = []
dialog.showMessageBoxSync = (_win, options) => {
  asked.push(options.detail)
  return 1
}
Providers.prototype.probe = async (provider) => ({
  ready: !(provider === 'ollama' && existsSync(process.env.NEXUS_TEST_OFFLINE)),
  label: 'Offline-Test',
  version: 'Test',
  models: [{ name: 'mini', levels: [] }],
})
Providers.prototype.invoke = (provider, _prompt, signal) =>
  new Promise((resolve, reject) => {
    // A file also keeps the calls of sessions that were killed.
    appendFileSync(process.env.NEXUS_TEST_CALLS, provider + '\n')
    calls.push({ resolve, fail: (text) => reject(Error(text)) })
    signal.addEventListener('abort', () => reject(Error('Ende')), { once: true })
  })
require('../dist/core/main.js')
