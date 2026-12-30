$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
& node (Join-Path $root "APPLY-SATISFACTION-INTERNAL-NOTE.cjs")
if ($LASTEXITCODE -ne 0) { throw "Satisfaction Internal Note patch failed; see the safe backup/rollback result above." }
