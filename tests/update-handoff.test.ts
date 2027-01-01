import { test, expect, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { execFileSync, spawn as start } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, open, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const calls = vi.hoisted(() => [] as { script: string; env: Record<string, string> }[])
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn: (_: string, args: string[], options: { env: Record<string, string> }) => {
    calls.push({ script: args.at(-1)!, env: options.env })
    return { unref() {} }
  },
}))
import { runInstaller, systemModules, verifyInstaller } from '../core/update'
import { signerPolicy } from '../core/signer'

const windows = process.platform === 'win32'
const ps = join(
  process.env.SystemRoot ?? 'C:/Windows',
  'System32/WindowsPowerShell/v1.0/powershell.exe',
)
const env = systemModules(process.env)
const run = (script: string, more = {}) =>
  execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true,
    encoding: 'utf8',
    env: { ...env, ...more },
  })
const sha = async (file: string) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')

test('Geerbter Modulpfad von PowerShell 7 gewinnt in keiner Schreibweise', () => {
  const env = systemModules({ PSMODULEPATH: 'fremd', PSModulePath: 'fremd', Path: 'bleibt' })
  expect(Object.keys(env).sort()).toEqual(['PSModulePath', 'Path'])
  expect(env.PSModulePath).not.toBe('fremd')
})

// Windows PowerShell starts several times here, each start takes one to two seconds on CI.
test.runIf(windows)(
  'Echte Windows-Signatur: verändertes und fremdes Paket abgelehnt',
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nexus-signature-'))
    try {
      // node.exe is signed and is also the running program, so the signer matches.
      const same = join(dir, 'same.exe')
      await copyFile(process.execPath, same)
      const check = async (file: string) =>
        verifyInstaller(
          file,
          { version: '1.0.0', url: '', size: 1, hash: await sha(file) },
          new AbortController().signal,
        ).then(
          () => 'ok',
          (e: { stderr?: string }) => /(source|signer|digest|version)/.exec(e.stderr ?? '')?.[1],
        )
      // Passes signature and hash and fails only at the product name.
      expect(await check(same)).toBe('version')
      const handle = await open(same, 'r+')
      await handle.write(Buffer.from([1, 2, 3, 4]), 0, 4, Math.floor((await stat(same)).size / 2))
      await handle.close()
      expect(await check(same)).toBe('signer')
      const plain = join(dir, 'plain.exe')
      await writeFile(plain, 'MZ')
      expect(await check(plain)).toBe('signer')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  },
  30000,
)

test.runIf(windows)(
  'Zertifikatswechsel mit echten Zertifikaten',
  () => {
    // The certificates exist only in memory. No certificate store is touched.
    const out = run(`${signerPolicy}
$ErrorActionPreference='Stop'
$profile='1.3.6.1.4.1.311.97.990309390.766961637.194916062.941502583'
function New-Cert($subject,$id,$ca,$keyId) {
  $key=[Security.Cryptography.RSA]::Create(2048)
  $r=New-Object Security.Cryptography.X509Certificates.CertificateRequest($subject,$key,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $oids=New-Object Security.Cryptography.OidCollection
  foreach($o in @('1.3.6.1.5.5.7.3.3','1.3.6.1.4.1.311.97.1.0',$id)) { if($o){[void]$oids.Add((New-Object Security.Cryptography.Oid($o)))} }
  $r.CertificateExtensions.Add((New-Object Security.Cryptography.X509Certificates.X509EnhancedKeyUsageExtension($oids,$false)))
  $aki=[byte[]](@(0x30,0x16,0x80,0x14)+@(1..20 | ForEach-Object {$keyId}))
  $r.CertificateExtensions.Add((New-Object Security.Cryptography.X509Certificates.X509Extension('2.5.29.35',$aki,$false)))
  $issuer=New-Object Security.Cryptography.X509Certificates.X500DistinguishedName($ca)
  $gen=[Security.Cryptography.X509Certificates.X509SignatureGenerator]::CreateForRSA($key,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $serial=[byte[]](1..8 | ForEach-Object {Get-Random -Maximum 127})
  $r.Create($issuer,$gen,[DateTimeOffset]::UtcNow.AddDays(-1),[DateTimeOffset]::UtcNow.AddDays(2),$serial)
}
function Sig($cert) { @{Status='Valid';SignerCertificate=$cert;TimeStamperCertificate=1} }
$a=New-Cert 'CN=NEXUS Test, O=NEXUS Test, C=DE' $profile 'CN=Test CA 01' 7
'wechsel ' + (Test-NexusSigner (Sig $a) (Sig (New-Cert 'CN=NEXUS Test, O=NEXUS Test, C=DE' $profile 'CN=Test CA 01' 7)))
'inhaber ' + (Test-NexusSigner (Sig $a) (Sig (New-Cert 'CN=Fremd, O=Fremd, C=DE' $profile 'CN=Test CA 01' 7)))
'profil ' + (Test-NexusSigner (Sig $a) (Sig (New-Cert 'CN=NEXUS Test, O=NEXUS Test, C=DE' '1.3.6.1.4.1.311.97.1.2.3.4' 'CN=Test CA 01' 7)))
'ohneprofil ' + (Test-NexusSigner (Sig $a) (Sig (New-Cert 'CN=NEXUS Test, O=NEXUS Test, C=DE' $null 'CN=Test CA 01' 7)))
'aussteller ' + (Test-NexusSigner (Sig $a) (Sig (New-Cert 'CN=NEXUS Test, O=NEXUS Test, C=DE' $profile 'CN=Test CA 02' 7)))
'schluessel ' + (Test-NexusSigner (Sig $a) (Sig (New-Cert 'CN=NEXUS Test, O=NEXUS Test, C=DE' $profile 'CN=Test CA 01' 9)))
`)
    expect(out.trim().split(/\r?\n/)).toEqual([
      'wechsel True',
      'inhaber False',
      'profil False',
      'ohneprofil False',
      'aussteller False',
      'schluessel False',
    ])
  },
  30000,
)

test.runIf(windows)(
  'Übergabe: Installer startet erst nach NEXUS und nur mit unverändertem Paket',
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nexus-handoff-'))
    try {
      // A harmless stand-in with the same version fields. It only writes down its arguments.
      const stand = join(dir, 'stand-in.exe')
      run(
        `Add-Type -OutputType ConsoleApplication -OutputAssembly $env:OUT -TypeDefinition @'
using System; using System.IO; using System.Reflection;
[assembly: AssemblyProduct("NEXUS")]
[assembly: AssemblyTitle("NEXUS Multi-Agent Operating Workspace")]
[assembly: AssemblyInformationalVersion("1.0.0")]
class P { static int Main(string[] a) {
  File.WriteAllText(Environment.GetEnvironmentVariable("NEXUS_TEST_LOG"), DateTime.UtcNow.Ticks + " " + string.Join(" ", a));
  return Environment.GetEnvironmentVariable("NEXUS_TEST_FAIL") == "1" ? 3 : 0; } }
'@`,
        { OUT: stand },
      )
      const real = await vi.importActual<typeof import('node:child_process')>('node:child_process')
      async function handoff(name: string, fail: boolean, change: boolean) {
        const folder = join(dir, name)
        await mkdir(folder)
        const file = join(folder, 'NEXUS-Setup.exe')
        await copyFile(stand, file)
        const hash = change ? '0'.repeat(64) : await sha(file)
        calls.length = 0
        runInstaller(file, { version: '1.0.0', url: '', size: 1, hash })
        expect(calls).toHaveLength(1)
        // Stands for the closing NEXUS. This test itself keeps running.
        const parent = real.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 1500)'], {
          windowsHide: true,
        }) as ReturnType<typeof start>
        let ended = 0
        parent.on('exit', () => (ended = Date.now()))
        const own = 'Get-Process -Id ' + process.pid
        const show = '[Windows.Forms.MessageBox]::Show('
        expect(calls[0].script).toContain(own)
        expect(calls[0].script).toContain(show)
        // Only the signature result and the message window are replaced.
        const script =
          "function Get-AuthenticodeSignature($LiteralPath) { @{Status='Valid';SignerCertificate=@{Thumbprint='A'}} }\n" +
          "function Show-Error($text,$title) { 'meldung' }\n" +
          calls[0].script
            .replace(own, 'Get-Process -Id ' + parent.pid)
            .replace(
              /\[Windows\.Forms\.MessageBox\]::Show\(('[^']*'),('[^']*')\)/,
              'Show-Error $1 $2',
            )
        const log = join(dir, name + '.txt')
        const output = await new Promise<string>((done) => {
          let text = ''
          const child = real.spawn(ps, ['-NoProfile', '-NonInteractive', '-Command', script], {
            windowsHide: true,
            env: { ...calls[0].env, NEXUS_TEST_LOG: log, NEXUS_TEST_FAIL: fail ? '1' : '' },
          })
          child.stdout.on('data', (d) => (text += d))
          child.on('close', () => done(text.trim()))
        })
        parent.kill()
        const started = existsSync(log) ? await readFile(log, 'utf8') : ''
        return { output, started, ended, left: existsSync(folder) }
      }
      const good = await handoff('gut', false, false)
      expect(good).toMatchObject({ output: '', left: false })
      expect(good.started).toMatch(/^\d+ \/S --updated --force-run$/)
      // .NET ticks to milliseconds since 1970.
      const at = Number(BigInt(good.started.split(' ')[0]) / 10000n - 62135596800000n)
      expect(good.ended).toBeGreaterThan(0)
      expect(at).toBeGreaterThanOrEqual(good.ended - 50)
      expect(await handoff('veraendert', false, true)).toMatchObject({
        output: 'meldung',
        started: '',
        left: false,
      })
      const failed = await handoff('abbruch', true, false)
      expect(failed).toMatchObject({ output: 'meldung', left: false })
      expect(failed.started).not.toBe('')
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 5 })
    }
  },
  60000,
)
