$ErrorActionPreference = "Stop"
Set-StrictMode -Version 2.0

$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$extensionId = "com.pulse.monitor"
$extensionsRoot = Join-Path $env:APPDATA "Adobe\CEP\extensions"
$backupRoot = Join-Path $env:APPDATA "Adobe\CEP\backups"
$destination = Join-Path $extensionsRoot $extensionId
$items = @(
    "CSXS",
    "css",
    "js",
    "scripts",
    ".debug",
    "index.html"
)

[void] (New-Item -ItemType Directory -Path $extensionsRoot -Force)

if (Test-Path -LiteralPath $destination) {
    $existing = Get-Item -Force -LiteralPath $destination

    if (($existing.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw "A development link is already installed at '$destination'. Use install-dev.ps1 to manage it."
    }

    [void] (New-Item -ItemType Directory -Path $backupRoot -Force)
    $backup = Join-Path $backupRoot "$extensionId-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Move-Item -LiteralPath $destination -Destination $backup
    Write-Host "Previous installation moved to: $backup"
}

[void] (New-Item -ItemType Directory -Path $destination -Force)

foreach ($item in $items) {
    Copy-Item -LiteralPath (Join-Path $source $item) -Destination $destination -Recurse -Force
}

foreach ($cepVersion in @("9", "10", "11")) {
    $cepKey = "HKCU:\Software\Adobe\CSXS.$cepVersion"
    [void] (New-Item -Path $cepKey -Force)
    [void] (New-ItemProperty -Path $cepKey -Name "PlayerDebugMode" -PropertyType String -Value "1" -Force)
}

Write-Host "Pulse installed to: $destination"
Write-Host "Unsigned extension mode enabled for CEP 9, 10, and 11."
Write-Host "Restart After Effects, then open Window > Extensions > Pulse."
