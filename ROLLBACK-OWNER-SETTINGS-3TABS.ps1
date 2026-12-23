param([string]$BackupName = '', [switch]$Force)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$node = (Get-Command node.exe -ErrorAction Stop).Source
$argsList = @((Join-Path $PSScriptRoot 'SAFE-OWNER-SETTINGS.cjs'), 'rollback')
if ($BackupName) { $argsList += $BackupName }
if ($Force) { $argsList += '--force' }
& $node @argsList
if ($LASTEXITCODE -ne 0) { throw "Owner Settings rollback failed with exit code $LASTEXITCODE" }
