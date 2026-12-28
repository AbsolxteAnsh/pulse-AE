$ErrorActionPreference = "Stop"
Set-StrictMode -Version 2.0

$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$extensionId = "com.pulse.monitor"
$extensionsRoot = Join-Path $env:APPDATA "Adobe\CEP\extensions"
$backupRoot = Join-Path $env:APPDATA "Adobe\CEP\backups"
$destination = Join-Path $extensionsRoot $extensionId
$source = [System.IO.Path]::GetFullPath($source).TrimEnd("\")
$alreadyLinked = $false

[void] (New-Item -ItemType Directory -Path $extensionsRoot -Force)

if (Test-Path -LiteralPath $destination) {
    $existing = Get-Item -Force -LiteralPath $destination

    if (($existing.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        $target = [System.IO.Path]::GetFullPath([string] $existing.Target).TrimEnd("\")
        if ($target -ieq $source) {
            $alreadyLinked = $true
        }
        else {
            Remove-Item -LiteralPath $destination -Force
        }
    }
    else {
        [void] (New-Item -ItemType Directory -Path $backupRoot -Force)
        $backup = Join-Path $backupRoot "$extensionId-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
        Move-Item -LiteralPath $destination -Destination $backup
        Write-Host "Previous copied installation moved to: $backup"
    }
}

if (-not $alreadyLinked) {
    [void] (New-Item -ItemType Junction -Path $destination -Target $source)
}

foreach ($cepVersion in @("9", "10", "11")) {
    $cepKey = "HKCU:\Software\Adobe\CSXS.$cepVersion"
    [void] (New-Item -Path $cepKey -Force)
    [void] (New-ItemProperty -Path $cepKey -Name "PlayerDebugMode" -PropertyType String -Value "1" -Force)
}

Write-Host "Pulse development link: $destination -> $source"
Write-Host "Source changes now appear after closing and reopening the Pulse panel."
Write-Host "Only manifest changes require restarting After Effects."
Write-Host "Unsigned extension mode enabled for CEP 9, 10, and 11."
