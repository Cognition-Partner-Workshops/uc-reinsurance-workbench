# Loads database passwords from the git-ignored .env at the repository root,
# generating random ones on first use. Existing environment variables win.
function Get-EnvFileValue([string]$path, [string]$name) {
  if (-not (Test-Path $path)) { return $null }
  $line = Get-Content $path | Where-Object { $_ -match "^$name=(.+)$" } | Select-Object -First 1
  if ($line) { return ($line -replace "^$name=", "").Trim() }
  return $null
}

function Set-EnvFileValue([string]$path, [string]$name, [string]$value) {
  $lines = @()
  if (Test-Path $path) { $lines = @(Get-Content $path | Where-Object { $_ -notmatch "^$name=" }) }
  $lines += "$name=$value"
  Set-Content -Path $path -Value $lines
}

function New-DatabasePassword {
  $bytes = New-Object byte[] 16
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return "Rw1_" + (($bytes | ForEach-Object { $_.ToString("x2") }) -join "")
}

function Get-DatabasePassword([string]$name, [string]$override) {
  if ($override) { return $override }
  $envFile = Join-Path (Split-Path -Parent $PSScriptRoot) ".env"
  $value = Get-EnvFileValue $envFile $name
  if (-not $value) {
    $value = New-DatabasePassword
    Set-EnvFileValue $envFile $name $value
    Write-Host "Generated $name in .env"
  }
  return $value
}
