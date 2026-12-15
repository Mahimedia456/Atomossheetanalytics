[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$PatchName = 'ATOMOS_RUSH_FEATURE_FILTERS_V1'
$Files = @(
  'backend\src\services\rmaSheetService.js',
  'backend\src\controllers\ticketController.js',
  'frontend\src\pages\reports\rush-rma\RushRmaFilters.jsx',
  'frontend\src\pages\reports\feature-requests\FeatureRequestsPage.jsx',
  'frontend\src\services\featureRequestsApi.js'
)

function Native-Check([string]$Program, [string[]]$CmdArgs) {
  & $Program @CmdArgs
  if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}
function FileHash([string]$File) {
  return (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant()
}
function Save-Manifest($Manifest, [string]$Path) {
  $Manifest | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $Path -Encoding UTF8
}
$Id = "$(Get-Date -Format 'yyyyMMdd-HHmmss')-$([guid]::NewGuid().ToString('N').Substring(0,8))"
$Backup = Join-Path $Root "ATOMOS-RUSH-FEATURE-BACKUPS\$Id"
$ManifestPath = Join-Path $Backup 'manifest.json'
$Stage = Join-Path ([IO.Path]::GetTempPath()) "atomos-rush-feature-stage-$Id"
$BuildOut = Join-Path ([IO.Path]::GetTempPath()) "atomos-rush-feature-dist-$Id"
$Mutated = $false
$Manifest = $null
Write-Host 'ATOMOS RUSH MONTH + FEATURE PRODUCT FILTERS | SAFE APPLY V1' -ForegroundColor Cyan
try {
  foreach ($Rel in $Files) {
    if (-not (Test-Path -LiteralPath (Join-Path $Root $Rel) -PathType Leaf)) {
      throw "Missing project file: $Rel. Apply the Feature Requests V3 batch first if not installed."
    }
  }
  $Patch = Join-Path $Root 'PATCH-RUSH-FEATURE-FILTERS.cjs'
  if (-not (Test-Path -LiteralPath $Patch -PathType Leaf)) { throw 'PATCH-RUSH-FEATURE-FILTERS.cjs missing from ZIP.' }
  if (-not (Test-Path -LiteralPath (Join-Path $Root 'frontend\node_modules\vite'))) {
    throw 'frontend/node_modules/vite not found. Install existing frontend dependencies first. No source changed.'
  }

  New-Item -ItemType Directory -Path $Backup, $Stage -Force | Out-Null
  $Records = @()
  foreach ($Rel in $Files) {
    $Source = Join-Path $Root $Rel
    $Destination = Join-Path $Backup $Rel
    $Temporary = Join-Path $Stage $Rel
    New-Item -ItemType Directory -Path (Split-Path -Parent $Destination), (Split-Path -Parent $Temporary) -Force | Out-Null
    Copy-Item -LiteralPath $Source -Destination $Destination -Force
    Copy-Item -LiteralPath $Source -Destination $Temporary -Force
    $Records += [ordered]@{ path=$Rel; originalHash=(FileHash $Source); patchedHash=$null; changed=$false }
  }
  $Manifest = [ordered]@{
    patch = $PatchName
    backupName = $Id
    createdAt = (Get-Date).ToString('o')
    status = 'backup_created'
    failure = $null
    files = $Records
  }
  Save-Manifest $Manifest $ManifestPath
  Write-Host "Backup saved: $Backup" -ForegroundColor Green

  Write-Host '[1/3] Preflight source patch against TEMPORARY copies...' -ForegroundColor Cyan
  Push-Location $Stage
  try {
    Native-Check 'node' @($Patch)
    foreach ($Rel in @($Files[0], $Files[1], $Files[4])) {
      Native-Check 'node' @('--check', (Join-Path $Stage $Rel))
    }
  }
  finally { Pop-Location }

  $Changed = 0
  foreach ($Entry in $Manifest.files) {
    $NewHash = FileHash (Join-Path $Stage $Entry.path)
    $Entry.patchedHash = $NewHash
    $Entry.changed = $NewHash -ne $Entry.originalHash
    if ($Entry.changed) { $Changed++ }
  }
  if ($Changed -eq 0) {
    $Manifest.status = 'already_applied'
    Save-Manifest $Manifest $ManifestPath
    Write-Host 'PASS: Already applied. No original source files modified.' -ForegroundColor Green
    return
  }
  foreach ($Entry in $Manifest.files) {
    if ((FileHash (Join-Path $Root $Entry.path)) -ne $Entry.originalHash) {
      throw "Source changed during preflight: $($Entry.path). Refusing to overwrite."
    }
  }

  Write-Host "[2/3] Applying $Changed source updates..." -ForegroundColor Cyan
  $Mutated = $true
  foreach ($Entry in $Manifest.files) {
    if ($Entry.changed) {
      Copy-Item -LiteralPath (Join-Path $Stage $Entry.path) -Destination (Join-Path $Root $Entry.path) -Force
    }
  }
  $Manifest.status = 'verifying'
  Save-Manifest $Manifest $ManifestPath

  Write-Host '[3/3] Node syntax + ISOLATED Vite build (current dist untouched)...' -ForegroundColor Cyan
  foreach ($Rel in @($Files[0], $Files[1], $Files[4])) {
    Native-Check 'node' @('--check', (Join-Path $Root $Rel))
  }
  Push-Location (Join-Path $Root 'frontend')
  try { Native-Check 'npm.cmd' @('run', 'build', '--', '--outDir', $BuildOut, '--emptyOutDir') }
  finally { Pop-Location }

  $Manifest.status = 'success'
  $Manifest.completedAt = (Get-Date).ToString('o')
  Save-Manifest $Manifest $ManifestPath
  Write-Host ''
  Write-Host 'PASS: Rush RMA month dropdown and Feature Requests product filter fixed.' -ForegroundColor Green
  Write-Host "Backup ID: $Id" -ForegroundColor Green
  Write-Host 'frontend/dist was NOT replaced. To deploy, run your normal frontend build + backend deploy.' -ForegroundColor Gray
  Write-Host '.\ROLLBACK-RUSH-FEATURE-FILTERS.ps1 will restore the previous source.' -ForegroundColor Yellow
}
catch {
  $Reason = $_.Exception.Message
  $Errors = @()
  if ($Mutated -and $Manifest) {
    Write-Warning "Apply or build failed: $Reason. Attempting automatic rollback..."
    foreach ($Entry in $Manifest.files) {
      try {
        $Current = Join-Path $Root $Entry.path
        $Original = Join-Path $Backup $Entry.path
        if (Test-Path -LiteralPath $Current) {
          $Now = FileHash $Current
          if ($Now -ne $Entry.patchedHash -and $Now -ne $Entry.originalHash) {
            throw 'Current file was edited after patch; refusing to overwrite concurrent work.'
          }
        }
        Copy-Item -LiteralPath $Original -Destination $Current -Force
        if ((FileHash $Current) -ne $Entry.originalHash) { throw 'SHA256 restore mismatch.' }
      }
      catch { $Errors += "$($Entry.path) : $($_.Exception.Message)" }
    }
  }
  if ($Manifest) {
    $Manifest.status = if ($Errors.Count) { 'rollback_incomplete' } elseif ($Mutated) { 'automatically_rolled_back' } else { 'preflight_failed_no_source_changes' }
    $Manifest.failure = $Reason
    Save-Manifest $Manifest $ManifestPath
  }
  if ($Errors.Count) { throw "Automatic rollback requires review: $($Errors -join '; '). Backup $Backup. Original error $Reason" }
  throw "Patch failed; original source preserved/restored. $Reason"
}
finally {
  if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $BuildOut) { Remove-Item -LiteralPath $BuildOut -Recurse -Force -ErrorAction SilentlyContinue }
}
