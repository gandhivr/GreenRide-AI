@echo off
TITLE GreenRide.AI — All 29 Automated Regression Test Suites
COLOR 0B
cls
echo ======================================================================
echo           GREENRIDE.AI — ALL 29 AUTOMATED REGRESSION SUITES
echo ======================================================================
echo.
echo Running full test suite across all 9 phases in isolated MongoDB replica sets...
echo.

cd /d "%~dp0backend"
npx tsx src/scripts/run-all-tests.ts

echo.
echo ======================================================================
echo All Regression Test Suites Finished! Check output above.
echo ======================================================================
pause
