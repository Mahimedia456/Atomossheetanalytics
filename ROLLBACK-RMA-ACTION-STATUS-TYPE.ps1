param([string]$BackupId = '', [switch]$Force)
$ErrorActionPreference = 'Stop'
$ArgsList = @((Join-Path $PSScriptRoot 'ROLLBACK-RMA-ACTION-STATUS-TYPE.cjs'))
if ($BackupId) { $ArgsList += $BackupId }
if ($Force) { $ArgsList += '--force' }
& node @ArgsList
if ($LASTEXITCODE -ne 0) { throw "Rollback failed safety check (exit $LASTEXITCODE)." }
