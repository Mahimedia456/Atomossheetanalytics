[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$Root=$PSScriptRoot
$Rel='apps\mobile\app\(tabs)\_layout.tsx'
$Source=Join-Path $Root $Rel
if (-not (Test-Path -LiteralPath $Source)) { throw 'Mobile layout source missing. Main web/backend patch can still be installed.' }
$Stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
$Backup=Join-Path $Root "MODULE-CONTROLS-MOBILE-BACKUP\$Stamp"
New-Item -ItemType Directory -Path $Backup -Force | Out-Null
Copy-Item -LiteralPath $Source -Destination (Join-Path $Backup '_layout.tsx')
try {
  Push-Location $Root
  try { & node (Join-Path $Root 'PATCH-MOBILE-MODULE-TABS.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Mobile source integration failed.' } }
  finally { Pop-Location }
  Push-Location (Join-Path $Root 'apps\mobile')
  try { & npx tsc --noEmit; if ($LASTEXITCODE -ne 0) { throw 'Mobile TypeScript check failed.' } }
  finally { Pop-Location }
  Write-Host 'MOBILE MODULE TABS PASS. Build a new APK to distribute updated navigation.' -ForegroundColor Green
  Write-Host "Original mobile layout backup: $Backup" -ForegroundColor Yellow
} catch {
  Copy-Item -LiteralPath (Join-Path $Backup '_layout.tsx') -Destination $Source -Force
  throw "Mobile module integration failed; original layout restored. $($_.Exception.Message)"
}
