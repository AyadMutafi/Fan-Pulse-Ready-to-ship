# Launch locally in PowerShell. Token input is hidden and never written to disk.
$ErrorActionPreference = 'Stop'
if ((node -p "Number(process.versions.node.split('.')[0])") -lt 24) { throw 'Install Node.js 24 or newer first.' }
if ((Read-Host 'Read up to 10 posts once using X API credits? Type YES to continue') -cne 'YES') { return }
$secret = Read-Host 'X app Bearer Token' -AsSecureString
$previous = $env:X_BEARER_TOKEN
try {
  $env:X_BEARER_TOKEN = [System.Net.NetworkCredential]::new('', $secret).Password
  node (Join-Path $PSScriptRoot 'x-pilot.mjs') probe
  if ($LASTEXITCODE -ne 0) { throw 'X access check failed. No automatic retries.' }
} finally {
  $env:X_BEARER_TOKEN = $previous
  $secret.Dispose()
}
