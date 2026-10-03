# GreenRide.AI — Visual End-to-End Live Browser QA Launcher
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "          GREENRIDE.AI — AUTOMATED VISUAL BROWSER QA" -ForegroundColor Green
Write-Host "======================================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Launching full automated visual E2E journey for:" -ForegroundColor Yellow
Write-Host "  - Driver (Publish Ride, Accept Request, OTP Boarding, Start Ride, Complete)" -ForegroundColor Cyan
Write-Host "  - Student (Search, Request Seat, Boarding OTP, Live Map, Chat, SOS, Rating)" -ForegroundColor Cyan
Write-Host "  - Admin (SOS Operations Console, Analytics, Incident Review)" -ForegroundColor Cyan
Write-Host ""
Write-Host "Desktop Chrome/Edge windows will open automatically in front of you." -ForegroundColor Yellow
Write-Host "======================================================================" -ForegroundColor Green
Write-Host ""

Set-Location "$PSScriptRoot\backend"
npx tsx src/scripts/test-phase2-browser-e2e.ts

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "Automated Visual E2E Browser QA Execution Complete!" -ForegroundColor Green
Write-Host "======================================================================" -ForegroundColor Green
Read-Host -Prompt "Press Enter to exit..."
