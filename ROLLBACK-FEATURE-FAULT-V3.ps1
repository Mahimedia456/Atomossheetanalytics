[CmdletBinding()]
param(
  [string]$BackupName = '',
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Base = Join-Path $Root 'ATOMOS-FEATURE-FAULT-BACKUPS'
if (-not (Test-Path -LiteralPath $Base)) { throw 'No Feature/Fault rollback backups found.' }
if ($BackupName) {
  if ($BackupName -notmatch '^[0-9]{8}-[0-9]{6}-[0-9a-fA-F]{8}$') { throw 'Invalid backup name.' }
  $Backup = Join-Path $Base $BackupName
} else {
  $Backup = $null
  foreach ($dir in @(Get-ChildItem -LiteralPath $Base -Directory | Sort-Object Name -Descending)) {
    $manifestFile = Join-Path $dir.FullName 'manifest.json'
    if (Test-Path -LiteralPath $manifestFile) {
      $m = Get-Content -LiteralPath $manifestFile -Raw | ConvertFrom-Json
      if ($m.status -eq 'success' -and $m.patch -eq 'ATOMOS_FEATURE_FAULT_BATCH_V3') {
        $Backup = $dir.FullName
        break
      }
    }
  }
}
if (-not $Backup -or -not (Test-Path -LiteralPath (Join-Path $Backup 'manifest.json'))) {
  throw 'Successful rollback snapshot not found. Select an explicit -BackupName if necessary.'
}
$ManifestFile = Join-Path $Backup 'manifest.json'
$m = Get-Content -LiteralPath $ManifestFile -Raw | ConvertFrom-Json
if ($m.patch -ne 'ATOMOS_FEATURE_FAULT_BATCH_V3') { throw 'Backup manifest patch ID mismatch.' }
function Sha256([string]$File) { (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant() }

# Validate ALL sources before mutating ANY; never overwrite user edits silently.
foreach ($entry in $m.files) {
  $rel = $entry.path
  $dest = Join-Path $Root $rel
  if ($entry.existed) {
    $saved = Join-Path $Backup $rel
    if (-not (Test-Path -LiteralPath $saved) -or (Sha256 $saved) -ne $entry.beforeSha256) {
      throw "Backup missing or corrupt: $rel"
    }
  }
  if (Test-Path -LiteralPath $dest) {
    if (-not $Force) {
      $now = Sha256 $dest
      if ($now -ne $entry.afterSha256 -and $now -ne $entry.beforeSha256) {
        throw "Source edited after patch: $rel. Refusing overwrite. Back up modifications before using -Force."
      }
    }
  } elseif ($entry.existed -and -not $Force) {
    throw "Existing source now missing: $rel. Review before running rollback with -Force."
  }
}
Write-Host "Restoring Feature/Fault patch backup: $Backup" -ForegroundColor Yellow
foreach ($entry in $m.files) {
  $rel = $entry.path
  $dest = Join-Path $Root $rel
  if ($entry.existed) {
    New-Item -ItemType Directory -Path (Split-Path $dest -Parent) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $Backup $rel) -Destination $dest -Force
    if ((Sha256 $dest) -ne $entry.beforeSha256) { throw "SHA256 mismatch on restore: $rel" }
  } else {
    if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Force }
  }
}
$m.status = 'manually_rolled_back'
$m.rolledBackAt = (Get-Date).ToString('o')
$m | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $ManifestFile -Encoding UTF8
Write-Host 'ROLLBACK PASS: original source files restored; only files first created by this batch were removed.' -ForegroundColor Green
