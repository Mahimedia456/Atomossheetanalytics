$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
& node (Join-Path $root 'ROLLBACK-SATISFACTION-AGENTS.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Satisfaction Agent rollback failed.' }
