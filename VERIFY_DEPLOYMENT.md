# Deployment Verification Guide

## Deployment Status from Logs

Based on the GitHub Actions CD workflow logs (run #47, Dec 2, 2026):

✅ **Deployment completed successfully** - took 2m 35s

### What Was Deployed:
- Commit: `ca986c6` - "feat(payments): complete Bachs payment gateway integration V8"
- Docker images pulled and extracted
- Deploy script executed on production server

---

## Critical Tests to Run NOW

### 1. Test Categories API (Empty "Preferred Games" Bug)

**Method 1: Using Browser**
Open this URL in your browser:
```
https://api.skillgap.co/api/v1/categories/subcategories
```

**Expected Result:**
```json
{
  "success": true,
  "data": [
    {
      "id": "...",
      "name": "FIFA",
      "parentId": "...",
      "parent": {"id": "...", "name": "Football"}
    },
    // ... more categories (should have 30+)
  ]
}
```

**Method 2: Using PowerShell**
```powershell
Invoke-RestMethod -Uri "https://api.skillgap.co/api/v1/categories/subcategories" -Method GET
```

**Method 3: Using curl (if installed)**
```bash
curl https://api.skillgap.co/api/v1/categories/subcategories
```

**What to Check:**
- ✅ Status 200 OK
- ✅ `data` array is NOT empty
- ✅ Should contain categories like: FIFA, PES, NBA 2K, Call of Duty, Fortnite, Chess, Checkers, etc.
- ❌ If empty array: Need to run seed script manually

---

### 2. Test Registration Flow (401 Auto-Logout Bug)

**Test on Mobile App:**
1. Open SkillGap mobile app
2. Navigate to "Sign Up" / Registration
3. Fill in registration details
4. **Watch for auto-redirect bug:**
   - ❌ OLD BEHAVIOR: Page redirects back to login within 2-3 seconds
   - ✅ NEW BEHAVIOR: Stays on registration page, no redirect
5. Continue to "Preferred Games" selection
6. **Check if games display:**
   - ❌ OLD BEHAVIOR: Empty list, no games to select
   - ✅ NEW BEHAVIOR: Shows list of games (FIFA, COD, etc.)

**Test Password Reset Flow:**
1. Open "Forgot Password" page
2. Enter email
3. **Watch for auto-redirect bug:**
   - ❌ OLD BEHAVIOR: Redirects to login page automatically
   - ✅ NEW BEHAVIOR: Stays on password reset page

---

### 3. Check if Seed Script Ran

**SSH into production server:**
```bash
# Count categories in database
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"

# View sample categories
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT id, name, \"parentId\" FROM \"Category\" LIMIT 15;"

# Check parent categories
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT id, name FROM \"Category\" WHERE \"parentId\" IS NULL;"
```

**Expected Result:**
- **Parent categories (6):** Football, Basketball, Video Games, Board Games, Combat Sports, Racing
- **Subcategories (30+):** FIFA, PES, NBA 2K, etc.

**If categories are empty:**
```bash
# Run seed script manually
docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts

# Verify seeding worked
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"
```

---

### 4. Check Deployment Logs on Server

```bash
# View API container logs
docker logs skillgap-api --tail 100

# Check for errors
docker logs skillgap-api --tail 500 | grep -i error

# Check if seed ran during deployment
docker logs skillgap-api | grep -i "seed"

# Check container status
docker ps | grep skillgap
```

---

## Quick Verification Commands

### Copy-Paste This Block (SSH Access Required):

```bash
#!/bin/bash
echo "=== SkillGap Deployment Verification ==="
echo ""
echo "1. Container Status:"
docker ps --filter name=skillgap --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo ""
echo "2. Categories Count:"
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) as category_count FROM \"Category\";"
echo ""
echo "3. Sample Categories:"
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT name FROM \"Category\" WHERE \"parentId\" IS NOT NULL LIMIT 10;"
echo ""
echo "4. Latest API Logs:"
docker logs skillgap-api --tail 20
echo ""
echo "5. Test Categories Endpoint:"
curl -s https://api.skillgap.co/api/v1/categories/subcategories | head -c 500
echo ""
echo "=== Verification Complete ==="
```

---

## Expected Outcomes

### ✅ All Fixes Deployed Successfully:
- Categories endpoint returns 30+ game categories
- Registration page does NOT auto-redirect to login
- Password reset page does NOT auto-redirect to login
- "Preferred Games" page shows list of games
- Users can complete full registration flow

### ❌ If Categories Still Empty:
1. SSH into server
2. Run: `docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts`
3. Verify: `docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"`
4. Test API again: `https://api.skillgap.co/api/v1/categories/subcategories`

### ❌ If Auto-Redirect Still Happening:
1. Check if mobile app code was updated (we fixed `apps/mobile/services/api.ts`)
2. The API fix is backend, the auto-redirect fix is **in the mobile app**
3. Mobile app needs to be rebuilt and redistributed to users
4. Check git commit history: `git log --oneline | head -5`
5. Verify the `isAuthPage` check exists in `apps/mobile/services/api.ts`

---

## Files We Fixed

### 1. Backend - Categories Seeding
**File:** `updated-repo/apps/api/prisma/seed.ts`
**Fix:** Added `seedCategories()` function with 36+ categories
**Status:** Committed to main branch (should be deployed)

### 2. Mobile App - Auto-Logout Bug
**File:** `updated-repo/apps/mobile/services/api.ts`  
**Fix:** Added `isAuthPage` check in 401 interceptor (lines 305-320)
**Status:** Committed to main branch
**Note:** Mobile app needs to be rebuilt!

---

## Mobile App Rebuild Required

⚠️ **IMPORTANT:** The auth redirect fix is in the **mobile app code**, not the API.

The mobile app must be:
1. Rebuilt with the latest code
2. Redistributed to users (App Store / Google Play)
3. Users need to update their app

**To rebuild mobile app:**
```bash
# Navigate to mobile app directory
cd apps/mobile

# Install dependencies
npm install

# Build Android
npm run build:android

# Build iOS
npm run build:ios
```

---

## Summary

| Issue | Fix Location | Deployment Status |
|-------|--------------|-------------------|
| Empty "Preferred Games" | Backend API (seed script) | ✅ Deployed via Docker |
| Auto-redirect on register | Mobile App (api.ts) | ⚠️ Needs app rebuild |
| Auto-redirect on password reset | Mobile App (api.ts) | ⚠️ Needs app rebuild |

**Next Steps:**
1. ✅ Test categories API endpoint NOW
2. ✅ Verify database has categories
3. ⚠️ Rebuild mobile app with latest code
4. ✅ Test registration flow after app update
