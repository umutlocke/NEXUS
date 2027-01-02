// NEXUS for the local benchmark. Only LM Studio on this computer may answer, every other provider
// is replaced before NEXUS loads, and other network addresses are blocked.
const { Providers } = require('../../dist/core/providers.js')
const { dialog, net } = require('electron')
const real = globalThis.fetch
globalThis.fetch = async (url, options) => {
  if (new URL(url).origin !== 'http://127.0.0.1:1234') throw Error('Im Test gesperrt.')
  return real(url, options)
}
net.request = net.fetch = () => {
  throw Error('Im Test gesperrt.')
}
const { probe, invoke } = Providers.prototype
Providers.prototype.probe = async function (provider, ...rest) {
  return provider === 'studio'
    ? probe.call(this, provider, ...rest)
    : { ready: false, label: 'Gesperrt', version: '' }
}
Providers.prototype.invoke = async function (provider, ...rest) {
  if (provider !== 'studio') throw Error('Im Test gesperrt.')
  return invoke.call(this, provider, ...rest)
}
dialog.showMessageBoxSync = () => 1
dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
require('../../dist/core/main.js')
