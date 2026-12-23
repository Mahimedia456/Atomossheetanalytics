param([string]$BackupName = '', [switch]$Force)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location -LiteralPath $root
$node = (Get-Command node.exe -ErrorAction Stop).Source
$argsList = @((Join-Path $root 'SAFE-CHART-WIRING-V2.cjs'), 'rollback')
if ($BackupName) { $argsList += $BackupName }
if ($Force) { $argsList += '--force' }
& $node @argsList
if ($LASTEXITCODE -ne 0) { throw "Chart wiring V2 rollback failed with exit code $LASTEXITCODE" }
