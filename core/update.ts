import { signerPolicy } from './signer'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { z } from 'zod'
import type { UpdateRequest } from '../shared/update'

const repo = 'https://github.com/umutlocke/NEXUS/releases/download/'
const api = 'https://api.github.com/repos/umutlocke/NEXUS/releases?per_page=100'
const pattern = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})(?:-beta\.(0|[1-9]\d{0,4}))?$/
function parts(v: string) {
  const m = pattern.exec(v)
  if (!m) throw Error('Versionsformat unbekannt.')
  return [+m[1], +m[2], +m[3], Number(m[4] ?? Infinity)]
}
function compare(a: string, b: string) {
  const r = parts(b)
  for (const [i, n] of parts(a).entries()) if (n !== r[i]) return n - r[i]
  return 0
}
const releases = z.array(
  z.object({
    draft: z.boolean(),
    prerelease: z.boolean(),
    tag_name: z.string(),
    assets: z.array(z.unknown()),
  }),
)
const asset = z.object({
  name: z.string(),
  size: z
    .int()
    .positive()
    .max(512 * 1024 * 1024),
  digest: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  browser_download_url: z.string(),
  state: z.literal('uploaded'),
})
export function selectUpdate(input: unknown, current: string, channel: UpdateRequest['channel']) {
  parts(current)
  const candidates = releases
    .parse(input)
    .filter((r) => !r.draft && r.tag_name.startsWith('v'))
    .map((r) => ({ ...r, version: r.tag_name.slice(1) }))
    .filter(
      (r) =>
        pattern.test(r.version) &&
        r.prerelease === r.version.includes('-beta.') &&
        r.prerelease === (channel === 'beta'),
    )
    .sort((a, b) => compare(b.version, a.version))
  const latest = candidates[0]
  if (!latest) return null
  if (compare(latest.version, current) <= 0) return false
  const name = 'NEXUS-' + latest.version + '-Windows-x64.exe'
  const url = repo + latest.tag_name + '/' + name
  const files = latest.assets.filter(
    (x) => x && typeof x === 'object' && 'name' in x && x.name === name,
  )
  const file = asset.safeParse(files[0])
  if (files.length !== 1 || !file.success || file.data.browser_download_url !== url)
    throw Error('Windows-Paket oder SHA-256 fehlt.')
  return { version: latest.version, url, size: file.data.size, hash: file.data.digest.slice(7) }
}
export type Candidate = NonNullable<Exclude<ReturnType<typeof selectUpdate>, false>>
export async function checkRelease(
  version: string,
  channel: UpdateRequest['channel'],
  signal: AbortSignal,
) {
  const response = await fetch(api, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    redirect: 'error',
    headers: { 'User-Agent': 'NEXUS-Updates' },
  })
  if (!response.ok || !response.body) throw Error('Release-Abfrage fehlgeschlagen.')
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body) {
    if ((size += chunk.length) > 8 * 1024 * 1024) throw Error('Zu viele Daten.')
    chunks.push(chunk)
  }
  return selectUpdate(JSON.parse(Buffer.concat(chunks).toString()), version, channel)
}
async function download(url: string, signal: AbortSignal) {
  const r = await fetch(url, { signal, redirect: 'manual' })
  if (r.status === 200) return r
  await r.body?.cancel()
  const next = new URL(r.headers.get('location') ?? '')
  if (
    ![302, 303, 307].includes(r.status) ||
    next.origin !== 'https://release-assets.githubusercontent.com' ||
    next.username ||
    next.password
  )
    throw Error('Unerwartetes Downloadziel.')
  return fetch(next, { signal, redirect: 'error' })
}
export async function stage(
  candidate: Candidate,
  base: string,
  signal: AbortSignal,
  request = download,
) {
  const dir = await mkdtemp(join(base, 'update-'))
  const file = join(dir, 'NEXUS-Setup.exe')
  try {
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(300000)])
    const response = await request(candidate.url, timeout)
    if (response.status !== 200 || !response.body) throw Error('Download fehlgeschlagen.')
    const hash = createHash('sha256')
    let size = 0
    const body = response.body
    async function* bytes() {
      for await (const chunk of body!) {
        if ((size += chunk.length) > candidate.size) throw Error('Paket zu groß.')
        hash.update(chunk)
        yield chunk
      }
    }
    await pipeline(bytes(), createWriteStream(file, { flags: 'wx', mode: 0o600 }), {
      signal: timeout,
    })
    if (size !== candidate.size || hash.digest('hex') !== candidate.hash)
      throw Error('Paket beschädigt.')
    return { file, dir }
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}

const ps = join(
  process.env.SystemRoot ?? 'C:/Windows',
  'System32/WindowsPowerShell/v1.0/powershell.exe',
)
const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command']
// Paths are data, never PowerShell source. Pin to the running signed installation.
const validation = `
${signerPolicy}
$ErrorActionPreference='Stop'
$source=Get-AuthenticodeSignature -LiteralPath $env:NEXUS_SOURCE
if ($source.Status -ne 'Valid' -or !$source.SignerCertificate) { throw 'source' }
$target=Get-AuthenticodeSignature -LiteralPath $env:NEXUS_SETUP
if (!(Test-NexusSigner $source $target)) { throw 'signer' }
if ((Get-FileHash -LiteralPath $env:NEXUS_SETUP -Algorithm SHA256).Hash -ne $env:NEXUS_HASH) { throw 'digest' }
$info=[Diagnostics.FileVersionInfo]::GetVersionInfo($env:NEXUS_SETUP)
if ($info.ProductName -cne 'NEXUS' -or $info.FileDescription -cne 'NEXUS Multi-Agent Operating Workspace' -or $info.ProductVersion -cne $env:NEXUS_VERSION) { throw 'version' }
`
/** Windows ignores case in names. With two spellings the inherited path would win, and modules
 * of PowerShell 7 do not load here. */
export function systemModules(env: NodeJS.ProcessEnv) {
  const own = Object.entries(env).filter(([name]) => name.toLowerCase() !== 'psmodulepath')
  return { ...Object.fromEntries(own), PSModulePath: join(ps, '..', 'Modules') }
}
function options(file: string, c: Candidate) {
  return {
    windowsHide: true,
    cwd: join(ps, '..'),
    env: {
      ...systemModules(process.env),
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,

      NEXUS_SOURCE: process.execPath,
      NEXUS_SETUP: file,
      NEXUS_HASH: c.hash,
      NEXUS_VERSION: c.version,
    },
  }
}
export async function verifyInstaller(file: string, c: Candidate, signal: AbortSignal) {
  const result = await promisify(execFile)(ps, [...args, validation + "\n'OK'"], {
    ...options(file, c),
    signal,
    timeout: 60000,
  })
  if (result.stdout.trim() !== 'OK') throw Error('Signatur ungültig.')
}
export function runInstaller(file: string, c: Candidate) {
  // The window has closed. Keep a read lock through the final validation and spawn.
  const helper = spawn(
    ps,
    [
      ...args,
      `
 $ErrorActionPreference='Stop'
 try {
 $lock=[IO.File]::OpenRead($env:NEXUS_SETUP)
 ${validation}
 $parent=Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue
 if ($parent -and !$parent.WaitForExit(30000)) {throw 'timeout'}

 Remove-Item Env:NEXUS_SOURCE,Env:NEXUS_HASH,Env:NEXUS_VERSION
 $installer=Start-Process -FilePath $env:NEXUS_SETUP -ArgumentList '/S','--updated','--force-run' -PassThru
 $installer.WaitForExit()
 if ($installer.ExitCode -ne 0) {throw 'installer'}
 } catch {
 Add-Type -AssemblyName System.Windows.Forms
 [Windows.Forms.MessageBox]::Show('Update fehlgeschlagen. Bitte NEXUS erneut öffnen und die Sicherung prüfen.','NEXUS')
 } finally {
 if ($lock) {$lock.Dispose()}
 Remove-Item -LiteralPath $env:NEXUS_SETUP -Force
 Remove-Item -LiteralPath (Split-Path -Parent $env:NEXUS_SETUP)
 }
 `,
    ],
    { ...options(file, c), detached: true, stdio: 'ignore' },
  )
  helper.unref()
  return helper
}
