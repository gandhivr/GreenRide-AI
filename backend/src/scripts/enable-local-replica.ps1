param([Parameter(Mandatory=$true)][string]$ConfigPath)
$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Run this script in an Administrator PowerShell to update the MongoDB Windows service.'
}
$resolvedConfig = (Resolve-Path -LiteralPath $ConfigPath).Path
$original = Get-Content -LiteralPath $resolvedConfig -Raw
if ($original -match '(?m)^replication\s*:') { throw 'Replication is already configured; inspect it before making changes.' }
$backupPath = $resolvedConfig + '.greenride-' + (Get-Date -Format 'yyyyMMddHHmmss') + '.bak'
Copy-Item -LiteralPath $resolvedConfig -Destination $backupPath
try {
  Add-Content -LiteralPath $resolvedConfig -Value "`nreplication:`n  replSetName: greenride-local"
  Restart-Service -Name MongoDB
} catch {
  Copy-Item -LiteralPath $backupPath -Destination $resolvedConfig -Force
  Start-Service -Name MongoDB
  throw
}
node (Join-Path $PSScriptRoot 'init-local-replica.mjs')
if ($LASTEXITCODE -ne 0) { throw "Replica initialization failed. Configuration backup: $backupPath" }
Write-Output "Configuration backup: $backupPath"
