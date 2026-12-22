$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$File = Join-Path $Root 'backend\src\scripts\HASH-OWNER-PASSWORD.cjs'
if (-not (Test-Path -LiteralPath $File)) { throw 'Run the owner module installer before this script.' }
Write-Host 'Owner password hashing only. Plain password will not be printed or saved.' -ForegroundColor Cyan
$Secure = Read-Host 'Enter owner account password' -AsSecureString
$BSTR = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
try {
  $Plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($BSTR)
  $Hash = $Plain | & node $File
  if ($LASTEXITCODE -ne 0) { throw 'Hash generation failed' }
  Write-Host 'Set these backend environment variables (Production AND local backend/.env):' -ForegroundColor Yellow
  Write-Host 'OWNER_EMAIL=aamir@atomos.com'
  Write-Host "OWNER_PASSWORD_HASH=$Hash"
  Write-Host 'Do not put the plain password in frontend source or Git.' -ForegroundColor Gray
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($BSTR)
  $Plain = $null
}
