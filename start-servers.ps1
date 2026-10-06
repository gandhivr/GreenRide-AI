# GreenRide.AI — Development Servers Launcher
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "          GREENRIDE.AI — STARTING ALL APPLICATION SERVERS" -ForegroundColor Green
Write-Host "======================================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Starting Backend API Server on http://localhost:5000 ..." -ForegroundColor Cyan
Start-Process cmd.exe -ArgumentList '/k npm run dev' -WorkingDirectory "$PSScriptRoot\backend"

Start-Sleep -Seconds 3

Write-Host "Starting Frontend Web App on http://localhost:8080 ..." -ForegroundColor Cyan
Start-Process cmd.exe -ArgumentList '/k npm run dev' -WorkingDirectory "$PSScriptRoot\GreenRidemainV1"

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "All application servers are starting!" -ForegroundColor Green
Write-Host "  - Backend API: http://localhost:5000" -ForegroundColor Yellow
Write-Host "  - Frontend UI:  http://localhost:8080" -ForegroundColor Yellow
Write-Host "======================================================================" -ForegroundColor Green
Read-Host -Prompt "Press Enter to exit..."
