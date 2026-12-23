[CmdletBinding()]
param([string]$BackupName = '', [switch]$Force)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Base = Join-Path $Root 'OWNER-TOGGLE-V2-BACKUPS'
if (-not (Test-Path -LiteralPath $Base)) { throw 'Owner toggle V2 backups not found.' }
if ($BackupName) {
  if ($BackupName -notmatch '^[0-9]{8}-[0-9]{6}-[a-fA-F0-9]{8}$') { throw 'Invalid backup name.' }
  $Backup = Join-Path $Base $BackupName
} else {
  $Backup = $null
  foreach ($Candidate in @(Get-ChildItem -LiteralPath $Base -Directory | Sort-Object Name -Descending)) {
    $M = Join-Path $Candidate.FullName 'manifest.json'
    if (Test-Path -LiteralPath $M) {
      $D = Get-Content -LiteralPath $M -Raw | ConvertFrom-Json
      if ($D.status -eq 'success') { $Backup = $Candidate.FullName; break }
    }
  }
}
if (-not $Backup) { throw 'No successful owner toggle V2 backup found.' }
$ManifestFile = Join-Path $Backup 'manifest.json'
if (-not (Test-Path -LiteralPath $ManifestFile)) { throw 'Selected backup has no manifest.' }
$Data = Get-Content -LiteralPath $ManifestFile -Raw | ConvertFrom-Json
if ($Data.version -ne 'ATOMOS_OWNER_TOGGLE_SWITCH_V2') { throw 'Wrong rollback manifest version.' }
$Target = Join-Path $Root $Data.relativePath
$Original = Join-Path $Backup 'ModuleControlsPage.jsx'
function Hash([string]$File) { (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant() }
if ((Hash $Original) -ne $Data.beforeHash) { throw 'Saved source SHA256 mismatch.' }
if ((Test-Path -LiteralPath $Target) -and -not $Force) {
  $Now = Hash $Target
  if ($Now -ne $Data.afterHash -and $Now -ne $Data.beforeHash) {
    throw 'Current owner page contains newer edits. Preserve them before using -Force.'
  }
}
Copy-Item -LiteralPath $Original -Destination $Target -Force
if ((Hash $Target) -ne $Data.beforeHash) { throw 'Rollback verification failed; check backup.' }
$Data.status='manually_rolled_back'; $Data.rolledBackAt=(Get-Date).ToString('o')
$Data | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $ManifestFile -Encoding UTF8
Write-Host 'OWNER TOGGLE V2 ROLLBACK PASS' -ForegroundColor Green
