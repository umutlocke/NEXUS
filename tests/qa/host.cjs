// Offline Electron entry point for the QA measurement scripts.
// It replaces every provider probe and model call with deterministic local code.
// No CLI, network request, model or paid service is started.
// Playwright adds these switches to Electron. A normal NEXUS start does not have them,
// so remove them for the minimized measurement.
const { app: electronApp } = require('electron')
for (const flag of [
  'disable-background-timer-throttling',
  'disable-renderer-backgrounding',
  'disable-backgrounding-occluded-windows',
]) {
  try {
    electronApp.commandLine.removeSwitch(flag)
  } catch {
    /* ignore */
  }
}
const { Providers } = require('../../dist/core/providers.js')
const load = (globalThis.qa = { now: 0, most: 0, calls: 0 })
const delay = () => Number(process.env.NEXUS_QA_CALL_MS || 300)
Providers.prototype.probe = async () => ({ ready: true, label: 'Offline-Test', version: 'Test' })
Providers.prototype.invoke = async (provider, prompt, signal, publish) => {
  load.calls++
  load.most = Math.max(load.most, ++load.now)
  try {
    const total = delay()
    const chunks = 10
    for (let i = 0; i < chunks; i++) {
      if (signal.aborted) throw Error('Unterbrochen')
      publish('Teil ' + i)
      await new Promise((resolve) => setTimeout(resolve, total / chunks))
    }
    return 'Künstliche Antwort'
  } finally {
    load.now--
  }
}
globalThis.qaConcurrent = async (n) => {
  const provider = new Providers(process.cwd())
  const started = performance.now()
  await Promise.all(
    Array.from({ length: n }, (_, i) =>
      provider.invoke('codex', 'Parallel ' + i, new AbortController().signal, () => {}),
    ),
  )
  return { ms: Math.round(performance.now() - started), ...load }
}
require('../../dist/core/main.js')
