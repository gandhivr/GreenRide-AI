@echo off
echo ========================================================
echo   Launching GreenRide AI in Android Studio
echo ========================================================
echo.
cd /d "%~dp0GreenRidemainV1"
echo Syncing web assets and plugins to Android...
call npx cap sync android
echo Opening Android Studio...
call npx cap open android
echo.
echo If Android Studio does not launch automatically, open:
echo   "D:\Android Studio\bin\studio64.exe"
echo and select the folder:
echo   "%~dp0GreenRidemainV1\android"
echo ========================================================
pause
