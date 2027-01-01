import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { signerPolicy } from '../core/signer'
test.runIf(process.platform === 'win32')(
  'Signaturwechsel nur für dasselbe öffentliche Microsoft-Profil',
  () => {
    const script =
      signerPolicy +
      `
$ErrorActionPreference='Stop'
function Fixture($thumb,$id='1.3.6.1.4.1.311.97.12.34.56.78'){
 $oids=@('1.3.6.1.5.5.7.3.3','1.3.6.1.4.1.311.97.1.0',$id) | ForEach-Object { @{Value=$_} }
 return @{Status='Valid';TimeStamperCertificate=1;SignerCertificate=@{Thumbprint=$thumb;SubjectName=@{RawData=[byte[]](3,5)};IssuerName=@{RawData=[byte[]](4,7)};Extensions=@(@{Oid=@{Value='2.5.29.37'};EnhancedKeyUsages=$oids},@{Oid=@{Value='2.5.29.35'};RawData=[byte[]](1,2)})}}
}
$a=Fixture A
Test-NexusSigner $a (Fixture A)
Test-NexusSigner $a (Fixture B)
Test-NexusSigner $a (Fixture B '1.3.6.1.4.1.311.97.13.34.56.78')
Test-NexusSigner $a (Fixture B '')
$b=Fixture B
$b.Status='UnknownError'
Test-NexusSigner $a $b
$b=Fixture B
$b.TimeStamperCertificate=$null
Test-NexusSigner $a $b
$b=Fixture B
$b.SignerCertificate.SubjectName.RawData=[byte[]](2,3)
Test-NexusSigner $a $b
$b=Fixture B
$b.SignerCertificate.Extensions[1].RawData=[byte[]](7,7)
Test-NexusSigner $a $b
`
    const output = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, encoding: 'utf8' },
    )
    expect(output.trim().split(/\s+/)).toEqual(['True', 'True', ...Array(6).fill('False')])
  },
  15000,
)
