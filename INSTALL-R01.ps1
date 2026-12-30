param([Parameter(Mandatory=$true)][string]$ProjectRoot)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ProjectRoot).Path
$target = Join-Path $root 'frontend'
if (!(Test-Path (Join-Path $target 'src\App.jsx'))) { throw 'Expected frontend/src/App.jsx in project root.' }
$payload = Join-Path $PSScriptRoot 'frontend'
$backup = Join-Path $root ('ATOMOS-TABLE-R01-BACKUP-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$files = @(Get-ChildItem -LiteralPath $payload -Recurse -File)
$manifest = @()
foreach ($file in $files) {
  $relative = $file.FullName.Substring($payload.Length + 1)
  $out = Join-Path $target $relative
  $exists = Test-Path -LiteralPath $out
  if ($exists) {
    $saved = Join-Path $backup $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $saved) | Out-Null
    Copy-Item -LiteralPath $out -Destination $saved
  }
  $manifest += [pscustomobject]@{path=$relative; existed=$exists}
}
New-Item -ItemType Directory -Force -Path $backup | Out-Null
$manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $backup 'manifest.json')
foreach ($file in $files) {
  $out = Join-Path $target ($file.FullName.Substring($payload.Length + 1))
  New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null
  Copy-Item -LiteralPath $file.FullName -Destination $out -Force
}
Write-Host "R01 installed. Backup: $backup"
Write-Host 'Run npm run build from frontend to verify. No Git push performed.'
