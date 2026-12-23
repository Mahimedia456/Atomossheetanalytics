$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Files = @('frontend/src/layouts/AppLayout.jsx', 'frontend/src/App.jsx')
$Id = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$Backup = Join-Path $Root ('AGENT-TOGGLE-ROLLBACK\' + $Id)
$Stage = Join-Path ([IO.Path]::GetTempPath()) ('atomos-agent-stage-' + $Id)
$Build = Join-Path ([IO.Path]::GetTempPath()) ('atomos-agent-build-' + $Id)
$Changed = $false
$Entries = @()

function Run-Checked([string]$Command, [string[]]$ArgsList) {
    & $Command @ArgsList
    if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE" }
}
function Hash([string]$Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash }

try {
    foreach ($Rel in $Files) {
        $Current = Join-Path $Root $Rel
        if (-not (Test-Path -LiteralPath $Current -PathType Leaf)) { throw "Missing file: $Rel" }
    }
    New-Item -ItemType Directory -Force -Path $Backup,$Stage | Out-Null
    foreach ($Rel in $Files) {
        $Current = Join-Path $Root $Rel
        $Dest = Join-Path $Backup $Rel
        $TestDest = Join-Path $Stage $Rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Dest),(Split-Path -Parent $TestDest) | Out-Null
        Copy-Item -LiteralPath $Current -Destination $Dest
        Copy-Item -LiteralPath $Current -Destination $TestDest
        $Entries += [ordered]@{ path=$Rel; originalSha256=(Hash $Current); appliedSha256='' }
    }
    Write-Host 'Backing up current frontend files...' -ForegroundColor Cyan
    Write-Host "Backup: $Backup"
    Run-Checked 'node' @((Join-Path $Root 'PATCH-AGENT-HEADER.cjs'), $Stage)
    foreach ($Item in $Entries) {
        $TestDest = Join-Path $Stage $Item.path
        $Item.appliedSha256 = Hash $TestDest
        if ((Hash (Join-Path $Root $Item.path)) -ne $Item.originalSha256) {
            throw "Source changed during preflight: $($Item.path)"
        }
    }
    foreach ($Item in $Entries) {
        if ($Item.appliedSha256 -ne $Item.originalSha256) {
            $Changed = $true
            Copy-Item -LiteralPath (Join-Path $Stage $Item.path) -Destination (Join-Path $Root $Item.path) -Force
        }
    }
    # A dedicated temporary outDir leaves the existing frontend/dist unchanged.
    Push-Location (Join-Path $Root 'frontend')
    try { Run-Checked 'npm' @('run','build','--','--outDir',$Build,'--emptyOutDir') }
    finally { Pop-Location }
    $Manifest = [ordered]@{ id=$Id; status='PASS'; files=$Entries; createdAt=(Get-Date).ToString('o') }
    $Manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $Backup 'manifest.json') -Encoding UTF8
    Write-Host 'ATOMOS_AGENT_TOGGLE_HEADER_BUILD_PASS' -ForegroundColor Green
    Write-Host "Rollback: .\ROLLBACK-AGENT-TOGGLE-HEADER.ps1 -BackupName '$Id'" -ForegroundColor Yellow
    Write-Host 'Commit/push frontend/src/layouts/AppLayout.jsx and frontend/src/App.jsx to deploy.'
}
catch {
    $Reason = $_.Exception.Message
    if ($Changed) {
        foreach ($Item in $Entries) {
            $From = Join-Path $Backup $Item.path
            $To = Join-Path $Root $Item.path
            Copy-Item -LiteralPath $From -Destination $To -Force
            if ((Hash $To) -ne $Item.originalSha256) { throw "Rollback verification failed: $($Item.path). $Reason" }
        }
    }
    throw "Agent toggle patch did not complete; originals restored/preserved. $Reason"
}
finally {
    Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $Build -Recurse -Force -ErrorAction SilentlyContinue
}
