$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'NEXUS-VaultSync'
$root=Join-Path $HOME 'Documents/NEXUS Vault'
$node=(Get-Command node.exe).Source
$name='NEXUS-Obsidian-Chats'
$user=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){throw 'Aufgabe bereits vorhanden'}
if(!(Test-Path -LiteralPath "$root\Git-Verlauf") -or !(Test-Path -LiteralPath $dir)){throw 'Bitte zuerst den Vault einrichten.'}
if(($node+$dir).Contains("'")){throw 'Pfad mit Apostroph prüfen.'}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'chat-archive.mjs') -Destination $dir
$command="& '$node' '$dir\chat-archive.mjs' '$dir'; exit "+'$LASTEXITCODE'
$action=New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument ('-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -Command "'+$command+'"') -WorkingDirectory $dir
$trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 15)
$login=New-ScheduledTaskTrigger -AtLogOn -User $user
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 12)
$principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger @($trigger,$login) -Settings $settings -Principal $principal -Description 'NEXUS Chatarchiv nach Obsidian, nur lokal, alle 15 Minuten' | Select-Object TaskName,State
Start-ScheduledTask -TaskName $name
