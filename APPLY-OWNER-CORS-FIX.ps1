$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Target = Join-Path $Root 'backend\src\index.js'
$BackupDir = Join-Path $Root 'OWNER-CORS-BACKUP'
$BackupPath = Join-Path $BackupDir 'index.js.before-cors-fix'
$ManifestPath = Join-Path $BackupDir 'manifest.json'
$OldLine = 'allowedHeaders: ["Content-Type", "Authorization"],'
$NewLine = 'allowedHeaders: ["Content-Type", "Authorization", "Cache-Control"],'

Write-Host 'ATOMOS OWNER MODULE CONTROLS CORS FIX' -ForegroundColor Cyan
if (-not (Test-Path -LiteralPath $Target -PathType Leaf)) {
    throw 'backend\src\index.js not found. Extract ZIP in E:\Projects\atomos-zendesk-analytics project root.'
}
$Code = [IO.File]::ReadAllText($Target)
if ($Code.Contains($NewLine)) {
    Write-Host 'CORS_FIX_ALREADY_PRESENT. No files changed.' -ForegroundColor Green
    exit 0
}
if (-not $Code.Contains($OldLine)) {
    throw 'Expected allowedHeaders list not found. Existing source was not modified.'
}
if (Test-Path -LiteralPath $BackupPath) {
    throw 'Existing OWNER-CORS-BACKUP found. Restore or move it before applying a second independent patch.'
}
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
Copy-Item -LiteralPath $Target -Destination $BackupPath -Force
$BeforeSha = (Get-FileHash -LiteralPath $BackupPath -Algorithm SHA256).Hash
$UpdatedCode = $Code.Replace($OldLine, $NewLine)
$Status = 'not_started'
try {
    $Status = 'editing'
    [IO.File]::WriteAllText($Target, $UpdatedCode, (New-Object System.Text.UTF8Encoding($false)))
    $Status = 'syntax_check'
    & node --check $Target
    if ($LASTEXITCODE -ne 0) { throw "Node syntax check failed with exit code $LASTEXITCODE" }
    $AfterSha = (Get-FileHash -LiteralPath $Target -Algorithm SHA256).Hash
    @{
        patch = 'ATOMOS_OWNER_CORS_CACHE_CONTROL_V1'
        file = 'backend/src/index.js'
        beforeSha256 = $BeforeSha
        afterSha256 = $AfterSha
        appliedAt = (Get-Date).ToString('o')
    } | ConvertTo-Json | Set-Content -LiteralPath $ManifestPath -Encoding utf8
    Write-Host 'OWNER_MODULE_CONTROLS_CORS_FIX_PASS' -ForegroundColor Green
    Write-Host 'Backup: OWNER-CORS-BACKUP\index.js.before-cors-fix'
    Write-Host 'Next: commit and push the updated backend/src/index.js, then verify Vercel production deployment.' -ForegroundColor Yellow
} catch {
    Copy-Item -LiteralPath $BackupPath -Destination $Target -Force
    if ((Get-FileHash -LiteralPath $Target -Algorithm SHA256).Hash -ne $BeforeSha) {
        throw 'Failed to verify rollback of backend/src/index.js. Restore manually from OWNER-CORS-BACKUP.'
    }
    throw "Fix failed at $Status. Original source restored. $($_.Exception.Message)"
}
