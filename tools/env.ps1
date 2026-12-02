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

# True for the sa password older revisions of this repository published (compared by SHA-256).
function Test-RetiredPassword([string]$value) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $hash = (($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($value)) | ForEach-Object { $_.ToString("x2") }) -join "")
  return $hash -eq "b53dc3af7cde877999623de8105875b10d02bc6638310c0854b6aaef6dcc16e9"
}

function Get-DatabasePassword([string]$name, [string]$override) {
  if ($override) { return $override }
  $envFile = Join-Path (Split-Path -Parent $PSScriptRoot) ".env"
  $value = Get-EnvFileValue $envFile $name
  if (-not $value -or (Test-RetiredPassword $value)) {
    $value = New-DatabasePassword
    Set-EnvFileValue $envFile $name $value
    Write-Host "Generated $name in .env"
  }
  return $value
}
