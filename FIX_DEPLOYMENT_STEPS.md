# Steps to Fix Deployment - Missing @bachs/sdk Package

## Problem
The `@bachs/sdk` package was added to `package.json` but `pnpm-lock.yaml` is not updated.

GitHub Actions uses `--frozen-lockfile` which requires the lockfile to match package.json exactly.

## Solution: Update Lockfile Locally, Then Push

### Step 1: Update the Lockfile Locally

Run this on your local machine (NOT in GitHub Actions):

```bash
cd updated-repo

# Install with --no-frozen-lockfile to update the lockfile
pnpm install --no-frozen-lockfile

# This will:
# - Download @bachs/sdk@1.0.0
# - Update pnpm-lock.yaml with the new package
# - Install all dependencies
```

### Step 2: Verify the Changes

```bash
# Check that @bachs/sdk was added
git status

# You should see:
# modified:   package.json
# modified:   pnpm-lock.yaml
```

### Step 3: Commit Both Files

```bash
git add package.json pnpm-lock.yaml

git commit -m "Add @bachs/sdk dependency for Bachs payment gateway"
```

### Step 4: Push to GitHub

```bash
git push origin main
# or whatever branch you're on
```

### Step 5: GitHub Actions Will Now Succeed

Once pushed, GitHub Actions will:
1. ✅ Use the updated `pnpm-lock.yaml`
2. ✅ Run `pnpm install --frozen-lockfile` successfully
3. ✅ TypeScript will find `@bachs/sdk` module
4. ✅ Build will complete
5. ✅ Docker image will be created

---

## Alternative: Update Dockerfile (Not Recommended for CI)

If you want to build WITHOUT updating the lockfile first (not recommended):

```dockerfile
# Change this line in Dockerfile.api
RUN pnpm install --no-frozen-lockfile
```

**Why this is not ideal:**
- CI builds should be deterministic
- Lockfile should be version controlled
- Each build might get different versions
- Better to commit the lockfile first

---

## What Changed

### package.json
```json
{
  "dependencies": {
    "@bachs/sdk": "^1.0.0",
    // ... other dependencies
  }
}
```

### Files That Import @bachs/sdk

1. `apps/api/src/modules/payments/bachs.service.ts`
2. `apps/api/src/modules/payments/gateways/bachs.gateway.ts`
3. `apps/api/src/modules/system-settings/system-settings.service.ts`

---

## Expected Build Output (After Fix)

```
#13 [deps 2/2] RUN pnpm install --frozen-lockfile
#13 1.173 Packages: +2218  (was +2217)
#13 12.93 + @bachs/sdk 1.0.0
#13 DONE

#19 [build 6/6] RUN npx nx build api --skip-nx-cache
#19 11.01 ✓ Successfully built @skillgap/api
#19 DONE
```

---

## If You're in GitHub Actions Right Now

You have two options:

### Option A: Cancel the build, update locally, push

1. Cancel the current GitHub Actions run
2. Run `pnpm install --no-frozen-lockfile` locally
3. Commit `pnpm-lock.yaml`
4. Push
5. New build will work

### Option B: Temporarily allow non-frozen lockfile

1. Update `Dockerfile.api` to use `--no-frozen-lockfile`
2. Push that change
3. Build will succeed
4. Then update lockfile locally and revert Dockerfile change

**Recommend Option A** - It's cleaner and maintains CI best practices.

---

## Summary

**Root Cause**: Added `@bachs/sdk` to package.json but didn't update pnpm-lock.yaml

**Fix**: Run `pnpm install --no-frozen-lockfile` locally and commit the updated lockfile

**After Fix**: All builds will succeed with the proper lockfile in place

---

**Status**: Ready to fix ✅  
**Next Action**: Run `pnpm install --no-frozen-lockfile` on your local machine  
**Then**: Commit and push both package.json and pnpm-lock.yaml
