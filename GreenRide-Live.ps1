# GreenRide temporary public demo launcher
# Starts:
# 1) Backend (localhost:5000)
# 2) Backend Cloudflare Quick Tunnel
# 3) Frontend dev server (localhost:8080) with the public backend URL
# 4) Frontend Cloudflare Quick Tunnel
#
# Keep all opened windows running while the professor tests.
# Press Ctrl+C in those windows when finished.

$ErrorActionPreference = "Stop"
try { $Host.UI.RawUI.WindowTitle = "GreenRide.AI - Live Demo Launcher" } catch {}

$Root    = if ($PSScriptRoot) { $PSScriptRoot } else { "d:\Green_Campus_Ride" }
$Backend = Join-Path $Root "backend"
$Frontend = Join-Path $Root "GreenRidemainV1"
$TempDir = Join-Path $env:TEMP "GreenRideQuickTunnel"

New-Item -ItemType Directory -Force -Path $TempDir | Out-Null

$BackendTunnelOut = Join-Path $TempDir "backend-tunnel.out.log"
$BackendTunnelErr = Join-Path $TempDir "backend-tunnel.err.log"
$FrontendTunnelOut = Join-Path $TempDir "frontend-tunnel.out.log"
$FrontendTunnelErr = Join-Path $TempDir "frontend-tunnel.err.log"

Remove-Item $BackendTunnelOut, $BackendTunnelErr, $FrontendTunnelOut, $FrontendTunnelErr -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "       GreenRide.AI Temporary Demo        " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Locate cloudflared binary
$CloudflaredBin = if (Test-Path (Join-Path $Root "cloudflared.exe")) {
    Join-Path $Root "cloudflared.exe"
} elseif (Get-Command cloudflared.exe -ErrorAction SilentlyContinue) {
    "cloudflared.exe"
} elseif (Get-Command cloudflared -ErrorAction SilentlyContinue) {
    "cloudflared"
} else {
    $null
}

if (-not $CloudflaredBin) {
    Write-Host "cloudflared not detected. Downloading portable binary to project root..." -ForegroundColor Yellow
    $dest = Join-Path $Root "cloudflared.exe"
    Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $dest
    $CloudflaredBin = $dest
}

Write-Host "Using cloudflared from: $CloudflaredBin" -ForegroundColor Cyan

# Start backend
Write-Host "[1/4] Starting backend..." -ForegroundColor Yellow
Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-Command",
    "`$Host.UI.RawUI.WindowTitle = 'GreenRide.AI - Backend (Port 5000)'; Set-Location -LiteralPath '$Backend'; npm run dev"
)

Start-Sleep -Seconds 5

# Start backend quick tunnel
Write-Host "[2/4] Starting backend Cloudflare tunnel..." -ForegroundColor Yellow
Start-Process $CloudflaredBin `
    -ArgumentList "tunnel --url http://localhost:5000" `
    -RedirectStandardOutput $BackendTunnelOut `
    -RedirectStandardError $BackendTunnelErr `
    -WindowStyle Normal

$BackendUrl = $null
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    $text = ""
    if (Test-Path $BackendTunnelOut) { $text += (Get-Content $BackendTunnelOut -Raw -ErrorAction SilentlyContinue) }
    if (Test-Path $BackendTunnelErr) { $text += (Get-Content $BackendTunnelErr -Raw -ErrorAction SilentlyContinue) }
    if ($text) {
        $match = [regex]::Match($text, 'https://[a-z0-9-]+\.trycloudflare\.com')
        if ($match.Success) {
            $BackendUrl = $match.Value
            break
        }
    }
}

if (-not $BackendUrl) {
    Write-Host ""
    Write-Host "ERROR: Could not detect the backend Cloudflare URL." -ForegroundColor Red
    Write-Host "Check the Cloudflare tunnel logs:" -ForegroundColor Red
    Write-Host $BackendTunnelOut
    Write-Host $BackendTunnelErr
    exit 1
}

Write-Host "Backend public URL: $BackendUrl" -ForegroundColor Green

# Start frontend with public backend URL
Write-Host "[3/4] Starting frontend with public API URL..." -ForegroundColor Yellow
$ApiUrl = "$BackendUrl/api"

Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-Command",
    "`$Host.UI.RawUI.WindowTitle = 'GreenRide.AI - Frontend (Port 8080)'; `$env:VITE_API_URL='$ApiUrl'; Set-Location -LiteralPath '$Frontend'; npm run dev -- --host 0.0.0.0"
)

Start-Sleep -Seconds 5

# Start frontend quick tunnel
Write-Host "[4/4] Starting frontend Cloudflare tunnel..." -ForegroundColor Yellow
Start-Process $CloudflaredBin `
    -ArgumentList "tunnel --url http://localhost:8080" `
    -RedirectStandardOutput $FrontendTunnelOut `
    -RedirectStandardError $FrontendTunnelErr `
    -WindowStyle Normal

$FrontendUrl = $null
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    $text = ""
    if (Test-Path $FrontendTunnelOut) { $text += (Get-Content $FrontendTunnelOut -Raw -ErrorAction SilentlyContinue) }
    if (Test-Path $FrontendTunnelErr) { $text += (Get-Content $FrontendTunnelErr -Raw -ErrorAction SilentlyContinue) }
    if ($text) {
        $match = [regex]::Match($text, 'https://[a-z0-9-]+\.trycloudflare\.com')
        if ($match.Success) {
            $FrontendUrl = $match.Value
            break
        }
    }
}

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "          GREENRIDE IS LIVE               " -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green
Write-Host ""
Write-Host "FRONTEND:" -ForegroundColor Cyan
Write-Host $FrontendUrl -ForegroundColor White
Write-Host ""
Write-Host "BACKEND:" -ForegroundColor Cyan
Write-Host $BackendUrl -ForegroundColor White
Write-Host ""
Write-Host "HEALTH CHECK:" -ForegroundColor Cyan
Write-Host "$BackendUrl/api/health" -ForegroundColor White
Write-Host ""
Write-Host "Open the FRONTEND URL for your professor." -ForegroundColor Yellow
Write-Host ""
Write-Host "IMPORTANT:" -ForegroundColor Red
Write-Host "Keep the opened backend/frontend/tunnel windows running." -ForegroundColor Yellow
Write-Host "When testing is finished, close those windows to take GreenRide offline." -ForegroundColor Yellow
Write-Host ""

if ($FrontendUrl) {
    Start-Process $FrontendUrl
}
