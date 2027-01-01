// Offline entry point for message-ui.mjs. The answer arrives in small parts like from a model.
const { Providers } = require('../dist/core/providers.js')
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
Providers.prototype.invoke = async (provider, prompt, signal, publish) => {
  const { answer } = await import('./message-demo.mjs')
  const parts = 30
  for (let i = 1; i <= parts; i++) {
    signal.throwIfAborted()
    publish(answer.slice(0, Math.ceil((answer.length * i) / parts)))
    await new Promise((r) => setTimeout(r, 90))
  }
  return answer
}
require('../dist/core/main.js')
