# NFR-03: Script sao luu CSDL PostgreSQL (Windows PowerShell)
# Yeu cau: da cai PostgreSQL Client Tools (pg_dump) va co bien moi truong DATABASE_URL

param(
  [string]$OutputDir = "$PSScriptRoot\..\backups"
)

$ErrorActionPreference = "Stop"

if (-not $env:DATABASE_URL) {
  Write-Error "Chua dat bien moi truong DATABASE_URL. Vi du: `$env:DATABASE_URL='postgresql://...'"
  exit 1
}

if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$dumpFile = Join-Path $OutputDir "freshorder_$timestamp.dump"

Write-Host "[backup] Dang sao luu CSDL ra $dumpFile ..."
pg_dump --format=custom --no-owner --no-privileges --file="$dumpFile" "$env:DATABASE_URL"

if ($LASTEXITCODE -ne 0) {
  Write-Error "[backup] pg_dump that bai voi ma loi $LASTEXITCODE"
  exit $LASTEXITCODE
}

Write-Host "[backup] Hoan tat: $dumpFile"
Write-Host "[restore] Lenh khoi phuc: pg_restore --clean --if-exists --no-owner --no-privileges --dbname=`"$env:DATABASE_URL`" `"$dumpFile`""
