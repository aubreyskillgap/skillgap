@echo off
REM Install dependencies for the fixed issues
echo Installing dependencies...
echo.

cd /d "%~dp0"
echo Current directory: %CD%
echo.

echo Step 1: Installing workspace dependencies...
call pnpm install --frozen-lockfile
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Failed to install dependencies
    pause
    exit /b 1
)

echo.
echo ✓ Dependencies installed successfully!
echo.
echo Next steps:
echo 1. Review changes with: git status
echo 2. Commit changes with: git add . ^&^& git commit -m "fix: add axios-retry and deploy fixes"
echo 3. Push to GitHub: git push origin main
echo 4. Deploy to production
echo.
pause
