// Offline entry point for letter-manage-ui.mjs. Keeps every prompt so the test can read them.
const { Providers } = require('../dist/core/providers.js')
globalThis.prompts = []
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
Providers.prototype.invoke = async (provider, prompt) => {
  globalThis.prompts.push(prompt)
  return 'Künstliche Antwort'
}
require('../dist/core/main.js')
