// Offline-only entry point for desk-ui.mjs. Loads the copy of the build with the workspace page.
const { Providers } = require('../tmp/core/providers.js')
const { dialog } = require('electron')
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
// Answers when the test allows it, so a running order can be looked at.
Providers.prototype.invoke = (provider, prompt, signal, publish) =>
  new Promise((resolve, reject) => {
    publish('Teilantwort')
    signal.addEventListener('abort', () => reject(Error('Unterbrochen')), { once: true })
    global.answer = () => resolve('Antwort von ' + provider)
  })
dialog.showMessageBoxSync = () => 1
require('../tmp/core/main.js')
