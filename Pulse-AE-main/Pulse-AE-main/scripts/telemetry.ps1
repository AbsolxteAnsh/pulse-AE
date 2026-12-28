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

function Remove-GpuCounters {
    param([object[]] $Counters)

    foreach ($entry in $Counters) {
        if ($null -ne $entry.Counter) {
            $entry.Counter.Dispose()
        }
    }
}

function New-GpuCounters {
    param(
        [string] $CategoryName,
        [string] $CounterName
    )

    $entries = New-Object System.Collections.ArrayList
    $category = [System.Diagnostics.PerformanceCounterCategory]::new($CategoryName)

    foreach ($instanceName in $category.GetInstanceNames()) {
        $counter = $null
        try {
            $counter = [System.Diagnostics.PerformanceCounter]::new(
                $CategoryName,
                $CounterName,
                $instanceName,
                $true
            )
            [void] $counter.NextValue()

            $groupName = $instanceName
            if ($instanceName -match "(?i)_luid_(.+)$") {
                $groupName = $Matches[1]
            }

            [void] $entries.Add([PSCustomObject] @{
                Counter = $counter
                Group = $groupName
            })
        }
        catch {
            if ($null -ne $counter) {
                $counter.Dispose()
            }
        }
    }

    return @($entries)
}

function Get-GpuUsage {
    param([object[]] $Counters)

    $engineTotals = @{}

    foreach ($entry in $Counters) {
        try {
            $value = [Math]::Max(0.0, [double] $entry.Counter.NextValue())
            if ($engineTotals.ContainsKey($entry.Group)) {
                $engineTotals[$entry.Group] += $value
            }
            else {
                $engineTotals[$entry.Group] = $value
            }
        }
        catch {
            # GPU engine instances disappear when their owning process exits.
        }
    }

    $busiestEngine = 0.0
    foreach ($value in $engineTotals.Values) {
        $busiestEngine = [Math]::Max($busiestEngine, [double] $value)
    }

    return [Math]::Max(0.0, [Math]::Min(100.0, $busiestEngine))
}

$englishTable = Get-PerflibTable -Language "009"

try {
    $localTable = Get-PerflibTable -Language "CurrentLanguage"
}
catch {
    $localTable = $englishTable
}

$processorCategoryId = Find-PerflibId -Table $englishTable -Name "Processor Information"
$utilityCounterId = Find-PerflibId -Table $englishTable -Name "% Processor Utility"
$processorCategory = Find-PerflibName -Table $localTable -Id $processorCategoryId
$utilityCounter = Find-PerflibName -Table $localTable -Id $utilityCounterId

$cpuCounter = [System.Diagnostics.PerformanceCounter]::new(
    $processorCategory,
    $utilityCounter,
    "_Total",
    $true
)

$gpuAvailable = $false
$gpuCategory = ""
$gpuCounterName = ""
$gpuCounters = @()

try {
    $gpuCategoryId = Find-PerflibId -Table $englishTable -Name "GPU Engine"
    $gpuCounterId = Find-PerflibId -Table $englishTable -Name "Utilization Percentage"
    $gpuCategory = Find-PerflibName -Table $localTable -Id $gpuCategoryId
    $gpuCounterName = Find-PerflibName -Table $localTable -Id $gpuCounterId
    $gpuCounters = @(New-GpuCounters -CategoryName $gpuCategory -CounterName $gpuCounterName)
    $gpuAvailable = $true
}
catch {
    $gpuAvailable = $false
}

try {
    [void] $cpuCounter.NextValue()
    $sampleNumber = 0

    while ($true) {
        Start-Sleep -Milliseconds 1000

        $cpuUtility = [double] $cpuCounter.NextValue()
        $cpuUtility = [Math]::Max(0.0, [Math]::Min(100.0, $cpuUtility))
        $cpuRounded = [Math]::Round($cpuUtility, 0, [MidpointRounding]::AwayFromZero)

        if ($gpuAvailable) {
            $gpuUsage = Get-GpuUsage -Counters $gpuCounters
            $gpuRounded = [Math]::Round($gpuUsage, 0, [MidpointRounding]::AwayFromZero)
        }
        else {
            $gpuRounded = -1
        }

        $cpuText = $cpuRounded.ToString([Globalization.CultureInfo]::InvariantCulture)
        $gpuText = $gpuRounded.ToString([Globalization.CultureInfo]::InvariantCulture)
        [Console]::WriteLine("$cpuText,$gpuText")
        [Console]::Out.Flush()

        $sampleNumber += 1
        if ($gpuAvailable -and ($sampleNumber % 3 -eq 0)) {
            Remove-GpuCounters -Counters $gpuCounters
            $gpuCounters = @(New-GpuCounters -CategoryName $gpuCategory -CounterName $gpuCounterName)
        }
    }
}
finally {
    Remove-GpuCounters -Counters $gpuCounters
    $cpuCounter.Dispose()
}
