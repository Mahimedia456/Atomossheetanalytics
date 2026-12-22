$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot 'INSTALL-RMA-ACTION-STATUS-TYPE.cjs')
if ($LASTEXITCODE -ne 0) { throw "RMA apply failed (exit $LASTEXITCODE). Original source preserved or rolled back." }
