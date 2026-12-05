# SkillGap Mobile App - Testing Status & Action Plan

## 📊 Current Status

### ✅ Fixes Implemented (Ready to Deploy)

1. **Categories Seeding** ✅
   - Added `seedCategories()` function to seed.ts
   - 6 parent categories (Football, Basketball, Video Games, Board Games, Combat Sports, Racing)
   - 30+ subcategories/games (FIFA, Chess, NBA 2K, etc.)
   - **Impact**: Fixes empty "Preferred Games" screen

2. **Auth Page Auto-Logout Bug** ✅
   - Fixed API 401 interceptor in `services/api.ts`
   - Prevents logout when on register/password reset pages
   - **Impact**: Users can now register and reset passwords without being redirected

3. **Bachs Payment Gateway** ✅
   - Fully integrated and deployed
   - API working correctly

---

## 🔧 Testing Tools Status

### Mobile MCP
- **Status**: ✅ Installed and activated
- **Issue**: No local devices available (need Android emulator or iOS simulator running)
- **Options**:
  - Start Android Studio emulator
  - Start iOS simulator (Mac only)
  - Use Mobile Next Cloud remote devices

### Postman MCP
- **Status**: ✅ Installed and activated  
- **Ready for**: API endpoint testing

---

## 🎯 What Needs Testing

### Critical Issues to Verify

| Issue | Test Required | Expected Result |
|-------|--------------|-----------------|
| Empty Preferred Games | Open register flow, check games list | Shows 30+ games grouped by category |
| Auto-redirect on register | Open sign-up page, wait 5 seconds | Page stays open, no redirect |
| Auto-redirect on password reset | Open forgot password, wait 5 seconds | Page stays open, no redirect |
| Login works | Enter credentials, tap login | Successful login to main app |
| Registration works | Complete full sign-up flow | Account created, redirected to main app |

---

## 📝 Manual Testing Instructions

### Test 1: Verify Categories Are Seeded

**API Test:**
```bash
curl https://api.skillgap.co/api/v1/categories/subcategories
```

**Expected Response:**
```json
[
  {
    "id": "...",
    "name": "FIFA",
    "parent": {
      "name": "Video Games"
    }
  },
  {
    "id": "...",
    "name": "Chess",
    "parent": {
      "name": "Board Games"
    }
  },
  // ... 30+ more games
]
```

**If Empty:** Database seed hasn't run. SSH to server and run:
```bash
docker exec skillgap-api npx tsx /app/prisma/seed.ts
```

---

### Test 2: Registration Flow

1. **Open App**
2. **Tap "Sign Up"**
3. **Wait 5 seconds** ⚠️ This is where the bug occurred
4. **Expected**: Page stays open
5. **If redirected**: The fix wasn't deployed yet
6. **Fill in registration form**:
   - First name: Test
   - Last name: User
   - Email: test@example.com
   - Username: testuser123
   - Phone: +2348012345678
   - Password: Test123!
7. **Tap "Create Account"**
8. **Expected**: Navigate to PIN creation screen
9. **Create PIN**: Enter 1234 twice
10. **Expected**: Navigate to Preferred Games screen
11. **Expected**: See games grouped by category (Football, Video Games, Board Games, etc.)
12. **Select 5+ games** (FIFA, Chess, NBA 2K, PES, Ludo)
13. **Tap "Confirm"**
14. **Expected**: Navigate to main app home screen

---

### Test 3: Login Flow

1. **Open App**
2. **Tap "Login"**
3. **Enter credentials**:
   - Email/Username: mail@skillgap.co
   - Password: Password.1 (or your test password)
4. **Tap "Login"**
5. **Expected**: Navigate to main app

---

### Test 4: Password Reset Flow

1. **Open App**
2. **Tap "Forgot Password"**
3. **Wait 5 seconds** ⚠️ This is where the bug occurred
4. **Expected**: Page stays open
5. **If redirected**: The fix wasn't deployed yet
6. **Enter email**: test@example.com
7. **Tap "Continue"**
8. **Expected**: Navigate to verification code screen
9. **Enter verification code**
10. **Expected**: Navigate to new password screen
11. **Enter new password**
12. **Expected**: Password reset successful

---

## 🚀 Deployment Checklist

### Before Testing

- [ ] **Commit fixes to Git**
  ```bash
  cd updated-repo
  git add apps/api/prisma/seed.ts
  git add apps/mobile/services/api.ts
  git add AUTH_REDIRECT_FIX.md
  git add CATEGORIES_SEED_FIX.md
  git commit -m "Fix: add categories seeding and prevent auth page auto-logout"
  git push origin main
  ```

- [ ] **Wait for GitHub Actions CI/CD** (~5-10 minutes)
  - Monitor at: https://github.com/aubreyskillgap/skillgap/actions
  - Wait for green checkmark

- [ ] **Verify deployment succeeded**
  ```bash
  # SSH to server
  ssh user@server
  
  # Check API logs
  docker logs skillgap-api --tail=50
  
  # Look for:
  # ✅ "🎮 Seeding categories..."
  # ✅ "✨ Created parent category: Football"
  # ✅ "✨ Created subcategory: FIFA (under Video Games)"
  ```

### After Deployment

- [ ] **Test API endpoint**
  ```bash
  curl https://api.skillgap.co/api/v1/categories/subcategories
  ```
  Should return 30+ games

- [ ] **Test mobile app flows** (use instructions above)
  - [ ] Registration
  - [ ] Login
  - [ ] Password reset
  - [ ] Preferred Games selection

---

## 🐛 If Tests Fail

### Preferred Games Still Empty

**Diagnosis:**
```bash
# SSH to server
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"
```

**If count is 0:**
```bash
# Manually run seed
docker exec skillgap-api npx tsx /app/prisma/seed.ts

# Check logs
docker exec skillgap-api npx tsx /app/prisma/seed.ts 2>&1 | grep -i category
```

### Still Getting Redirected on Register/Password Reset

**Diagnosis:**
```bash
# Check if the fix is deployed
docker exec skillgap-api cat /app/services/api.js | grep -A5 "isAuthPage"
```

**If not found:**
- Fix wasn't deployed yet
- Wait for GitHub Actions to complete
- Or manually rebuild Docker image

### Login Not Working

**Check:**
1. API is running: `docker ps | grep skillgap-api`
2. Database is accessible: `docker exec skillgap-db pg_isready`
3. API logs: `docker logs skillgap-api --tail=100`

---

## 📱 Testing with Mobile Devices

### Option 1: Local Emulator/Simulator

**Android:**
```bash
# List available emulators
emulator -list-avds

# Start emulator
emulator -avd Pixel_7_API_34
```

**iOS (Mac only):**
```bash
# List simulators
xcrun simctl list devices

# Boot simulator
xcrun simctl boot "iPhone 15"
```

Then Mobile MCP can connect and test!

### Option 2: Real Device

**Android:**
1. Enable USB Debugging
2. Connect via USB
3. Run: `adb devices`
4. Mobile MCP will detect it

**iOS:**
1. Connect via USB
2. Trust computer
3. Mobile MCP will detect it

### Option 3: Mobile Next Cloud

Use remote real devices (has free tier):
```
Tell me: "log in to mobile next cloud and show available devices"
```

---

## ✅ Success Criteria

All of these should work:
- ✅ Registration flow completes without redirects
- ✅ Preferred Games screen shows 30+ games
- ✅ User can select 5+ games and continue
- ✅ Login works with existing credentials
- ✅ Password reset flow completes without redirects

---

## 📞 Support

If issues persist:
1. Check GitHub Actions logs
2. Check Docker container logs
3. Verify database has categories
4. Ensure mobile app is using latest API base URL

---

**Last Updated**: December 1, 2026  
**Status**: Fixes ready, awaiting deployment and testing
