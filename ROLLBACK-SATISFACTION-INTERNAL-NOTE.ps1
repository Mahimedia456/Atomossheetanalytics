param([string]$BackupName = "")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
if ($BackupName) { & node (Join-Path $root "ROLLBACK-SATISFACTION-INTERNAL-NOTE.cjs") $BackupName }
else { & node (Join-Path $root "ROLLBACK-SATISFACTION-INTERNAL-NOTE.cjs") }
if ($LASTEXITCODE -ne 0) { throw "Satisfaction Internal Note rollback failed. Review the safety message above." }
