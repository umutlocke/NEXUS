$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'NEXUS-VaultSync'
$root=Join-Path $HOME 'Documents/NEXUS Vault'
$git=(Get-Command git.exe).Source
$node=(Get-Command node.exe).Source
$name='NEXUS-Obsidian-GitHub'
$user=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){throw 'Aufgabe bereits vorhanden'}
if(!(Test-Path -LiteralPath $root -PathType Container)){throw 'Bitte zuerst NEXUS Vault erstellen.'}
if(Test-Path -LiteralPath $dir){throw 'Installationsordner existiert bereits. Skripte manuell prüfen.'}
New-Item -ItemType Directory -Path $dir | Out-Null
foreach($file in 'scripts-vault.mjs','vault-sync.mjs','project-memory.mjs','project-memory-data.mjs'){Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $dir}
if(($node+$dir+$root+$git).Contains("'")){throw 'Pfad mit Apostroph nicht unterstützt.'}
$command="& '$node' '$dir\vault-sync.mjs' '$root' '$dir\cache.git' '$git'; exit "+'$LASTEXITCODE'
$action=New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument ('-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -Command "'+$command+'"') -WorkingDirectory $dir
$trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15)
$login=New-ScheduledTaskTrigger -AtLogOn -User $user
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 12)
$principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger @($trigger,$login) -Settings $settings -Principal $principal -Description 'GitHub umutlocke/NEXUS nach Obsidian, nur lokal, alle 15 Minuten' | Select-Object TaskName,State
Start-ScheduledTask -TaskName $name
