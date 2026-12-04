[CmdletBinding()]
param(
    [string]$BackupName = '',
    [switch]$Force
)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Base = Join-Path $Root 'HK-APAC-ROLLBACK'

if (-not (Test-Path -LiteralPath $Base)) {
    throw "No rollback snapshots found: $Base"
}

if ($BackupName) {
    if ($BackupName -notmatch '^[0-9]{8}-[0-9]{6}-[a-fA-F0-9]{8}$') {
        throw 'Invalid BackupName.'
    }
    $Backup = Join-Path $Base $BackupName
} else {
    $Candidates = @(Get-ChildItem -LiteralPath $Base -Directory | Sort-Object Name -Descending)
    $Backup = $null
    foreach ($Candidate in $Candidates) {
        $Json = Join-Path $Candidate.FullName 'manifest.json'
        if (Test-Path -LiteralPath $Json) {
            $Data = Get-Content -LiteralPath $Json -Raw | ConvertFrom-Json
            if ($Data.status -eq 'success') { $Backup = $Candidate.FullName; break }
        }
    }
}

if (-not $Backup -or -not (Test-Path -LiteralPath (Join-Path $Backup 'manifest.json'))) {
    throw "Successful HK/APAC snapshot not found. Use -BackupName to select a specific backup."
}

$ManifestFile = Join-Path $Backup 'manifest.json'
$Manifest = Get-Content -LiteralPath $ManifestFile -Raw | ConvertFrom-Json
if ($Manifest.patch -ne 'HK_APAC_NO_REGION_WITH_ROLLBACK_V1') {
    throw 'Manifest version mismatch. Refusing to overwrite files.'
}

function Sha256([string]$File) {
    return (Get-FileHash -Path $File -Algorithm SHA256).Hash.ToUpperInvariant()
}

# Verify every file before restoring ANY, so later source edits are not overwritten by accident.
foreach ($Entry in $Manifest.files) {
    $Rel = $Entry.path -replace '/', '\'
    $Original = Join-Path $Backup $Rel
    $Current = Join-Path $Root $Rel
    if (-not (Test-Path -LiteralPath $Original)) {
        throw "Backup source missing: $Original"
    }
    if ((Sha256 $Original) -ne $Entry.beforeSha256) {
        throw "Backup SHA256 mismatch: $Rel"
    }
    if (-not (Test-Path -LiteralPath $Current)) {
        if (-not $Force) { throw "Current source missing ($Rel). Use -Force only after reviewing this path." }
        continue
    }

    if (-not $Force) {
        $Hash = Sha256 $Current
        if ($Hash -ne $Entry.afterSha256 -and $Hash -ne $Entry.beforeSha256) {
            throw "Refusing to overwrite newer edits in $Rel. Make a manual copy, then use -Force if intentional."
        }
    }
}

Write-Host "Rolling back from: $Backup" -ForegroundColor Yellow
foreach ($Entry in $Manifest.files) {
    $Rel = $Entry.path -replace '/', '\'
    $Dest = Join-Path $Root $Rel
    New-Item -ItemType Directory -Path (Split-Path -Parent $Dest) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $Backup $Rel) -Destination $Dest -Force
    if ((Sha256 $Dest) -ne $Entry.beforeSha256) {
        throw "Rollback verification failed: $Rel. Check backup."
    }
}
$Manifest.status = 'manually_rolled_back'
$Manifest.rolledBackAt = (Get-Date).ToString('o')
$Manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $ManifestFile -Encoding UTF8
Write-Host 'ROLLBACK PASS: all original HK/APAC-affected source files restored byte-for-byte.' -ForegroundColor Green
Write-Host 'Frontend/dist was never altered by this patch verification.' -ForegroundColor Gray
