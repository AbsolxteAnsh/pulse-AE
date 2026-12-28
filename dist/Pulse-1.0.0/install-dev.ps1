$ErrorActionPreference = "Stop"
Set-StrictMode -Version 2.0

$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$extensionId = "com.pulse.monitor"
$destination = Join-Path $env:APPDATA "Adobe\CEP\extensions\$extensionId"
$items = @(
    "CSXS",
    "css",
    "js",
    "scripts",
    ".debug",
    "index.html"
)

[void] (New-Item -ItemType Directory -Path $destination -Force)

foreach ($item in $items) {
    Copy-Item -LiteralPath (Join-Path $source $item) -Destination $destination -Recurse -Force
}

$cepKey = "HKCU:\Software\Adobe\CSXS.11"
[void] (New-Item -Path $cepKey -Force)
[void] (New-ItemProperty -Path $cepKey -Name "PlayerDebugMode" -PropertyType String -Value "1" -Force)

Write-Host "Pulse installed to: $destination"
Write-Host "Restart After Effects 2024, then open Window > Extensions > Pulse."
