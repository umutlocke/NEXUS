const { Providers } = require('../dist/core/providers.js')
let checks = 0
Providers.prototype.probe = async function (p) {
  const base = { ready: true, version: '1', label: 'Test' }
  if (p === 'codex') return { ...base, customModel: ++checks > 1, effortLevels: ['high'] }
  if (p === 'claude') return { ...base, ready: false, label: 'Anmeldung nötig' }
  if (p === 'ollama') return { ...base, models: [{ name: 'mini', levels: [false, true] }] }
  return { ...base, models: [{ name: 'local', levels: [] }] }
}
Providers.prototype.invoke = async () => {
  throw Error('Kein Modellauftrag im Test')
}
require('../dist/core/main.js')
