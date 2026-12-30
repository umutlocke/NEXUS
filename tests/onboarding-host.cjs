// Offline-only entry point for onboarding-ui.mjs. NEXUS_READY=1 pretends that two providers work.
const { dialog } = require('electron')
const { Providers } = require('../dist/core/providers.js')
const missing = { ready: false, version: '', label: 'Nicht gefunden' }
Providers.prototype.probe = async function (p) {
  if (!process.env.NEXUS_READY) return missing
  if (p === 'codex') return { ready: true, version: 'Test', label: 'Bereit' }
  if (p === 'ollama')
    return {
      ready: true,
      version: 'Test',
      label: 'Bereit',
      models: [{ name: 'mini:1b', levels: [] }],
    }
  return missing
}
global.modelCalls = 0
Providers.prototype.invoke = async () => {
  global.modelCalls++
  throw Error('Kein Modellauftrag im Test')
}
global.folder = undefined
dialog.showOpenDialogSync = () => global.folder && [global.folder]
require('../dist/core/main.js')
