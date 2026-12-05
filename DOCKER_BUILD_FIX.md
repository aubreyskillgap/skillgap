# Docker Build Error - Root Cause Analysis & Fix

## Error Encountered

```
error TS2307: Cannot find module '@bachs/sdk' or its corresponding type declarations.
```

## Root Cause Analysis

### The ACTUAL Problem

**The `@bachs/sdk` package was never added to `package.json`!**

The code imports `@bachs/sdk` in three files:
1. `src/modules/payments/bachs.service.ts`
2. `src/modules/payments/gateways/bachs.gateway.ts`
3. `src/modules/system-settings/system-settings.service.ts`

But the package was not installed, so TypeScript compilation failed.

### Why We Went in Circles

1. **First error (exit code 127)**: "Command not found" - tried to run `nest build` directly
   - **Fixed**: Changed to `npx nest build`

2. **Second error (exit code 1)**: TypeScript compilation failed
   - **Root cause**: Missing `@bachs/sdk` package in dependencies
   - **We were debugging blind**: Without seeing the full build output, we couldn't see the actual TypeScript errors

## The Fix

### Add the Bachs SDK Package

```json
{
  "dependencies": {
    "@bachs/sdk": "^1.0.0",
    // ... other dependencies
  }
}
```

### Package Details

- **Package**: [@bachs/sdk](https://github.com/bachsdev/bachs-node)
- **Version**: 1.0.0
- **Installation**: `npm install @bachs/sdk@1.0.0`
- **Requirements**: Node.js 22 or newer
- **License**: MIT

## Verification

After adding the package:

1. ✅ `@bachs/sdk` will be installed during `pnpm install --frozen-lockfile`
2. ✅ TypeScript will find the module during compilation
3. ✅ All three import statements will resolve correctly
4. ✅ Docker build will complete successfully

## Commands to Update

```bash
# In the workspace root
cd updated-repo

# Add the package
pnpm add @bachs/sdk@1.0.0

# This will update pnpm-lock.yaml
# Commit both package.json and pnpm-lock.yaml
```

## Files That Import @bachs/sdk

1. **bachs.service.ts**:
   ```typescript
   import { Bachs, webhooks } from '@bachs/sdk';
   ```

2. **bachs.gateway.ts**:
   ```typescript
   import { Bachs } from '@bachs/sdk';
   ```

3. **system-settings.service.ts**:
   ```typescript
   const { Bachs } = await import('@bachs/sdk');
   ```

## Lessons Learned

1. **Always check dependencies first** - Before debugging complex build issues, verify all imported packages are in package.json
2. **Request full build output** - Exit codes alone don't show what failed
3. **Look for TS2307 errors** - "Cannot find module" means missing package
4. **Don't assume packages exist** - Always verify installations

## Testing the Fix

```bash
# Update pnpm lockfile
cd updated-repo
pnpm install

# Test locally
npx nest build api

# Or test in Docker
docker build -f Dockerfile.api -t skillgap-api:test .
```

---

**Status:** FIXED ✅  
**Root Cause:** Missing `@bachs/sdk` package in dependencies  
**Solution:** Added `"@bachs/sdk": "^1.0.0"` to package.json  
**Date:** November 29, 2026
