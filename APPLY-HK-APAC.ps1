[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Files = @(
    'backend\src\services\globalRmaSheetService.js',
    'backend\src\controllers\globalRmaController.js',
    'frontend\src\pages\reports\rma\GlobalRmaPage.jsx',
    'frontend\src\pages\reports\rma\GlobalRmaFilters.jsx'
)

function Assert-Native {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program failed with exit code $LASTEXITCODE"
    }
}

function Sha256([string]$File) {
    return (Get-FileHash -Path $File -Algorithm SHA256).Hash.ToUpperInvariant()
}

function Write-Manifest([object]$Data, [string]$File) {
    $Data | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $File -Encoding UTF8
}

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupName = "$Stamp-$([guid]::NewGuid().ToString('N').Substring(0,8))"
$BackupBase = Join-Path $Root 'HK-APAC-ROLLBACK'
$Backup = Join-Path $BackupBase $BackupName
$ManifestPath = Join-Path $Backup 'manifest.json'
$Stage = Join-Path ([IO.Path]::GetTempPath()) "atomos-hk-apac-stage-$BackupName"
$BuildOut = Join-Path ([IO.Path]::GetTempPath()) "atomos-hk-apac-build-$BackupName"
$MutationStarted = $false
$Manifest = $null

Write-Host "Atomos Global RMA HK + APAC | Safe Apply + Rollback" -ForegroundColor Cyan
Write-Host "Current source stays untouched until preflight succeeds." -ForegroundColor Gray

try {
    foreach ($Rel in $Files) {
        if (-not (Test-Path -LiteralPath (Join-Path $Root $Rel) -PathType Leaf)) {
            throw "Missing required source: $Rel. Extract ZIP into E:\atomos-zendesk-analytics"
        }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $Root 'frontend\node_modules\vite'))) {
        throw 'Frontend node_modules/vite missing. Install existing frontend dependencies first; no source changes made.'
    }

    # Preserve exactly the 4 source files this patch is allowed to change.
    New-Item -ItemType Directory -Path $Backup -Force | Out-Null
    New-Item -ItemType Directory -Path $Stage -Force | Out-Null

    $Snapshots = @()
    foreach ($Rel in $Files) {
        $Source = Join-Path $Root $Rel
        $OriginalCopy = Join-Path $Backup $Rel
        $StagedCopy = Join-Path $Stage $Rel
        New-Item -ItemType Directory -Path (Split-Path -Parent $OriginalCopy) -Force | Out-Null
        New-Item -ItemType Directory -Path (Split-Path -Parent $StagedCopy) -Force | Out-Null
        Copy-Item -LiteralPath $Source -Destination $OriginalCopy -Force
        Copy-Item -LiteralPath $Source -Destination $StagedCopy -Force
        $Snapshots += [ordered]@{
            path = ($Rel -replace '\\','/')
            beforeSha256 = Sha256 $Source
            afterSha256 = $null
            modified = $false
        }
    }

    $Manifest = [ordered]@{
        patch = 'HK_APAC_NO_REGION_WITH_ROLLBACK_V1'
        createdAt = (Get-Date).ToString('o')
        status = 'backup_created'
        backupName = $BackupName
        completedAt = $null
        rolledBackAt = $null
        failure = $null
        files = $Snapshots
    }
    Write-Manifest $Manifest $ManifestPath
    Write-Host "Backup created: $Backup" -ForegroundColor Green

    # Stage the entire source patch in a temporary directory first.
    # No real dashboard file is edited by this stage.
    Write-Host "[1/3] Dry-run patch on source copies..." -ForegroundColor Cyan
    Push-Location $Stage
    try {
        Assert-Native -Program 'node' -Arguments @((Join-Path $Root 'PATCH-HK-APAC.cjs'))
        Assert-Native -Program 'node' -Arguments @('--check', (Join-Path $Stage $Files[0]))
        Assert-Native -Program 'node' -Arguments @('--check', (Join-Path $Stage $Files[1]))
    }
    finally {
        Pop-Location
    }

    $Changes = 0
    foreach ($Entry in $Manifest.files) {
        $Target = Join-Path $Stage ($Entry.path -replace '/', '\')
        $NewHash = Sha256 $Target
        $Entry.afterSha256 = $NewHash
        $Entry.modified = ($Entry.beforeSha256 -ne $NewHash)
        if ($Entry.modified) { $Changes++ }
    }

    if ($Changes -eq 0) {
        $Manifest.status = 'already_applied_no_changes'
        Write-Manifest $Manifest $ManifestPath
        Write-Host 'Already integrated. No source files changed.' -ForegroundColor Green
        return
    }

    # Stop if any source changed between backup and commit (another process/user edit).
    foreach ($Entry in $Manifest.files) {
        $Source = Join-Path $Root ($Entry.path -replace '/', '\')
        if ((Sha256 $Source) -ne $Entry.beforeSha256) {
            throw "Source changed during staging: $($Entry.path). No patch applied."
        }
    }

    Write-Host "[2/3] Commit $Changes validated source file(s)..." -ForegroundColor Cyan
    $MutationStarted = $true
    foreach ($Entry in $Manifest.files) {
        if ($Entry.modified) {
            $Rel = $Entry.path -replace '/', '\'
            Copy-Item -LiteralPath (Join-Path $Stage $Rel) -Destination (Join-Path $Root $Rel) -Force
        }
    }
    $Manifest.status = 'applied_verifying'
    Write-Manifest $Manifest $ManifestPath

    Write-Host "[3/3] Backend syntax and isolated frontend production build..." -ForegroundColor Cyan
    Assert-Native -Program 'node' -Arguments @('--check', (Join-Path $Root $Files[0]))
    Assert-Native -Program 'node' -Arguments @('--check', (Join-Path $Root $Files[1]))

    # Build to TEMP to avoid overwriting the existing frontend/dist.
    Push-Location (Join-Path $Root 'frontend')
    try {
        Assert-Native -Program 'npm' -Arguments @('run', 'build', '--', '--outDir', $BuildOut, '--emptyOutDir')
    }
    finally {
        Pop-Location
    }

    $Manifest.status = 'success'
    $Manifest.completedAt = (Get-Date).ToString('o')
    Write-Manifest $Manifest $ManifestPath
    Write-Host ''
    Write-Host 'PASS: HK + APAC source integrated and checked.' -ForegroundColor Green
    Write-Host "Safe rollback snapshot: $BackupName" -ForegroundColor Green
    Write-Host 'Current frontend/dist was not overwritten by this verification.' -ForegroundColor Gray
    Write-Host "Manual rollback: .\ROLLBACK-HK-APAC.ps1 -BackupName '$BackupName'" -ForegroundColor Yellow
}
catch {
    $Failure = $_.Exception.Message
    $RestoreFailed = $false
    if ($MutationStarted -and $Manifest) {
        Write-Warning "Validation failed: $Failure"
        Write-Host 'Automatic rollback restoring all original source files...' -ForegroundColor Yellow
        foreach ($Entry in $Manifest.files) {
            $Rel = $Entry.path -replace '/', '\'
            try {
                Copy-Item -LiteralPath (Join-Path $Backup $Rel) -Destination (Join-Path $Root $Rel) -Force
                if ((Sha256 (Join-Path $Root $Rel)) -ne $Entry.beforeSha256) {
                    throw 'SHA256 verification failed'
                }
            }
            catch {
                $RestoreFailed = $true
                Write-Error "Restore problem for $Rel : $($_.Exception.Message)" -ErrorAction Continue
            }
        }
    }

    if ($Manifest) {
        if ($MutationStarted) {
            $Manifest.status = if ($RestoreFailed) { 'automatic_rollback_incomplete' } else { 'automatically_rolled_back' }
        }
        else {
            $Manifest.status = 'preflight_failed_no_source_changed'
        }
        $Manifest.failure = $Failure
        Write-Manifest $Manifest $ManifestPath
    }

    if ($RestoreFailed) {
        throw "Build failed and automatic rollback was incomplete. Review backup: $Backup. Original error: $Failure"
    }
    throw "HK/APAC apply failed; original source preserved/restored. $Failure"
}
finally {
    if (Test-Path -LiteralPath $Stage) {
        Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue
    }
    if (Test-Path -LiteralPath $BuildOut) {
        Remove-Item -LiteralPath $BuildOut -Recurse -Force -ErrorAction SilentlyContinue
    }
}
