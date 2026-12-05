# Production Server Diagnostic Script (PowerShell)
# This script helps you connect to the server and run diagnostics

Write-Host "=================================================="
Write-Host "🔍 SkillGap Production Diagnostics (Windows)" -ForegroundColor Yellow
Write-Host "=================================================="
Write-Host ""

# Check if SSH is available
Write-Host "Checking SSH availability..." -ForegroundColor Cyan
$sshAvailable = Get-Command ssh -ErrorAction SilentlyContinue

if ($null -eq $sshAvailable) {
    Write-Host "❌ SSH is not available in your PATH" -ForegroundColor Red
    Write-Host ""
    Write-Host "Options to access the server:" -ForegroundColor Yellow
    Write-Host "1. Install OpenSSH Client (Windows 10/11):" -ForegroundColor White
    Write-Host "   - Settings > Apps > Optional Features > Add a feature" -ForegroundColor Gray
    Write-Host "   - Find 'OpenSSH Client' and install" -ForegroundColor Gray
    Write-Host ""
    Write-Host "2. Use PuTTY:" -ForegroundColor White
    Write-Host "   - Download from: https://www.putty.org/" -ForegroundColor Gray
    Write-Host "   - Connect to: root@68.183.17.223" -ForegroundColor Gray
    Write-Host ""
    Write-Host "3. Use WSL (Windows Subsystem for Linux):" -ForegroundColor White
    Write-Host "   - Run: wsl" -ForegroundColor Gray
    Write-Host "   - Then: ssh root@68.183.17.223" -ForegroundColor Gray
    Write-Host ""
    Write-Host "4. Use Git Bash (if installed):" -ForegroundColor White
    Write-Host "   - Open Git Bash" -ForegroundColor Gray
    Write-Host "   - Run: ssh root@68.183.17.223" -ForegroundColor Gray
    Write-Host ""
    
    # Test API endpoint from Windows
    Write-Host "Testing API endpoint from Windows..." -ForegroundColor Cyan
    try {
        $response = Invoke-WebRequest -Uri "https://api.skillgap.co/api/v1/categories/subcategories" -Method GET -ErrorAction Stop
        Write-Host "✅ API returned status: $($response.StatusCode)" -ForegroundColor Green
        Write-Host "Response preview:" -ForegroundColor White
        $content = $response.Content.Substring(0, [Math]::Min(500, $response.Content.Length))
        Write-Host $content -ForegroundColor Gray
    } catch {
        $statusCode = $_.Exception.Response.StatusCode.Value__
        Write-Host "❌ API returned error: $statusCode" -ForegroundColor Red
        
        if ($statusCode -eq 500) {
            Write-Host ""
            Write-Host "🔴 500 Internal Server Error - Categories likely not seeded" -ForegroundColor Red
            Write-Host "You need to SSH into the server and run the seed script" -ForegroundColor Yellow
        }
    }
    
    exit
}

# SSH is available, proceed with diagnostics
Write-Host "✅ SSH is available" -ForegroundColor Green
Write-Host ""

$server = "root@68.183.17.223"

Write-Host "Connecting to production server: $server" -ForegroundColor Cyan
Write-Host ""

# Check if we can connect
Write-Host "Testing connection..." -ForegroundColor Cyan
$testConnection = ssh -o ConnectTimeout=5 -o StrictHostKeyChecking=no $server "echo 'Connected'" 2>&1

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Cannot connect to server" -ForegroundColor Red
    Write-Host "Error: $testConnection" -ForegroundColor Red
    Write-Host ""
    Write-Host "Possible issues:" -ForegroundColor Yellow
    Write-Host "- SSH key not configured" -ForegroundColor Gray
    Write-Host "- Server is down" -ForegroundColor Gray
    Write-Host "- Firewall blocking connection" -ForegroundColor Gray
    exit
}

Write-Host "✅ Connected to server" -ForegroundColor Green
Write-Host ""

# Run diagnostics
Write-Host "Running diagnostics on server..." -ForegroundColor Cyan
Write-Host ""

# 1. Check Docker containers
Write-Host "1. Docker Containers:" -ForegroundColor Yellow
ssh $server "docker ps --filter name=skillgap --format 'table {{.Names}}\t{{.Status}}'"
Write-Host ""

# 2. Check categories count
Write-Host "2. Categories Count:" -ForegroundColor Yellow
$categoryCount = ssh $server "docker exec skillgap-db psql -U skillgap -d skillgap -t -c 'SELECT COUNT(*) FROM \"Category\";'" 2>&1
$categoryCount = $categoryCount.Trim()

if ($categoryCount -match '^\d+$') {
    $count = [int]$categoryCount
    Write-Host "Categories: $count" -ForegroundColor $(if ($count -eq 0) { "Red" } elseif ($count -lt 30) { "Yellow" } else { "Green" })
    
    if ($count -eq 0) {
        Write-Host "❌ Categories table is EMPTY!" -ForegroundColor Red
    } elseif ($count -lt 30) {
        Write-Host "⚠️  Only $count categories (expected 30+)" -ForegroundColor Yellow
    } else {
        Write-Host "✅ Categories properly seeded" -ForegroundColor Green
    }
} else {
    Write-Host "❌ Error checking categories: $categoryCount" -ForegroundColor Red
}
Write-Host ""

# 3. Sample categories
Write-Host "3. Sample Categories:" -ForegroundColor Yellow
ssh $server "docker exec skillgap-db psql -U skillgap -d skillgap -c 'SELECT name FROM \"Category\" LIMIT 10;'"
Write-Host ""

# 4. API logs (errors only)
Write-Host "4. Recent API Errors:" -ForegroundColor Yellow
ssh $server "docker logs skillgap-api --tail 200 2>&1 | grep -i 'error' | tail -10"
Write-Host ""

# 5. Test API endpoint
Write-Host "5. Testing API Endpoint:" -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "https://api.skillgap.co/api/v1/categories/subcategories" -Method GET -ErrorAction Stop
    Write-Host "✅ API Status: $($response.StatusCode)" -ForegroundColor Green
} catch {
    $statusCode = $_.Exception.Response.StatusCode.Value__
    Write-Host "❌ API Status: $statusCode" -ForegroundColor Red
}
Write-Host ""

# Summary
Write-Host "=================================================="
Write-Host "📋 NEXT STEPS" -ForegroundColor Yellow
Write-Host "=================================================="

if ($categoryCount -eq "0" -or $categoryCount -eq 0) {
    Write-Host ""
    Write-Host "🔴 ACTION REQUIRED: Run seed script" -ForegroundColor Red
    Write-Host ""
    Write-Host "Copy and paste this command:" -ForegroundColor Yellow
    Write-Host ""
    Write-Host 'ssh root@68.183.17.223 "docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts"' -ForegroundColor Green
    Write-Host ""
} else {
    Write-Host "✅ Categories are seeded" -ForegroundColor Green
    Write-Host "Check API logs above for other issues" -ForegroundColor Gray
}

Write-Host "=================================================="
