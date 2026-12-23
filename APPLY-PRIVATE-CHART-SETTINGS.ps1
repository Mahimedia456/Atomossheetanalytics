$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'ATOMOS PRIVATE CHART SETTINGS | Apply and verify' -ForegroundColor Cyan
& node "$PSScriptRoot\SAFE-APPLY-PRIVATE-CHARTS.cjs" apply
if ($LASTEXITCODE -ne 0) { throw "Private Chart Settings patch failed with exit code $LASTEXITCODE" }
