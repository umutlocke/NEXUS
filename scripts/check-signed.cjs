const { signerPolicy } = require('../dist/core/signer.js')
const { systemModules } = require('../dist/core/update.js')
const { execFileSync } = require('node:child_process')
const { join } = require('node:path')
const [app, setup] = process.argv.slice(2)
if (!app || !setup || !process.env.NEXUS_PROFILE_OID) throw Error('Profilkennung erforderlich')
const script =
  signerPolicy +
  `
$ErrorActionPreference='Stop'
$source=Get-AuthenticodeSignature -LiteralPath $env:NEXUS_SOURCE
$target=Get-AuthenticodeSignature -LiteralPath $env:NEXUS_SETUP
if (!(Test-NexusSigner $source $target)) {throw 'signer'}
foreach ($sig in @($source,$target)) {
 if (!$sig.TimeStamperCertificate -or (Get-ProfileId $sig.SignerCertificate) -cne $env:NEXUS_PROFILE_OID) {throw 'profile'}
}
$info=[Diagnostics.FileVersionInfo]::GetVersionInfo($env:NEXUS_SETUP)
if ($info.ProductName -cne 'NEXUS' -or $info.FileDescription -cne 'NEXUS Multi-Agent Operating Workspace' -or $info.ProductVersion -cne $env:TAG.Substring(1)) {throw 'version'}
'OK'
`
const ps = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
const result = execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command', script], {
  windowsHide: true,
  encoding: 'utf8',
  env: {
    ...systemModules(process.env),
    NEXUS_SOURCE: app,
    NEXUS_SETUP: setup,
  },
})
if (result.trim() !== 'OK') throw Error('Signaturprüfung fehlgeschlagen')
