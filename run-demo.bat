@echo off
title GreenRide demo
rem One click for a live demo: demo API, web app and the robot driver, each in its own window.
rem Synthetic accounts and a throwaway database only; nothing touches the live app.
cd /d "%~dp0"
if not exist "GreenRidemainV1\.output\greenride-demo-build.json" (
  echo Building the demo web app once, about half a minute...
  call npm --prefix GreenRidemainV1 run demo:build || (pause & exit /b 1)
)
start "GreenRide demo API" cmd /k npm --prefix backend run demo:stack
start "GreenRide demo web app" cmd /k npm --prefix GreenRidemainV1 run demo:serve
echo Waiting for the demo API...
set /a tries=0
:wait
timeout /t 2 /nobreak >nul
curl -s -o nul http://localhost:5055/api/health && goto ready
set /a tries+=1
if %tries% lss 45 goto wait
echo The demo API did not start. Look at the "GreenRide demo API" window for the reason.
pause
exit /b 1
:ready
start "GreenRide DEMO DRIVER - type the boarding code here" cmd /k npm --prefix backend run demo:driver
start "" http://localhost:8085/student/login
echo.
echo Sign in as the student:  demo.rider1@greenride.test  /  GreenRideDemo#2026
echo Close the three windows with Ctrl+C when you are done.
pause
