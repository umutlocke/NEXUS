// Offline-only entry point for desk-ui.mjs. Answers wait for the test.
const { Providers } = require('../dist/core/providers.js')
const { dialog } = require('electron')
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
global.answers = {}
// Answers when the test allows it, so a running order can be looked at.
Providers.prototype.invoke = (provider, prompt, signal, publish) =>
  new Promise((resolve, reject) => {
    publish('Teilantwort')
    signal.addEventListener('abort', () => reject(Error('Unterbrochen')), { once: true })
    global.answers[provider] = () => resolve('Antwort von ' + provider)
  })
dialog.showMessageBoxSync = () => 1
require('../dist/core/main.js')
