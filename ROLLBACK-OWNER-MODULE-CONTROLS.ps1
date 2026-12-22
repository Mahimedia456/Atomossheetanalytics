[CmdletBinding()]
param([string]$BackupName = '', [switch]$Force)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Base = Join-Path $Root 'MODULE-CONTROLS-BACKUPS'
if (-not (Test-Path -LiteralPath $Base)) { throw 'No module control backups found.' }
if ($BackupName) {
  if ($BackupName -notmatch '^\d{8}-\d{6}-[a-fA-F0-9]{8}$') { throw 'Invalid backup name.' }
  $Folder = Join-Path $Base $BackupName
} else {
  $Folder = $null
  foreach ($Dir in @(Get-ChildItem -LiteralPath $Base -Directory | Sort-Object Name -Descending)) {
    $Json = Join-Path $Dir.FullName 'manifest.json'
    if (Test-Path -LiteralPath $Json) {
      $Data = Get-Content -LiteralPath $Json -Raw | ConvertFrom-Json
      if ($Data.status -eq 'success') { $Folder = $Dir.FullName; break }
    }
  }
}
if (-not $Folder -or -not (Test-Path -LiteralPath (Join-Path $Folder 'manifest.json'))) { throw 'Successful backup not found. Use -BackupName.' }
$ManifestPath = Join-Path $Folder 'manifest.json'
$Manifest = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
if ($Manifest.version -ne 'ATOMOS_OWNER_MODULE_CONTROLS_V1') { throw 'Unrecognized snapshot.' }
function Hash([string]$File) { return (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToUpperInvariant() }
foreach ($Entry in $Manifest.entries) {
  $Current = Join-Path $Root $Entry.rel
  $Original = Join-Path $Folder $Entry.rel
  if ($Entry.existed) {
    if (-not (Test-Path -LiteralPath $Original) -or (Hash $Original) -ne $Entry.beforeHash) { throw "Backup integrity failed: $($Entry.rel)" }
  }
  if ($Entry.changed -and (Test-Path -LiteralPath $Current) -and !$Force) {
    $Now = Hash $Current
    if ($Now -ne $Entry.afterHash -and $Now -ne $Entry.beforeHash) { throw "New edits detected: $($Entry.rel). Preserve changes before -Force rollback." }
  }
}
foreach ($Entry in $Manifest.entries) {
  if (-not $Entry.changed) { continue }
  $Target = Join-Path $Root $Entry.rel
  if ($Entry.existed) {
    New-Item -ItemType Directory -Path (Split-Path -Parent $Target) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $Folder $Entry.rel) -Destination $Target -Force
    if ((Hash $Target) -ne $Entry.beforeHash) { throw "Restore verification failed: $($Entry.rel)" }
  } elseif (Test-Path -LiteralPath $Target) {
    Remove-Item -LiteralPath $Target -Force
  }
}
$Manifest.status = 'manually_rolled_back'
$Manifest | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $ManifestPath -Encoding UTF8
Write-Host 'ROLLBACK PASS: Original source restored, patch-created files removed.' -ForegroundColor Green
