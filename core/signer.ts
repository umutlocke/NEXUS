// Shared by download verification and the locked handoff to NSIS.
export const signerPolicy = String.raw`
function Get-ProfileId($certificate) {
  $ids = @($certificate.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.37' } | ForEach-Object { $_.EnhancedKeyUsages } | ForEach-Object { $_.Value })
  if ($ids -notcontains '1.3.6.1.5.5.7.3.3' -or $ids -notcontains '1.3.6.1.4.1.311.97.1.0') { return }
  $profiles = @($ids | Where-Object { $_ -match '^1[.]3[.]6[.]1[.]4[.]1[.]311[.]97(?:[.][0-9]+){4}$' })
  if ($profiles.Count -eq 1) { return $profiles[0] }
}
function Test-NexusSigner($source,$target) {
  foreach ($entry in @($source,$target)) {
    if ($entry.Status -ne 'Valid' -or !$entry.SignerCertificate) { return $false }
  }
  $a=$source.SignerCertificate
  $b=$target.SignerCertificate
  if ($a.Thumbprint -and $a.Thumbprint -eq $b.Thumbprint) { return $true }
  if (!$source.TimeStamperCertificate -or !$target.TimeStamperCertificate) { return $false }
  $profile=Get-ProfileId $a
  if (!$profile -or $profile -cne (Get-ProfileId $b)) { return $false }
  foreach ($key in @('SubjectName','IssuerName')) {
    if (!$a.$key.RawData -or [Convert]::ToBase64String($a.$key.RawData) -cne [Convert]::ToBase64String($b.$key.RawData)) { return $false }
  }
  $left=$a.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.35' }
  $right=$b.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.35' }
  return ($left.RawData -and $right.RawData -and [Convert]::ToBase64String($left.RawData) -ceq [Convert]::ToBase64String($right.RawData))
}
`
