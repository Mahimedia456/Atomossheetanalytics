$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location -LiteralPath $root
$nodeCommand = Get-Command node.exe -ErrorAction Stop
$node = $nodeCommand.Source
Write-Host 'ATOMOS OWNER SETTINGS | 3 TABS | SAFE APPLY' -ForegroundColor Cyan
& $node (Join-Path $root 'SAFE-OWNER-SETTINGS.cjs') apply
if ($LASTEXITCODE -ne 0) { throw "Owner Settings patch failed with exit code $LASTEXITCODE" }
