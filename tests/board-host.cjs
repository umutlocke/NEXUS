// Offline Electron entry point used only by board-ui.mjs.
const { Providers } = require('../dist/core/providers.js')
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
let calls = 0
Providers.prototype.invoke = async function (provider, prompt, signal, publish, model, report) {
  const { schritt, beitraege } = JSON.parse(prompt)
  ++calls
  if (calls === 2)
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(Error('Unterbrochen')), { once: true })
    })
  report({ tokens: 12 })
  if (beitraege) return 'Review über ' + beitraege.length + ' Beiträge nach ' + calls + ' Aufrufen'
  return 'Fertig · ' + schritt
}
require('../dist/core/main.js')
