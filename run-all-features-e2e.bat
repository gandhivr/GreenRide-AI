@echo off
TITLE GreenRide.AI — Visual End-to-End Live Browser QA
COLOR 0A
cls
echo ======================================================================
echo           GREENRIDE.AI — AUTOMATED VISUAL BROWSER QA
echo ======================================================================
echo.
echo Launching full automated visual E2E journey for:
echo   - Driver (Publish Ride, Accept Request, OTP Boarding, Start Ride, Complete)
echo   - Student (Search, Request Seat, Boarding OTP, Live Map, Chat, SOS, Rating)
echo   - Admin (SOS Operations Console, Analytics, Incident Review)
echo.
echo Desktop Chrome/Edge windows will open automatically in front of you.
echo ======================================================================
echo.

cd /d "%~dp0backend"
npx tsx src/scripts/test-phase2-browser-e2e.ts

echo.
echo ======================================================================
echo Automated Visual E2E Browser QA Execution Complete!
echo ======================================================================
pause
