# GreenRide.AI — All 29 Automated Regression Test Suites Launcher
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "          GREENRIDE.AI — ALL 29 AUTOMATED REGRESSION SUITES" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Running full test suite across all 9 phases in isolated MongoDB replica sets..." -ForegroundColor Yellow
Write-Host ""

Set-Location "$PSScriptRoot\backend"
npx tsx src/scripts/run-all-tests.ts

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "All Regression Test Suites Finished!" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
Read-Host -Prompt "Press Enter to exit..."
