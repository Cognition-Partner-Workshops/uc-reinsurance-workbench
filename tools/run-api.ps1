$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")
$repo = Split-Path -Parent $PSScriptRoot
$env:REINSURANCE_DB_PASSWORD = Get-DatabasePassword "REINSURANCE_DB_PASSWORD" $env:REINSURANCE_DB_PASSWORD
$iis = "C:\Program Files\IIS Express\iisexpress.exe"
$path = Join-Path $repo "src\Reinsurance.Api"
& $iis "/path:$path" "/port:5055" "/systray:false"
