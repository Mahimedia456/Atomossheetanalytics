[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Relative = 'frontend\src\pages\private\ModuleControlsPage.jsx'
$Target = Join-Path $Root $Relative
$Patch = Join-Path $Root 'PATCH-OWNER-TOGGLES.cjs'
$BackendService = Join-Path $Root 'backend\src\services\moduleControlsService.js'
$Stamp = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$Backup = Join-Path $Root "OWNER-TOGGLE-V2-BACKUPS\$Stamp"
$Stage = Join-Path ([IO.Path]::GetTempPath()) "atomos-owner-toggle-$Stamp"
$Build = Join-Path ([IO.Path]::GetTempPath()) "atomos-owner-toggle-build-$Stamp"
$BackupFile = Join-Path $Backup 'ModuleControlsPage.jsx'
$ManifestFile = Join-Path $Backup 'manifest.json'
$StageFile = Join-Path $Stage $Relative
$Committed = $false
$Manifest = $null
function Hash([string]$File) { (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant() }
function Run([string]$Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE" }
}
function Store([object]$Object, [string]$File) {
  $Object | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $File -Encoding UTF8
}
Write-Host 'ATOMOS OWNER MODULE SWITCH V2 | SAFE INSTALL' -ForegroundColor Cyan
try {
  foreach ($Required in @($Target, $Patch, $BackendService)) {
    if (-not (Test-Path -LiteralPath $Required -PathType Leaf)) { throw "Missing required file: $Required" }
  }
  if (-not (Test-Path -LiteralPath (Join-Path $Root 'frontend\node_modules\vite'))) {
    throw 'Frontend dependencies missing. Run npm install in frontend first. No source changed.'
  }
  New-Item -ItemType Directory -Path $Backup -Force | Out-Null
  New-Item -ItemType Directory -Path (Split-Path -Parent $StageFile) -Force | Out-Null
  Copy-Item -LiteralPath $Target -Destination $BackupFile -Force
  Copy-Item -LiteralPath $Target -Destination $StageFile -Force
  $Manifest = [ordered]@{
    version='ATOMOS_OWNER_TOGGLE_SWITCH_V2'; createdAt=(Get-Date).ToString('o')
    status='backup_created'; beforeHash=(Hash $Target); afterHash=$null
    relativePath=$Relative; backupName=$Stamp
  }
  Store $Manifest $ManifestFile
  Write-Host "Backup saved: $Backup" -ForegroundColor Green
  Write-Host '[1/3] Validating on temporary copy...' -ForegroundColor Cyan
  Push-Location $Stage
  try { Run 'node' @($Patch) }
  finally { Pop-Location }
  $Manifest.afterHash = Hash $StageFile
  if ($Manifest.beforeHash -eq $Manifest.afterHash) {
    $Manifest.status='already_applied'; Store $Manifest $ManifestFile
    Write-Host 'Owner toggle V2 already installed; no changes required.' -ForegroundColor Green
    return
  }
  if ((Hash $Target) -ne $Manifest.beforeHash) { throw 'Source changed during staging; refusing to overwrite newer edits.' }
  Write-Host '[2/3] Installing verified owner control page...' -ForegroundColor Cyan
  $Committed=$true
  Copy-Item -LiteralPath $StageFile -Destination $Target -Force
  $Manifest.status='verifying'; Store $Manifest $ManifestFile
  Write-Host '[3/3] Building frontend to temporary folder...' -ForegroundColor Cyan
  Push-Location (Join-Path $Root 'frontend')
  try { Run 'npm' @('run','build','--','--outDir',$Build,'--emptyOutDir') }
  finally { Pop-Location }
  $Manifest.status='success'; $Manifest.completedAt=(Get-Date).ToString('o')
  Store $Manifest $ManifestFile
  Write-Host 'OWNER TOGGLE SWITCH V2 SOURCE + BUILD PASS' -ForegroundColor Green
  Write-Host 'Next: connect persistent Redis storage on the atomos-reporting Vercel backend.' -ForegroundColor Yellow
  Write-Host 'Required env: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN' -ForegroundColor Yellow
  Write-Host 'Rollback: .\ROLLBACK-OWNER-TOGGLE-V2.ps1' -ForegroundColor Gray
  Write-Host 'Existing frontend/dist has not been overwritten.' -ForegroundColor Gray
} catch {
  $Reason = $_.Exception.Message
  if ($Committed -and $Manifest) {
    Write-Warning "Verification failed; restoring owner page. Reason: $Reason"
    Copy-Item -LiteralPath $BackupFile -Destination $Target -Force
    if ((Hash $Target) -ne $Manifest.beforeHash) {
      throw "AUTOMATIC ROLLBACK FAILED. Restore manually from: $BackupFile. Original error: $Reason"
    }
    $Manifest.status='automatically_rolled_back'; Store $Manifest $ManifestFile
  }
  throw "Patch stopped; original owner UI preserved/restored. $Reason"
} finally {
  if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $Build) { Remove-Item -LiteralPath $Build -Recurse -Force -ErrorAction SilentlyContinue }
}
