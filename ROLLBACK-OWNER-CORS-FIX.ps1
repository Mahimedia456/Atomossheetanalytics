$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Target = Join-Path $Root 'backend\src\index.js'
$Backup = Join-Path $Root 'OWNER-CORS-BACKUP\index.js.before-cors-fix'
$ManifestPath = Join-Path $Root 'OWNER-CORS-BACKUP\manifest.json'
if (-not (Test-Path -LiteralPath $Backup) -or -not (Test-Path -LiteralPath $ManifestPath)) {
    throw 'No completed CORS patch backup/manifest found.'
}
$Manifest = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
if ($Manifest.patch -ne 'ATOMOS_OWNER_CORS_CACHE_CONTROL_V1') { throw 'Manifest patch ID mismatch.' }
$BackupSha = (Get-FileHash -LiteralPath $Backup -Algorithm SHA256).Hash
if ($BackupSha -ne $Manifest.beforeSha256) { throw 'Backup checksum mismatch.' }
$CurrentSha = (Get-FileHash -LiteralPath $Target -Algorithm SHA256).Hash
if ($CurrentSha -ne $Manifest.afterSha256 -and $CurrentSha -ne $Manifest.beforeSha256) {
    throw 'Source changed since patch. Refusing to overwrite later edits.'
}
Copy-Item -LiteralPath $Backup -Destination $Target -Force
if ((Get-FileHash -LiteralPath $Target -Algorithm SHA256).Hash -ne $Manifest.beforeSha256) { throw 'Rollback verification failed.' }
Write-Host 'OWNER_CORS_ROLLBACK_PASS' -ForegroundColor Green
Write-Host 'Commit/push the restored file to revert production.'
