@echo off
REM Quick script to commit all fixes and prepare for deployment
echo.
echo ========================================
echo   Committing Critical Fixes
echo ========================================
echo.

cd /d "%~dp0"
echo Current directory: %CD%
echo.

echo Step 1: Adding modified files...
git add scripts/deploy.sh
git add apps/api/package.json
git add apps/api/src/modules/payments/gateways/bachs.gateway.ts
git add apps/api/src/modules/payments/payments.controller.ts
git add pnpm-lock.yaml
git add Dockerfile.api
git add Dockerfile.web
git add CRITICAL_ISSUES_FIX.md
git add IMMEDIATE_FIX_SUMMARY.md
git add WINDOWS_INSTALL_GUIDE.md
git add DOCKER_LOCKFILE_FIX.md
git add URGENT_WEBHOOK_FIX.md
git add WEBHOOK_FAILURE_DIAGNOSIS.md

echo.
echo Step 2: Checking git status...
git status

echo.
echo Step 3: Creating commit...
git commit -m "fix: resolve admin dashboard, withdrawal, webhook, and docker build issues

- Add full rebuild for web dashboard in deploy script
- Add axios-retry with exponential backoff for account resolution  
- Improve error handling with fail-closed design
- Fix Bachs webhook verification (replace broken SDK import with manual HMAC)
- Add pnpm lockfile fallback in Dockerfiles

Fixes:
- Admin dashboard UI not updating after code push
- Both valid and invalid withdrawal accounts showing 'not found'
- Bachs webhook failing since December 2 (auto-disable on December 7)
- Docker build failing with ERR_PNPM_LOCKFILE_CONFIG_MISMATCH"

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ERROR: Commit failed
    pause
    exit /b 1
)

echo.
echo ========================================
echo   ✓ Commit successful!
echo ========================================
echo.
echo Next steps:
echo.
echo 1. Push to GitHub:
echo    git push origin main
echo.
echo 2. SSH to production server and run:
echo    cd /var/www/skillgap/prod
echo    git pull origin main
echo    ./scripts/deploy.sh prod
echo.
echo 3. Test after deployment:
echo    - Admin dashboard UI updates
echo    - Valid account verification
echo    - Invalid account blocked
echo.
pause
