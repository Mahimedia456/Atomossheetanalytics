param([string]$BackupName = '')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if ($BackupName) {
  & node "$PSScriptRoot\SAFE-APPLY-PRIVATE-CHARTS.cjs" rollback $BackupName
} else {
  & node "$PSScriptRoot\SAFE-APPLY-PRIVATE-CHARTS.cjs" rollback
}
if ($LASTEXITCODE -ne 0) { throw "Rollback failed with exit code $LASTEXITCODE" }
