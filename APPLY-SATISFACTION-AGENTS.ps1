$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
& node (Join-Path $root 'SAFE-APPLY-SATISFACTION-AGENTS.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Satisfaction Agent patch failed. Check automatic rollback above.' }
