import { chmod, access } from 'node:fs/promises'
import { join } from 'node:path'
if (process.platform !== 'darwin')
  throw Error('Das DMG benötigt macOS. GitHub Actions oder einen Mac verwenden.')
const native = join('node_modules', 'node-pty', 'prebuilds', 'darwin-' + process.arch)
await access(join(native, 'pty.node'))
await chmod(join(native, 'spawn-helper'), 0o755)
console.log('PTY helper ready', process.arch)
