import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function plan(version, tag) {
  const integer = '(0|[1-9][0-9]{0,4})'
  const valid = new RegExp(
    '^' + integer + '[.]' + integer + '[.]' + integer + '(-beta[.]' + integer + ')?$',
  )
  if (typeof version !== 'string' || !valid.test(version) || tag !== 'v' + version)
    throw Error('Tag und package.json müssen übereinstimmen.')
  return {
    tag,
    beta: version.includes('-beta.'),
    names: ['Windows-x64.exe', 'macOS-x64.dmg', 'macOS-arm64.dmg'].map(
      (s) => 'NEXUS-' + version + '-' + s,
    ),
  }
}
export async function collect(dir, release) {
  const actual = await readdir(dir)
  if (actual.length !== release.names.length || !release.names.every((n) => actual.includes(n)))
    throw Error('Drei eindeutige Plattformpakete erforderlich.')
  const lines = []
  for (const name of release.names) {
    const path = join(dir, name)
    const stat = await lstat(path)
    if (
      !stat.isFile() ||
      !stat.size ||
      stat.size > (name.endsWith('.exe') ? 512 : 2047) * 1024 * 1024
    )
      throw Error('Paket ungültig: ' + name)
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
    lines.push(hash.digest('hex') + '  ' + name)
  }
  return lines.join('\n') + '\n'
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [tag, dir] = process.argv.slice(2)
  const release = plan(JSON.parse(await readFile('package.json', 'utf8')).version, tag)
  if (dir) {
    const content = await collect(dir, release)
    await writeFile(join(dir, 'SHA256SUMS.txt'), content, { flag: 'wx' })
    console.log(content)
  }
  console.log(release.beta ? 'Beta' : 'Stable', tag)
}
