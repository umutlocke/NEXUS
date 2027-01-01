// Offline Electron entry point used only by board-ui.mjs.
const { Providers } = require('../dist/core/providers.js')
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
let calls = 0
Providers.prototype.invoke = async function (provider, prompt, signal, publish, model, report) {
  if (prompt.includes('Wissensprobe'))
    return prompt.includes('Kurztest') && !prompt.includes('Langtext')
      ? 'Kurzfassung erfolgreich'
      : 'Falsche Auswahl'
  const { schritt, beitraege } = JSON.parse(prompt)
  if (JSON.parse(prompt).auftrag === 'Ausfallprobe') {
    if (model === 'plus') return 'Reserve bestätigt'
    throw Error('429 quota')
  }
  if (JSON.parse(prompt).auftrag === 'Kurztext') {
    if (JSON.parse(prompt).antrag) return '{"nexus":"approve","reason":"Fachfrage"}'
    if (beitraege) return 'Wechsel geprüft'
    return model === 'plus' ? 'Lösung Plus' : '{"nexus":"raise","reason":"Komplex"}'
  }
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
