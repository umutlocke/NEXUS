// Offline-only entry point for project-ui.mjs
const { Providers } = require('../dist/core/providers.js')
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
Providers.prototype.invoke = async function (p, prompt) {
  const data = JSON.parse(prompt)
  if (data.auftrag !== 'Kommentar ergänzen' || data.datei !== 'demo.ts')
    throw Error('Auftrag prüfen')
  return JSON.stringify({ text: '// Beispiel\n' + data.inhalt })
}
require('../dist/core/main.js')
