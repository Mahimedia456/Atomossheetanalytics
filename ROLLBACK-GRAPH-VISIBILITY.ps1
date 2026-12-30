param([string]$BackupName = '')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if ($BackupName) {
  & node (Join-Path $PSScriptRoot 'ROLLBACK-GRAPH-VISIBILITY.cjs') $BackupName
} else {
  & node (Join-Path $PSScriptRoot 'ROLLBACK-GRAPH-VISIBILITY.cjs')
}
if ($LASTEXITCODE -ne 0) { throw "Graph Visibility rollback failed with exit code $LASTEXITCODE" }
