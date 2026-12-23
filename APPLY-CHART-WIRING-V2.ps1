$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location -LiteralPath $root
$node = (Get-Command node.exe -ErrorAction Stop).Source
Write-Host 'ATOMOS CHART SETTINGS V2 | Complete GitHub wiring repair + safe build' -ForegroundColor Cyan
& $node (Join-Path $root 'SAFE-CHART-WIRING-V2.cjs') apply
if ($LASTEXITCODE -ne 0) { throw "Chart wiring V2 failed with exit code $LASTEXITCODE" }
