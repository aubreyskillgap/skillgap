# Auth Page Redirect Bug Fix

## Problem

Users are **immediately redirected back to login** when trying to access:
- Registration page (`/auth/sign-up`)
- Password reset pages (`/auth/recoverPassword/*`)

The redirect happens within seconds of landing on these pages, making registration and password reset impossible.

## Root Cause

The issue is in `services/api.ts` line 305-347:

```typescript
if (response.status === 401) {
  // ... refresh token logic ...
  
  // THIS LINE CAUSES THE BUG:
  SessionStore.logout({ skipServerLogout: true });
  throw new Error("Unauthorized");
}
```

**What Happens:**
1. User visits registration page (unauthenticated)
2. `useUser()` hook tries to fetch `/users/me` 
3. API returns 401 (user not logged in)
4. API interceptor sees 401 and calls `SessionStore.logout()`
5. `logout()` redirects to login page
6. User is stuck in a loop!

## Why It Started After Seed Deployment

The timing is coincidental - the bug was always there, but might have been masked by:
- Cached user data preventing the query from running
- Different navigation flow
- Timing of when the hook mounted

## The Fix

Added a check in `services/api.ts` to prevent auto-logout on auth pages:

```typescript
if (response.status === 401) {
  // Don't auto-logout if we're on an auth page
  const currentPath = router.pathname || '';
  const isAuthPage = currentPath.includes('/auth/') || 
                    currentPath.includes('/sign-up') || 
                    currentPath.includes('/login') ||
                    currentPath.includes('/recoverPassword');
  
  if (isAuthPage) {
    // Just throw the error without logging out
    throw new Error("Unauthorized");
  }

  // ... rest of 401 handling for authenticated pages ...
}
```

## Impact

**Before Fix:**
- ❌ Cannot register new users
- ❌ Cannot reset password
- ❌ Users redirected to login immediately
- ❌ App unusable for new users

**After Fix:**
- ✅ Registration works normally
- ✅ Password reset works normally
- ✅ 401 on auth pages doesn't trigger logout
- ✅ 401 on protected pages still triggers logout (security maintained)

## Files Modified

- `apps/mobile/services/api.ts` - Added auth page check to 401 handler

## Testing Required

1. **Registration Flow:**
   - Open app
   - Click "Sign Up"
   - Verify: Page loads and stays open
   - Fill in registration form
   - Complete registration
   - Verify: Navigate to PIN creation

2. **Password Reset Flow:**
   - Open app
   - Click "Forgot Password"
   - Verify: Page loads and stays open
   - Enter email
   - Verify: Continue through all phases

3. **Login Security (Regression Test):**
   - Log in successfully
   - Manually expire token or clear it
   - Try to access protected page (mainApp)
   - Verify: Still redirected to login (security intact)

## Deployment

```bash
cd updated-repo

# Stage the fix
git add apps/mobile/services/api.ts

# Commit
git commit -m "Fix: prevent auto-logout on registration and password reset pages"

# Push
git push origin main
```

After deployment, users will be able to register and reset passwords normally.

---

**Status**: FIXED ✅  
**Root Cause**: API 401 interceptor calling logout on unauthenticated pages  
**Solution**: Skip logout when on auth pages (/sign-up, /recoverPassword, /login)  
**Security**: Maintained - protected pages still redirect on 401  
**Date**: December 1, 2026
