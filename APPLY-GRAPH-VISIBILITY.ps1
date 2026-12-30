$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'ATOMOS OWNER GRAPH VISIBILITY | SAFE APPLY + VITE BUILD'
& node (Join-Path $PSScriptRoot 'SAFE-APPLY-GRAPH-VISIBILITY.cjs')
if ($LASTEXITCODE -ne 0) { throw "Graph Visibility installer failed with exit code $LASTEXITCODE" }
