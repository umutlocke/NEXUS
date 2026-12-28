import { cpSync, readFileSync, mkdirSync, writeFileSync, mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../', import.meta.url))
const output = resolve(process.argv[2] || join(root, 'release', 'team'))
mkdirSync(output, { recursive: true })
const staging = mkdtempSync(join(output, 'nexus-team-'))
const dir = join(staging, 'nexus-team')
mkdirSync(dir)
const copy = (from, to = from) =>
  cpSync(join(root, from), join(dir, to), {
    recursive: true,
    filter: (f) => !f.includes('node_modules') || !f.endsWith('.ts'),
  })
for (const file of ['core/team-server.js', 'core/team-maintenance.js', 'shared/collab.js'])
  copy('dist/' + file)
for (const file of [
  'install.sh',
  'runtime.sh',
  'probe.mjs',
  'smoke.sh',
  'Caddyfile',
  'nexus-team.service',
  'nexus-edge.service',
  'nexus-backup.service',
  'nexus-backup.timer',
  'README.md',
])
  copy('deploy/team/' + file, file)
copy('docs/entwicklung/TEAMBEREICH.md', 'TEAMBEREICH.md')
const version = JSON.parse(
  readFileSync(join(root, 'node_modules/zod/package.json'), 'utf8'),
).version
if (
  version !==
  JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/zod']
    .version
)
  throw Error('Zod-Version prüfen.')
for (const file of ['LICENSE', 'package.json', 'index.cjs']) copy('node_modules/zod/' + file)
cpSync(join(root, 'node_modules/zod/v4'), join(dir, 'node_modules/zod/v4'), {
  recursive: true,
  filter: (f) =>
    !f.split(/[\\/]/).at(-1).includes('.') || f.endsWith('.cjs') || f.endsWith('package.json'),
})
const archive = join(output, 'NEXUS-Team-Linux-x64.tar.gz')
execFileSync('tar', ['-czf', archive, '-C', staging, 'nexus-team'])
const hash = createHash('sha256').update(readFileSync(archive)).digest('hex')
writeFileSync(archive + '.sha256', hash + '  NEXUS-Team-Linux-x64.tar.gz\n')
console.log(archive, hash)
