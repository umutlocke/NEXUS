// Ausschließlich der Offline-Test startet diesen Electron-Einstieg.
const { Providers, command } = require('../dist/core/providers.js')
Providers.prototype.probe = async () => ({ ready: true, version: '', label: 'Offline-Test' })
Providers.prototype.invoke = async function (provider, prompt, signal, publish) {
  if (prompt.includes('Abbruchprobe')) {
    if (provider !== 'claude') throw Error('Falscher Anbieter')
    // Ein echter Unterprozess meldet seine Bereitschaft und wartet bis zum Stopp.
    await command(
      process.argv.find((arg) => arg.startsWith('--beta-node=')).slice('--beta-node='.length),
      ['-e', 'console.log("bereit"); setInterval(()=>{},1000)'],
      this.cwd,
      '',
      signal,
      25000,
      () => publish('Zwischenstand'),
    )
    throw Error('Prozess unerwartet beendet')
  }
  if (prompt.includes('Ausfallprobe')) throw Error('Testanbieter nicht erreichbar')
  if (provider === 'codex') return '221'
  if (prompt.includes('"entwurf":"221"')) return 'Korrekt'
  throw Error('Entwurf fehlt')
}
require('../dist/core/main.js')
