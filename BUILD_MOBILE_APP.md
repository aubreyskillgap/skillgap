# 📱 Build New Mobile App with Withdrawal Fix

## 🎯 Why This Is Needed

The production mobile app is running **v1.1.0** which doesn't include:
- Account name input field
- Proper handling of unsupported account resolution
- Updated withdrawal submission logic

The backend is updated, but users can't enter account names manually because the UI doesn't have the input field.

---

## 🚀 Build & Deploy New APK

### Step 1: Update Version Number

**File:** `updated-repo/apps/mobile/app.json`

```json
{
  "expo": {
    "version": "1.2.0",  // Change from 1.1.0 to 1.2.0
    "android": {
      "versionCode": 3  // Increment from 2 to 3
    }
  }
}
```

### Step 2: Build APK

```bash
cd updated-repo/apps/mobile

# Install dependencies if needed
pnpm install

# Build APK for production
npx eas build --platform android --profile production

# Or if using Expo build service
expo build:android
```

**Alternative: Local Build**

```bash
cd updated-repo/apps/mobile

# Generate Android project
npx expo prebuild --platform android

# Build APK
cd android
./gradlew assembleRelease

# APK will be in: android/app/build/outputs/apk/release/app-release.apk
```

### Step 3: Upload to Server

```bash
# Upload to your server
scp android/app/build/outputs/apk/release/app-release.apk root@srv1328284:/var/www/skillgap/downloads/app-v1.2.0.apk

# Update the latest link
ssh root@srv1328284 "cd /var/www/skillgap/downloads && ln -sf app-v1.2.0.apk app-latest.apk"
```

### Step 4: Test New APK

Download and install:
```
https://skillgap.co/downloads/app-v1.2.0.apk
```

Or update the existing link to point to new version.

---

## ⚡ Quick Alternative: Deploy Backend Changes Only First

If building the mobile app takes too long, we can make a **temporary backend-only fix** that works with the old mobile app:

### Temporary Fix Option

Update the backend to **accept empty account names** when resolution is unsupported, and use a placeholder:

**File:** `apps/api/src/modules/payments/payments.service.ts`

Around line 700+ in `initiateWithdrawal`:

```typescript
// Before calling gateway.createPayout:
let accountNameToUse = dto.accountName || accountName;

// If name is empty and we know resolution was skipped, use account number as placeholder
if (!accountNameToUse || accountNameToUse.trim() === '') {
  this.logger.warn(
    `Account name not provided. Resolution may have been unsupported. ` +
    `Using account number as placeholder for payout attempt.`
  );
  accountNameToUse = `Account ${dto.accountNumber}`;
}

// Then use accountNameToUse in the payout call
```

This way:
- Old mobile app can still attempt withdrawals
- Backend uses a placeholder name
- Bachs might accept or reject based on their validation
- Users can still test the flow

**But this is NOT recommended** because:
- Bachs might reject payouts with wrong account names
- Could cause failed payouts
- Users won't know why it failed

---

## 🎯 Recommended Approach

### Option 1: Full Fix (Best)
1. **Commit all changes** (backend + mobile)
2. **Build new mobile APK** with updated UI
3. **Deploy backend** via Docker
4. **Deploy new APK** to download server
5. **Users update app** and test withdrawals

**Time:** 1-2 hours (depending on build speed)

### Option 2: Backend-Only Temporary (Quick Test)
1. **Add placeholder name logic** to backend
2. **Deploy backend** via Docker
3. **Test with old mobile app** immediately
4. **Build new mobile app** later

**Time:** 10 minutes for backend, then build mobile later

### Option 3: Use Test Build Service
1. **Use Expo Go** or test build for immediate testing
2. Share test link with testers
3. Build production APK later

**Time:** 20 minutes for test build

---

## 📋 Files That Changed (Mobile)

These need to be in the new APK:

```
✅ apps/mobile/app/(tabs)/components/wallet/withdraw.tsx
   - Added account name input field
   - Updated resolution handling
   - Updated form schema

✅ apps/mobile/services/transaction.ts
   - Added debug logging
```

---

## 🔧 Build Commands Reference

### Using EAS Build (Recommended)

```bash
# Install EAS CLI globally
npm install -g eas-cli

# Login to Expo
eas login

# Configure build
cd updated-repo/apps/mobile
eas build:configure

# Build for Android
eas build --platform android --profile production

# Download APK when ready
eas build:download --platform android
```

### Using Expo CLI (Legacy)

```bash
cd updated-repo/apps/mobile

# Build APK
expo build:android -t apk

# Monitor build
expo build:status

# Download when complete
expo fetch:android
```

### Local Build (No Expo Account Needed)

```bash
cd updated-repo/apps/mobile

# Generate native project
npx expo prebuild --clean

# Build APK
cd android
chmod +x gradlew
./gradlew assembleRelease

# APK location:
# android/app/build/outputs/apk/release/app-release.apk
```

---

## ✅ After Building

1. **Upload new APK** to server
2. **Update download link** on website/app
3. **Notify users** to update
4. **Test withdrawal** with new app
5. **Share logs** to verify full flow works

---

## 🎯 Immediate Next Steps

**Choose one:**

### A. Quick Test (Backend Only)
1. I'll add placeholder name logic to backend
2. Deploy backend changes
3. Test with old mobile app v1.1.0
4. Build new app after confirming backend works

### B. Full Fix (Recommended)
1. Build new mobile APK now (v1.2.0)
2. Deploy both backend and new APK
3. Test with new app
4. Everything works together

**Which approach do you prefer?**

I can implement either immediately!
