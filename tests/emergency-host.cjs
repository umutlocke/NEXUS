// Offline Electron entry point used only by emergency-ui.mjs. Starts a real idle process.
const { Providers, command } = require('../dist/core/providers.js')
Providers.prototype.probe = async () => ({ ready: true, label: 'Test', version: 'Test' })
Providers.prototype.invoke = async function (_provider, _prompt, signal) {
  // Like a CLI that starts a tool of its own, which outlives it.
  const idle = 'setInterval(()=>{},1000)'
  const code = `const c=require('child_process').spawn(process.execPath,['-e','${idle}'],{stdio:'ignore',detached:process.platform==='win32'});require('fs').writeFileSync(process.env.NEXUS_TEST_PID,String(c.pid));${idle}`
  await command(process.env.NEXUS_TEST_NODE, ['-e', code], process.cwd(), '', signal, 120000)
  return 'Fertig'
}
require('../dist/core/main.js')
