param([Parameter(Mandatory=$true)][string]$ProjectRoot,[Parameter(Mandatory=$true)][string]$BackupPath)
$ErrorActionPreference = 'Stop'
$target = Join-Path (Resolve-Path -LiteralPath $ProjectRoot).Path 'frontend'
$backup = (Resolve-Path -LiteralPath $BackupPath).Path
$manifest = Get-Content -LiteralPath (Join-Path $backup 'manifest.json') -Raw | ConvertFrom-Json
foreach ($entry in $manifest) {
  $out = Join-Path $target $entry.path
  if ($entry.existed) { Copy-Item -LiteralPath (Join-Path $backup $entry.path) -Destination $out -Force }
  elseif (Test-Path -LiteralPath $out) { Remove-Item -LiteralPath $out -Force }
}
Write-Host 'R01 rollback complete.'
