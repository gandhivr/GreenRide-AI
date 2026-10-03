@echo off
TITLE GreenRide.AI — Development Servers Launcher
COLOR 0A
cls
echo ======================================================================
echo           GREENRIDE.AI — STARTING ALL APPLICATION SERVERS
echo ======================================================================
echo.
echo Starting Backend API Server on http://localhost:5000 ...
start "GreenRide Backend API (Port 5000)" cmd /k "cd /d %~dp0backend && npm run dev"

timeout /t 3 /nobreak >nul

echo Starting Frontend Web App on http://localhost:8080 ...
start "GreenRide Frontend UI (Port 8080)" cmd /k "cd /d %~dp0GreenRidemainV1 && npm run dev"

echo.
echo ======================================================================
echo All application servers are starting!
echo   - Backend API: http://localhost:5000
echo   - Frontend UI:  http://localhost:8080
echo ======================================================================
pause
