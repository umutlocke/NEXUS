// Runs the program code of a packaged version with simulated providers, used by upgrade-work.mjs.
// The barriers stand before NEXUS loads. It binds its providers at the start, replacing them later
// would leave real calls possible.
const { appendFileSync } = require('node:fs')
const children = require('node:child_process')
const { join } = require('node:path')
const { app, dialog, net } = require('electron')
const { NEXUS_TEST_APP: archive, NEXUS_TEST_CALLS: log, NEXUS_TEST_PLAN: plan } = process.env

const refuse = (what) => () => {
  appendFileSync(log + '.gesperrt', what + '\n')
  throw Error('Im Test gesperrt: ' + what)
}
for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'])
  children[name] = refuse('Programmstart')
globalThis.fetch = async () => refuse('Netzwerk')()
net.request = net.fetch = refuse('Netzwerk')
for (const name of ['node:http', 'node:https']) {
  const module = require(name)
  module.request = module.get = refuse('Netzwerk')
}

const { Providers } = require(join(archive, 'dist/core/providers.js'))
for (const name of ['probe', 'invoke'])
  if (typeof Providers.prototype[name] !== 'function') throw Error('Anbieter nicht ersetzbar.')
Providers.prototype.probe = async () => ({
  ready: true,
  label: 'Simulation',
  version: 'Test',
  models: [{ name: 'mini', levels: [] }],
})
const answers = JSON.parse(plan)
Providers.prototype.invoke = (provider, _prompt, signal, _publish, _model, report) => {
  appendFileSync(log, provider + '\n')
  const answer = answers.shift()
  report?.({ tokens: 10 })
  if (answer === 'Ausfall') return Promise.reject(Error('Verbindung getrennt'))
  if (!answer) return Promise.resolve('Antwort von ' + provider)
  return new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(Error('Ende')), { once: true }),
  )
}
globalThis.asked = []
dialog.showMessageBoxSync = (_win, options) => {
  asked.push(options.detail)
  return 1
}
globalThis.steps = (task, data) =>
  JSON.stringify(
    require(join(archive, 'dist/shared/plan.js')).plan(
      task,
      data.team,
      (p) => data.providers[p].ready,
      data,
    ),
  )
if (process.env.NEXUS_TEST_BARRIERS) {
  const held = []
  for (const attempt of [
    () => children.spawn('codex', ['exec']),
    () => children.execFile('claude', ['-p']),
    () => require('node:https').request('https://localhost'),
  ])
    try {
      attempt()
      held.push(false)
    } catch {
      held.push(true)
    }
  globalThis.held = fetch('http://localhost').then(
    () => [...held, false],
    () => [...held, true],
  )
} else require(join(archive, 'dist/core/main.js'))
