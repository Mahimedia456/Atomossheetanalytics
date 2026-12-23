param([string]$BackupName = '')
$ErrorActionPreference = 'Stop'
$Base = Join-Path $PSScriptRoot 'AGENT-TOGGLE-ROLLBACK'
if (-not (Test-Path -LiteralPath $Base)) { throw 'No backups found.' }
if ($BackupName) {
  if ($BackupName -notmatch '^\d{8}-\d{6}-[0-9a-fA-F]{8}$') { throw 'Invalid backup ID.' }
  $Dir = Join-Path $Base $BackupName
} else {
  $Dir = Get-ChildItem -LiteralPath $Base -Directory | Sort-Object Name -Descending | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'manifest.json') } | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $Dir) { throw 'No successful backup found.' }
$Manifest = Get-Content -LiteralPath (Join-Path $Dir 'manifest.json') -Raw | ConvertFrom-Json
if ($Manifest.status -ne 'PASS') { throw 'Backup manifest invalid.' }
foreach ($Entry in $Manifest.files) {
  $Current = Join-Path $PSScriptRoot $Entry.path
  $Original = Join-Path $Dir $Entry.path
  if ((Get-FileHash -LiteralPath $Original -Algorithm SHA256).Hash -ne $Entry.originalSha256) { throw "Backup checksum mismatch: $($Entry.path)" }
  $Hash = (Get-FileHash -LiteralPath $Current -Algorithm SHA256).Hash
  if ($Hash -ne $Entry.originalSha256 -and $Hash -ne $Entry.appliedSha256) { throw "Newer edits detected in $($Entry.path); refusing to overwrite." }
}
foreach ($Entry in $Manifest.files) {
  Copy-Item -LiteralPath (Join-Path $Dir $Entry.path) -Destination (Join-Path $PSScriptRoot $Entry.path) -Force
  if ((Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $Entry.path) -Algorithm SHA256).Hash -ne $Entry.originalSha256) { throw "Restore verification failed: $($Entry.path)" }
}
Write-Host 'ATOMOS_AGENT_TOGGLE_ROLLBACK_PASS' -ForegroundColor Green
