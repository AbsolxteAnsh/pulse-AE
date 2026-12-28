$ErrorActionPreference = "Stop"
Set-StrictMode -Version 2.0

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Get-PerflibTable {
    param([string] $Language)

    $keyPath = "SOFTWARE\Microsoft\Windows NT\CurrentVersion\Perflib\$Language"
    $key = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($keyPath)

    if ($null -eq $key) {
        throw "Windows performance counter language table '$Language' is unavailable."
    }

    try {
        return [string[]] $key.GetValue("Counter")
    }
    finally {
        $key.Dispose()
    }
}

function Find-PerflibId {
    param(
        [string[]] $Table,
        [string] $Name
    )

    for ($index = 0; $index -lt ($Table.Length - 1); $index += 2) {
        if ($Table[$index + 1] -eq $Name) {
            return $Table[$index]
        }
    }

    throw "Windows performance counter '$Name' is unavailable."
}

function Find-PerflibName {
    param(
        [string[]] $Table,
        [string] $Id
    )

    for ($index = 0; $index -lt ($Table.Length - 1); $index += 2) {
        if ($Table[$index] -eq $Id) {
            return $Table[$index + 1]
        }
    }

    throw "Windows performance counter id '$Id' is unavailable."
}

$englishTable = Get-PerflibTable -Language "009"

try {
    $localTable = Get-PerflibTable -Language "CurrentLanguage"
}
catch {
    $localTable = $englishTable
}

$diskCategoryId = Find-PerflibId -Table $englishTable -Name "PhysicalDisk"
$idleCounterId = Find-PerflibId -Table $englishTable -Name "% Idle Time"
$diskCategory = Find-PerflibName -Table $localTable -Id $diskCategoryId
$idleCounter = Find-PerflibName -Table $localTable -Id $idleCounterId

$counter = [System.Diagnostics.PerformanceCounter]::new(
    $diskCategory,
    $idleCounter,
    "_Total",
    $true
)

try {
    [void] $counter.NextValue()

    while ($true) {
        Start-Sleep -Milliseconds 1000

        $activity = 100.0 - [double] $counter.NextValue()
        $activity = [Math]::Max(0.0, [Math]::Min(100.0, $activity))
        $rounded = [Math]::Round($activity, 0, [MidpointRounding]::AwayFromZero)

        [Console]::WriteLine($rounded.ToString([Globalization.CultureInfo]::InvariantCulture))
        [Console]::Out.Flush()
    }
}
finally {
    $counter.Dispose()
}
