$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")
$saPassword = Get-DatabasePassword "SA_PASSWORD" $env:MSSQL_SA_PASSWORD
$appPassword = Get-DatabasePassword "REINSURANCE_DB_PASSWORD" $env:REINSURANCE_DB_PASSWORD
if ($appPassword -match "['; ]") { throw "REINSURANCE_DB_PASSWORD must not contain quotes, semicolons or spaces." }
$existing = docker ps -aq --filter "name=^reinsurance-sql$"
if ($existing) { docker rm -f reinsurance-sql | Out-Null }
$env:MSSQL_SA_PASSWORD = $saPassword
docker run -d --name reinsurance-sql -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD -e MSSQL_PID=Developer -p 14330:1433 mcr.microsoft.com/mssql/server:2022-latest | Out-Null
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$sqlcmd = (Get-Command sqlcmd.exe -ErrorAction SilentlyContinue).Source
if (-not $sqlcmd) { $sqlcmd = (Get-Command sqlcmd -ErrorAction SilentlyContinue).Source }
# sqlcmd reads the sa password from SQLCMDPASSWORD, keeping it off the command line.
$env:SQLCMDPASSWORD = $saPassword
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 2
  if ($sqlcmd) {
    & $sqlcmd -S "localhost,14330" -U sa -C -Q "SELECT 1" 2>$null
    if ($LASTEXITCODE -eq 0) { break }
  }
}
if (-not $sqlcmd -or $LASTEXITCODE -ne 0) { throw "SQL Server did not become ready." }
$env:REINSURANCE_DB_PASSWORD = $appPassword
& $sqlcmd -S "localhost,14330" -U sa -C -b -i (Join-Path $PSScriptRoot "sql\init-app-login.sql")
$exitCode = $LASTEXITCODE
Remove-Item Env:SQLCMDPASSWORD
exit $exitCode
