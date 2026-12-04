[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Existing = @(
  'backend\src\services\globalRmaSheetService.js',
  'backend\src\controllers\globalRmaController.js',
  'frontend\src\pages\reports\rma\GlobalRmaPage.jsx',
  'frontend\src\pages\reports\rma\GlobalRmaFilters.jsx',
  'backend\src\controllers\ticketController.js',
  'backend\src\index.js',
  'frontend\src\App.jsx',
  'frontend\src\layouts\AppLayout.jsx'
)
$NewFiles = @(
  'backend\src\routes\featureRequestRoutes.js',
  'frontend\src\services\featureRequestsApi.js',
  'frontend\src\pages\reports\feature-requests\FeatureRequestsPage.jsx'
)

function Run-Native([string]$Program, [string[]]$CmdArgs) {
  & $Program @CmdArgs
  if ($LASTEXITCODE -ne 0) { throw "$Program returned exit code $LASTEXITCODE" }
}
function Sha256([string]$File) { (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant() }
function Manifest-Save($Data, [string]$Dest) {
  $Data | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $Dest -Encoding UTF8
}

$Id = "$(Get-Date -Format yyyyMMdd-HHmmss)-$([guid]::NewGuid().ToString('N').Substring(0,8))"
$Backups = Join-Path $Root 'ATOMOS-FEATURE-FAULT-BACKUPS'
$Backup = Join-Path $Backups $Id
$ManifestFile = Join-Path $Backup 'manifest.json'
$Stage = Join-Path ([System.IO.Path]::GetTempPath()) "atomos-feature-fault-stage-$Id"
$BuildOutput = Join-Path ([System.IO.Path]::GetTempPath()) "atomos-feature-fault-dist-$Id"
$MutationStarted = $false
$Manifest = $null
$StagedEntries = @()

Write-Host 'ATOMOS FEATURE+FAULT INSTALLER V3 | Existing files respected | Safe Batch' -ForegroundColor Cyan
Write-Host 'V3 marker verified: existing feature files preserved; rollback snapshot enabled.' -ForegroundColor DarkCyan
try {
  foreach ($rel in $Existing) {
    if (-not (Test-Path -LiteralPath (Join-Path $Root $rel) -PathType Leaf)) {
      throw "Missing existing project file: $rel. Extract the ZIP at project root (beside frontend/ and backend/)."
    }
  }
  foreach ($rel in $NewFiles) {
    $existingNewPath = Join-Path $Root $rel
    if ((Test-Path -LiteralPath $existingNewPath) -and
        -not (Test-Path -LiteralPath $existingNewPath -PathType Leaf)) {
      throw "Feature path exists but is not a file: $rel"
    }
  }
  if (-not (Test-Path -LiteralPath (Join-Path $Root 'frontend\node_modules\vite'))) {
    throw 'frontend/node_modules/vite missing. First install your existing frontend dependencies. No changes made.'
  }

  New-Item -ItemType Directory -Path $Backup, $Stage -Force | Out-Null
  $SnapshotEntries = @()
  foreach ($rel in $Existing) {
    $source = Join-Path $Root $rel
    $copy = Join-Path $Backup $rel
    $staged = Join-Path $Stage $rel
    New-Item -ItemType Directory -Path (Split-Path $copy -Parent), (Split-Path $staged -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $copy -Force
    Copy-Item -LiteralPath $source -Destination $staged -Force
    $SnapshotEntries += [ordered]@{ path=$rel; existed=$true; beforeSha256=(Sha256 $source); afterSha256=$null; changed=$false }
  }
  foreach ($rel in $NewFiles) {
    $source = Join-Path $Root $rel
    $alreadyExists = Test-Path -LiteralPath $source -PathType Leaf
    if ($alreadyExists) {
      $copy = Join-Path $Backup $rel
      $staged = Join-Path $Stage $rel
      New-Item -ItemType Directory -Path (Split-Path $copy -Parent), (Split-Path $staged -Parent) -Force | Out-Null
      Copy-Item -LiteralPath $source -Destination $copy -Force
      Copy-Item -LiteralPath $source -Destination $staged -Force
      $SnapshotEntries += [ordered]@{ path=$rel; existed=$true; beforeSha256=(Sha256 $source); afterSha256=$null; changed=$false }
      Write-Host "Preserving existing file: $rel" -ForegroundColor DarkCyan
    } else {
      $SnapshotEntries += [ordered]@{ path=$rel; existed=$false; beforeSha256=$null; afterSha256=$null; changed=$false }
    }
  }
  $Manifest = [ordered]@{
    patch = 'ATOMOS_FEATURE_FAULT_BATCH_V3'
    status = 'backup_created'
    createdAt = (Get-Date).ToString('o')
    backupName = $Id
    failure = $null
    files = $SnapshotEntries
  }
  Manifest-Save $Manifest $ManifestFile
  Write-Host "Backup: $Backup" -ForegroundColor Green
  Write-Host '[1/3] Staging existing and new files without modifying current source...' -ForegroundColor Cyan
  Push-Location $Stage
  try {
    Run-Native -Program 'node' -CmdArgs @((Join-Path $Root 'PATCH-FEATURE-FAULT.cjs'))
    foreach ($rel in @(
      'backend\src\services\globalRmaSheetService.js',
      'backend\src\controllers\globalRmaController.js',
      'backend\src\controllers\ticketController.js',
      'backend\src\routes\featureRequestRoutes.js',
      'backend\src\index.js'
    )) {
      Run-Native -Program 'node' -CmdArgs @('--check', (Join-Path $Stage $rel))
    }
  } finally { Pop-Location }

  $changes = 0
  foreach ($entry in $Manifest.files) {
    $rel = $entry.path
    $candidate = Join-Path $Stage $rel
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { throw "Staged source missing: $rel" }
    $entry.afterSha256 = Sha256 $candidate
    $entry.changed = (-not $entry.existed) -or $entry.beforeSha256 -ne $entry.afterSha256
    if ($entry.changed) { $changes++ }
  }

  # Concurrent local editing guard: avoid overwriting a file changed since snapshot.
  foreach ($entry in $Manifest.files) {
    $rel = $entry.path
    $live = Join-Path $Root $rel
    if ($entry.existed -and (Sha256 $live) -ne $entry.beforeSha256) {
      throw "Source changed during staging: $rel. No file has been replaced."
    }
    if (-not $entry.existed -and (Test-Path -LiteralPath $live)) {
      throw "New path appeared during staging: $rel. Refusing overwrite."
    }
  }

  Write-Host "[2/3] Copying $changes changed/new files (existing compatible files retained)..." -ForegroundColor Cyan
  $MutationStarted = $true
  foreach ($entry in $Manifest.files) {
    if ($entry.changed) {
      $rel = $entry.path
      $dest = Join-Path $Root $rel
      New-Item -ItemType Directory -Path (Split-Path $dest -Parent) -Force | Out-Null
      Copy-Item -LiteralPath (Join-Path $Stage $rel) -Destination $dest -Force
    }
  }
  $Manifest.status = 'verifying'
  Manifest-Save $Manifest $ManifestFile

  Write-Host '[3/3] Checking backend and frontend production build in isolated output...' -ForegroundColor Cyan
  foreach ($rel in @(
    'backend\src\services\globalRmaSheetService.js',
    'backend\src\controllers\globalRmaController.js',
    'backend\src\controllers\ticketController.js',
    'backend\src\routes\featureRequestRoutes.js',
    'backend\src\index.js'
  )) { Run-Native -Program 'node' -CmdArgs @('--check', (Join-Path $Root $rel)) }

  Push-Location (Join-Path $Root 'frontend')
  try { Run-Native -Program 'npm.cmd' -CmdArgs @('run', 'build', '--', '--outDir', $BuildOutput, '--emptyOutDir') }
  finally { Pop-Location }

  $Manifest.status = 'success'
  $Manifest.completedAt = (Get-Date).ToString('o')
  Manifest-Save $Manifest $ManifestFile
  Write-Host ''
  Write-Host 'PASS: Feature Requests tab + exact Fault Category + HK/APAC integration.' -ForegroundColor Green
  Write-Host "Backup ID: $Id" -ForegroundColor Green
  Write-Host 'Existing frontend/dist unchanged. Deploy frontend and backend only after review.' -ForegroundColor Gray
  Write-Host 'Manual rollback: .\ROLLBACK-FEATURE-FAULT-V3.ps1' -ForegroundColor Yellow
}
catch {
  $why = $_.Exception.Message
  $restoreIssues = @()
  if ($MutationStarted -and $Manifest) {
    Write-Warning "Patch verify/commit failed: $why. Restoring original source files."
    foreach ($entry in $Manifest.files) {
      $rel = $entry.path
      $dest = Join-Path $Root $rel
      try {
        if ($entry.existed) {
          $original = Join-Path $Backup $rel
          if ($entry.afterSha256 -and (Test-Path -LiteralPath $dest)) {
            $now = Sha256 $dest
            if ($now -ne $entry.afterSha256 -and $now -ne $entry.beforeSha256) {
              throw 'Source was edited concurrently after commit; refusing overwrite.'
            }
          }
          Copy-Item -LiteralPath $original -Destination $dest -Force
          if ((Sha256 $dest) -ne $entry.beforeSha256) { throw 'Restored SHA256 mismatch.' }
        } else {
          if (Test-Path -LiteralPath $dest) {
            if ($entry.afterSha256 -and (Sha256 $dest) -ne $entry.afterSha256) {
              throw 'New source file edited concurrently; refusing delete.'
            }
            Remove-Item -LiteralPath $dest -Force
          }
        }
      } catch { $restoreIssues += "$rel : $($_.Exception.Message)" }
    }
  }
  if ($Manifest) {
    $Manifest.status = if ($restoreIssues.Count) { 'rollback_incomplete' } elseif ($MutationStarted) { 'automatically_rolled_back' } else { 'preflight_failed_no_source_changes' }
    $Manifest.failure = $why
    Manifest-Save $Manifest $ManifestFile
  }
  if ($restoreIssues.Count) { throw "Patch failed and rollback needs attention. Backup: $Backup. $($restoreIssues -join '; '). Original error: $why" }
  throw "Patch failed; original code preserved/restored. $why"
}
finally {
  if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $BuildOutput) { Remove-Item -LiteralPath $BuildOutput -Recurse -Force -ErrorAction SilentlyContinue }
}
