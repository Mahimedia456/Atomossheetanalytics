[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$OriginalFiles = @(
 'backend\src\services\authService.js',
 'backend\src\index.js',
 'frontend\src\main.jsx',
 'frontend\src\App.jsx',
 'frontend\src\components\ProtectedRoute.jsx',
 'frontend\src\layouts\AppLayout.jsx',
 'frontend\src\components\Sidebar.jsx',
 'frontend\src\pages\auth\LoginPage.jsx',
 'frontend\src\pages\dashboard\HomePage.jsx',
 'frontend\src\services\autoSyncApi.js'
)
$NewFiles = @(
 'backend\src\services\moduleControlsService.js',
 'backend\src\middleware\moduleAccessMiddleware.js',
 'backend\src\routes\moduleControlsRoutes.js',
 'backend\src\scripts\HASH-OWNER-PASSWORD.cjs',
 'frontend\src\services\moduleControlsApi.js',
 'frontend\src\context\ModuleControlsContext.jsx',
 'frontend\src\pages\private\ModuleControlsPage.jsx'
)
$AllFiles = @($OriginalFiles) + @($NewFiles)
function Get-Hash([string]$File) { return (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant() }
function Native([string]$Exe, [string[]]$Params) {
  & $Exe @Params
  if ($LASTEXITCODE -ne 0) { throw "$Exe exited $LASTEXITCODE" }
}
function Save-Manifest($Object, [string]$Location) {
  $Object | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $Location -Encoding UTF8
}
$Stamp = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + ([guid]::NewGuid().ToString('N').Substring(0,8))
$Backup = Join-Path $Root "MODULE-CONTROLS-BACKUPS\$Stamp"
$ManifestFile = Join-Path $Backup 'manifest.json'
$Stage = Join-Path ([IO.Path]::GetTempPath()) "atomos-module-control-stage-$Stamp"
$Build = Join-Path ([IO.Path]::GetTempPath()) "atomos-module-control-build-$Stamp"
$Manifest = $null
$Committed = $false
Write-Host 'ATOMOS PRIVATE OWNER MODULE CONTROL V1' -ForegroundColor Cyan
Write-Host 'Source backup + staged patch + build + rollback; no production deployment.' -ForegroundColor Gray
try {
  foreach ($Rel in $OriginalFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $Root $Rel) -PathType Leaf)) { throw "Missing project source: $Rel" }
  }
  if (-not (Test-Path -LiteralPath (Join-Path $Root 'frontend\node_modules\vite'))) {
    throw 'Frontend node_modules missing. First install existing frontend dependencies. Source has not been modified.'
  }
  foreach ($Rel in $NewFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $Root (Join-Path 'payload' $Rel)) -PathType Leaf)) { throw "Patch payload missing: $Rel" }
  }
  New-Item -ItemType Directory -Path $Backup -Force | Out-Null
  New-Item -ItemType Directory -Path $Stage -Force | Out-Null
  $Entries = @()
  foreach ($Rel in $AllFiles) {
    $Source = Join-Path $Root $Rel
    $FileExists = Test-Path -LiteralPath $Source -PathType Leaf
    $BackupFile = Join-Path $Backup $Rel
    $StageFile = Join-Path $Stage $Rel
    New-Item -ItemType Directory -Path (Split-Path -Parent $StageFile) -Force | Out-Null
    if ($FileExists) {
      New-Item -ItemType Directory -Path (Split-Path -Parent $BackupFile) -Force | Out-Null
      Copy-Item -LiteralPath $Source -Destination $BackupFile -Force
      Copy-Item -LiteralPath $Source -Destination $StageFile -Force
      if ($NewFiles -contains $Rel) {
        $Template = Join-Path $Root (Join-Path 'payload' $Rel)
        if ((Get-Hash $Template) -ne (Get-Hash $Source)) {
          throw "Private module file exists with different content: $Rel. No overwrite permitted."
        }
      }
    } else {
      if ($OriginalFiles -contains $Rel) { throw "Expected existing source missing: $Rel" }
      Copy-Item -LiteralPath (Join-Path $Root (Join-Path 'payload' $Rel)) -Destination $StageFile
    }
    $Before = if ($FileExists) { Get-Hash $Source } else { $null }
    $Entries += [ordered]@{ rel=$Rel; existed=$FileExists; beforeHash=$Before; afterHash=$null; changed=$false }
  }
  $Manifest = [ordered]@{ version='ATOMOS_OWNER_MODULE_CONTROLS_V1'; createdAt=(Get-Date).ToString('o'); status='prepared'; entries=$Entries }
  Save-Manifest $Manifest $ManifestFile
  Write-Host "Backup saved: $Backup" -ForegroundColor Green

  Push-Location $Stage
  try {
    Write-Host '[1/3] Patching temporary copies only...' -ForegroundColor Cyan
    Native 'node' @((Join-Path $Root 'PATCH-MODULE-CONTROLS.cjs'))
    foreach ($Rel in @('backend\src\services\authService.js','backend\src\index.js','backend\src\services\moduleControlsService.js','backend\src\middleware\moduleAccessMiddleware.js','backend\src\routes\moduleControlsRoutes.js')) {
      Native 'node' @('--check',(Join-Path $Stage $Rel))
    }
  } finally { Pop-Location }

  foreach ($Entry in $Manifest.entries) {
    $Target = Join-Path $Stage $Entry.rel
    $Entry.afterHash = Get-Hash $Target
    $Entry.changed = (!$Entry.existed -or $Entry.beforeHash -ne $Entry.afterHash)
    $Existing = Join-Path $Root $Entry.rel
    if ($Entry.existed -and (Get-Hash $Existing) -ne $Entry.beforeHash) { throw "File changed while staging: $($Entry.rel). Refusing commit." }
    if (!$Entry.existed -and (Test-Path -LiteralPath $Existing)) { throw "New file appeared while staging: $($Entry.rel). Refusing commit." }
  }

  $Changed = @($Manifest.entries | Where-Object { $_.changed })
  if ($Changed.Count -eq 0) {
    $Manifest.status = 'already_applied'
    Save-Manifest $Manifest $ManifestFile
    Write-Host 'Already applied; no files changed.' -ForegroundColor Green
    return
  }
  Write-Host "[2/3] Committing $($Changed.Count) verified file(s)..." -ForegroundColor Cyan
  $Committed = $true
  foreach ($Entry in $Changed) {
    $Target = Join-Path $Root $Entry.rel
    New-Item -ItemType Directory -Path (Split-Path -Parent $Target) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $Stage $Entry.rel) -Destination $Target -Force
  }
  $Manifest.status = 'committed_verifying'
  Save-Manifest $Manifest $ManifestFile

  Write-Host '[3/3] Checking backend and Vite production compilation...' -ForegroundColor Cyan
  foreach ($Rel in @('backend\src\services\authService.js','backend\src\index.js','backend\src\services\moduleControlsService.js','backend\src\middleware\moduleAccessMiddleware.js','backend\src\routes\moduleControlsRoutes.js')) {
    Native 'node' @('--check',(Join-Path $Root $Rel))
  }
  Push-Location (Join-Path $Root 'frontend')
  try { Native 'npm' @('run','build','--','--outDir',$Build,'--emptyOutDir') }
  finally { Pop-Location }
  $Manifest.status = 'success'
  $Manifest.completedAt = (Get-Date).ToString('o')
  Save-Manifest $Manifest $ManifestFile
  Write-Host 'OWNER MODULE CONTROL LOCAL APPLY PASS' -ForegroundColor Green
  Write-Host "Rollback backup: $Stamp" -ForegroundColor Yellow
  Write-Host 'Source updated; existing dist unchanged. Production is NOT yet deployed.' -ForegroundColor Gray
  Write-Host 'Next: configure OWNER_EMAIL, OWNER_PASSWORD_HASH and Upstash Redis REST on backend hosting.' -ForegroundColor Yellow
} catch {
  $Problem = $_.Exception.Message
  if ($Committed -and $Manifest) {
    Write-Warning "Verification failed. Restoring backup: $Problem"
    $RestoreErrors = @()
    foreach ($Entry in $Manifest.entries) {
      $Target = Join-Path $Root $Entry.rel
      try {
        if ($Entry.existed) {
          Copy-Item -LiteralPath (Join-Path $Backup $Entry.rel) -Destination $Target -Force
          if ((Get-Hash $Target) -ne $Entry.beforeHash) { throw 'SHA256 mismatch' }
        } elseif (Test-Path -LiteralPath $Target) {
          Remove-Item -LiteralPath $Target -Force
        }
      } catch { $RestoreErrors += $Entry.rel }
    }
    $Manifest.status = if ($RestoreErrors.Count) { 'rollback_incomplete' } else { 'automatically_rolled_back' }
    $Manifest['error'] = $Problem
    Save-Manifest $Manifest $ManifestFile
    if ($RestoreErrors.Count) { throw "ROLLBACK INCOMPLETE for $($RestoreErrors -join ', '). Backup: $Backup. $Problem" }
  }
  throw "Patch stopped; existing source preserved/restored. $Problem"
} finally {
  if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $Build) { Remove-Item -LiteralPath $Build -Recurse -Force -ErrorAction SilentlyContinue }
}
