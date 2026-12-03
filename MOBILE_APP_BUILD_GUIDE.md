# Mobile App Build & Deployment Guide

## Overview

This guide covers building and deploying the Skillgap mobile app (v1.1.1) with the new account name input feature for withdrawals.

## What Changed in v1.1.1

- ✅ Added manual account name input field when bank account resolution is unsupported
- ✅ Improved withdrawal flow to handle Bachs account resolution gracefully
- ✅ Users can now proceed with withdrawals even when automatic account verification fails

## Prerequisites

1. **EAS CLI installed globally:**
   ```bash
   npm install -g eas-cli
   ```

2. **Logged into Expo account:**
   ```bash
   eas login
   ```

3. **Project configured:** Already done (see `eas.json`)

## Build Commands

### For Testing (APK - faster, for internal distribution)

```bash
cd apps/mobile

# Android preview build (APK for testing)
eas build --platform android --profile preview

# This will:
# - Auto-increment build number
# - Create an APK file
# - Provide download link when complete (~10-20 minutes)
```

### For Production (App Bundle - for Google Play Store)

```bash
cd apps/mobile

# Android production build (AAB for Play Store)
eas build --platform android --profile production

# iOS production build (for App Store)
eas build --platform ios --profile production
```

## Deployment Options

### Option 1: Internal Testing (Quickest - Recommended First)

**Best for:** Immediate testing without app store review delays

1. **Build preview APK:**
   ```bash
   cd apps/mobile
   eas build --platform android --profile preview
   ```

2. **Wait for build to complete** (~10-20 minutes)

3. **Download APK** from the EAS build page or CLI output link

4. **Share APK link** with testers directly (via WhatsApp, email, etc.)

5. **Testers install:** 
   - Download APK on Android device
   - Enable "Install from unknown sources" in settings
   - Install and test withdrawal flow

**Advantages:**
- ✅ No app store review (immediate)
- ✅ Direct distribution to testers
- ✅ Can iterate quickly

**Limitations:**
- ⚠️ Requires manual installation (not from Play Store)
- ⚠️ Users need to trust unknown source
- ⚠️ Not suitable for wide public release

### Option 2: Google Play Store (Full Production)

**Best for:** Public release to all users

1. **Build production bundle:**
   ```bash
   cd apps/mobile
   eas build --platform android --profile production
   ```

2. **Wait for build** (~15-30 minutes)

3. **Submit to Play Store:**
   ```bash
   eas submit --platform android --profile production
   ```
   
   Or manually upload the `.aab` file to Google Play Console

4. **Wait for review** (typically 1-3 days)

5. **Release when approved**

**Advantages:**
- ✅ Professional distribution
- ✅ Automatic updates for users
- ✅ Trusted installation source

**Limitations:**
- ⚠️ Review time (1-3 days)
- ⚠️ Requires Play Console access

### Option 3: iOS App Store

**Best for:** iOS users (if applicable)

1. **Build for iOS:**
   ```bash
   cd apps/mobile
   eas build --platform ios --profile production
   ```

2. **Submit to App Store:**
   ```bash
   eas submit --platform ios --profile production
   ```

3. **Wait for review** (typically 1-3 days)

4. **Release when approved**

**Note:** Requires:
- Apple Developer account ($99/year)
- App Store Connect access
- Valid signing certificates

## Verification After Deployment

### Test the Withdrawal Flow

1. **Open the app** (v1.1.1)

2. **Navigate to Wallet → Withdraw**

3. **Select a bank that doesn't support resolution** (e.g., Lotus Bank - code 305)

4. **Enter account number** (e.g., 8155790849)

5. **Verify:**
   - ✅ You see "Account verification not available for this bank" message
   - ✅ An "Account Name" input field appears
   - ✅ You can manually enter the account holder's name
   - ✅ You can proceed to preview and confirm withdrawal

6. **Complete withdrawal** and check server logs:
   ```bash
   docker logs -f 510924dba834_skillgap-api --tail 50
   ```

7. **Expected logs:**
   ```
   🔍 Attempting Bachs account resolution
   🔍 Bachs account resolution API error (404 expected)
   🔍 WITHDRAWAL DEBUG #1 - Request received
   🔍 WITHDRAWAL - Using provided account name
   🔍 BACHS PAYOUT DEBUG #1-7 (payout attempt)
   ```

## Current Status

- ✅ Backend code updated and deployed (Bachs account resolution handling)
- ✅ Mobile UI code updated (account name input field added)
- ✅ Version bumped to 1.1.1
- ⏳ **Next:** Build and deploy mobile app

## Recommended Next Steps

1. **Build preview APK** for quick testing:
   ```bash
   cd apps/mobile
   eas build --platform android --profile preview
   ```

2. **Test with real withdrawal** using the logs monitoring

3. **If successful**, build production version:
   ```bash
   eas build --platform android --profile production
   ```

4. **Submit to Play Store** or distribute directly

## Troubleshooting

### Build Fails

- **Check EAS login:** `eas whoami`
- **Check project ID:** Verify `projectId` in `app.json` matches your Expo project
- **Check credentials:** `eas credentials` to manage signing credentials

### App Crashes After Install

- **Check logs:** `eas build:logs` or device logs
- **Verify API endpoint:** Ensure mobile app points to correct backend URL
- **Check permissions:** Camera, storage, notifications in `app.json`

### Withdrawal Still Fails

- **Check API version:** Ensure backend is deployed with account resolution fixes
- **Check mobile app version:** Open app, check version number (should be 1.1.1)
- **Check server logs:** Monitor `docker logs` for detailed error messages

## Alternative: GitHub Actions for Mobile

If you want to automate mobile builds in GitHub Actions (optional):

1. Add EAS secrets to GitHub repository
2. Create `.github/workflows/mobile-build.yml`
3. Trigger builds on mobile code changes

**However:** This is optional and can be done later. Manual EAS builds are simpler and more common for mobile apps.

## Questions?

- **How long does a build take?** 10-30 minutes depending on platform and queue
- **Can I build both platforms at once?** Yes: `eas build --platform all`
- **Where do I find my builds?** https://expo.dev/accounts/[your-account]/projects/skillgap/builds
- **How do I check build status?** `eas build:list` or visit the Expo dashboard

## Summary

**Immediate Action Required:**

```bash
# 1. Navigate to mobile app directory
cd updated-repo/apps/mobile

# 2. Build preview for testing
eas build --platform android --profile preview

# 3. Wait for completion and test
# Download APK and test withdrawal with Lotus Bank (code 305)

# 4. If successful, build production
eas build --platform android --profile production

# 5. Submit to Play Store
eas submit --platform android --profile production
```

The mobile app UI is ready, the backend is ready. All that's left is to build and deploy! 🚀
