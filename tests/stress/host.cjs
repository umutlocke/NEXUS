// Offline Electron entry point used only by ui.mjs. No CLI, network or model is started.
const { Providers } = require('../../dist/core/providers.js')
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
Providers.prototype.invoke = async (provider, prompt, signal, publish) => {
  if (prompt.includes('Hängt'))
    return new Promise((resolve, reject) =>
      signal.addEventListener('abort', () => reject(Error('Unterbrochen')), { once: true }),
    )
  for (let i = 0; i < 20; i++) publish('Teil ' + i)
  if (prompt.includes('Abbruch')) throw Error('Verbindung unterbrochen.')
  return 'Künstliche Antwort'
}
require('../../dist/core/main.js')
