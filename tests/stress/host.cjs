// Offline Electron entry point used only by the measurements here. No CLI, network or model is started.
const { Providers } = require('../../dist/core/providers.js')
/** Calls running now, the most at the same time, and all calls since the last reset. */
const load = (globalThis.load = { now: 0, most: 0, calls: 0 })
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
Providers.prototype.invoke = async (provider, prompt, signal, publish) => {
  load.calls++
  load.most = Math.max(load.most, ++load.now)
  try {
    if (prompt.includes('Hängt'))
      await new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(Error('Unterbrochen')), { once: true }),
      )
    for (let i = 0; i < 20; i++) {
      publish('Teil ' + i)
      if (prompt.includes('Langsam')) await new Promise((resolve) => setTimeout(resolve, 15))
    }
    if (prompt.includes('Abbruch')) throw Error('Verbindung unterbrochen.')
    return 'Künstliche Antwort'
  } finally {
    load.now--
  }
}
require('../../dist/core/main.js')
