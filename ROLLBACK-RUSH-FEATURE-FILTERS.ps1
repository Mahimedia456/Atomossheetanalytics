[CmdletBinding()]
param(
  [string]$BackupName = '',
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$BackupRoot = Join-Path $Root 'ATOMOS-RUSH-FEATURE-BACKUPS'
if (-not (Test-Path -LiteralPath $BackupRoot -PathType Container)) { throw 'No Rush+Feature backup directory exists.' }
$Backup = $null
if ($BackupName) {
  if ($BackupName -notmatch '^[0-9]{8}-[0-9]{6}-[a-fA-F0-9]{8}$') { throw 'Invalid BackupName format.' }
  $Backup = Join-Path $BackupRoot $BackupName
} else {
  foreach ($Directory in @(Get-ChildItem -LiteralPath $BackupRoot -Directory | Sort-Object Name -Descending)) {
    $File = Join-Path $Directory.FullName 'manifest.json'
    if (Test-Path -LiteralPath $File) {
      $Data = Get-Content -LiteralPath $File -Raw | ConvertFrom-Json
      if ($Data.patch -eq 'ATOMOS_RUSH_FEATURE_FILTERS_V1' -and $Data.status -eq 'success') {
        $Backup = $Directory.FullName
        break
      }
    }
  }
}
if (-not $Backup -or -not (Test-Path -LiteralPath (Join-Path $Backup 'manifest.json'))) {
  throw 'No matching successful rollback snapshot. Supply -BackupName for a specific snapshot.'
}
$ManifestPath = Join-Path $Backup 'manifest.json'
$Manifest = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
if ($Manifest.patch -ne 'ATOMOS_RUSH_FEATURE_FILTERS_V1') { throw 'Unexpected manifest; refusing rollback.' }
function FileHash([string]$File) { return (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant() }
foreach ($Entry in $Manifest.files) {
  $Original = Join-Path $Backup $Entry.path
  $Current = Join-Path $Root $Entry.path
  if (-not (Test-Path -LiteralPath $Original -PathType Leaf)) { throw "Backup file missing: $($Entry.path)" }
  if ((FileHash $Original) -ne $Entry.originalHash) { throw "Backup SHA256 mismatch: $($Entry.path)" }
  if (-not $Force -and (Test-Path -LiteralPath $Current)) {
    $CurrentHash = FileHash $Current
    if ($CurrentHash -ne $Entry.originalHash -and $CurrentHash -ne $Entry.patchedHash) {
      throw "Newer local edits found in $($Entry.path). Refusing to overwrite. Use -Force only after saving those edits."
    }
  }
}
Write-Host "Restoring original files from $Backup ..." -ForegroundColor Yellow
foreach ($Entry in $Manifest.files) {
  $Destination = Join-Path $Root $Entry.path
  Copy-Item -LiteralPath (Join-Path $Backup $Entry.path) -Destination $Destination -Force
  if ((FileHash $Destination) -ne $Entry.originalHash) { throw "Restore SHA256 mismatch: $($Entry.path)" }
}
$Manifest.status = 'manually_rolled_back'
$Manifest.rolledBackAt = (Get-Date).ToString('o')
$Manifest | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $ManifestPath -Encoding UTF8
Write-Host 'ROLLBACK PASS: all five files restored to their exact pre-apply hashes.' -ForegroundColor Green
Write-Host 'The previously deployed frontend and backend were not modified by rollback.' -ForegroundColor Gray
