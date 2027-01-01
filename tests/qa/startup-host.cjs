// QA01 instrumentation entry point. It uses the real providers and only records
// timing marks. It does not start a model call, CLI request or network service by itself.
const started = performance.now()
globalThis.qaStartup = {
  t0: started,
  probeCalls: [],
  phases: {},
}
const { app } = require('electron')
app.whenReady().then(() => {
  globalThis.qaStartup.phases.appReadyMs = Math.round(performance.now() - started)
})

const profile = require('../../dist/core/profile.js')
const originalOpen = profile.openProfile
profile.openProfile = async (...args) => {
  const begin = performance.now()
  try {
    const result = await originalOpen(...args)
    globalThis.qaStartup.phases.openProfileMs = Math.round(performance.now() - begin)
    globalThis.qaStartup.phases.openProfileDoneMs = Math.round(performance.now() - started)
    return result
  } catch (error) {
    globalThis.qaStartup.phases.openProfileErrorMs = Math.round(performance.now() - begin)
    throw error
  }
}

const extensions = require('../../dist/core/extensions.js')
const originalProbeAll = extensions.probeAll
extensions.probeAll = async (...args) => {
  const begin = performance.now()
  try {
    const result = await originalProbeAll(...args)
    globalThis.qaStartup.phases.probeBatchMs = Math.round(performance.now() - begin)
    globalThis.qaStartup.phases.probeBatchDoneMs = Math.round(performance.now() - started)
    globalThis.qaStartup.phases.probeLabels = Object.fromEntries(
      Object.entries(result).map(([k, v]) => [k, v.label]),
    )
    return result
  } catch (error) {
    globalThis.qaStartup.phases.probeErrorMs = Math.round(performance.now() - begin)
    throw error
  }
}

const providers = require('../../dist/core/providers.js')
const originalProbe = providers.Providers.prototype.probe
providers.Providers.prototype.probe = async function (...args) {
  const begin = performance.now()
  try {
    return await originalProbe.apply(this, args)
  } finally {
    globalThis.qaStartup.probeCalls.push({
      provider: args[0],
      ms: Math.round(performance.now() - begin),
    })
  }
}

const { Providers } = providers
Providers.prototype.invoke = async () => {
  throw Error('QA01 misst nur den Start. Modellaufrufe sind gesperrt.')
}

const mainBegin = performance.now()
require('../../dist/core/main.js')
globalThis.qaStartup.phases.mainLoadMs = Math.round(performance.now() - mainBegin)
