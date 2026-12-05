# Seed Script Fix - Prisma Client Path Issue

## Error Found

```
Error: Cannot find module '../src/generated/client'
Require stack:
- /app/prisma/seed.ts
```

**File**: `apps/api/prisma/seed.ts`  
**Issue**: Hardcoded import path that works in development but not in Docker production

## The Problem

### Development Structure
```
apps/api/
  prisma/
    seed.ts           <- Runs from here
  src/
    generated/
      client/         <- Imports from ../src/generated/client ✅
```

### Production Docker Structure
```
/app/
  prisma/
    seed.ts           <- Runs from here
  apps/api/src/
    generated/
      client/         <- ../src/generated/client doesn't exist! ❌
  dist/               <- Built code
```

The seed script was using:
```typescript
import { PrismaClient } from '../src/generated/client';
```

This relative path only works in development, not in the restructured Docker image.

## The Fix

Changed to a **dual-path loader** that tries both locations:

```typescript
// Try production path first (Docker)
let PrismaClient;
try {
  PrismaClient = require('/app/apps/api/src/generated/client').PrismaClient;
  console.log('✅ Loaded Prisma Client from production path');
} catch (e) {
  try {
    // Fall back to development path
    PrismaClient = require('../src/generated/client').PrismaClient;
    console.log('✅ Loaded Prisma Client from development path');
  } catch (e2) {
    console.error('❌ Failed to load Prisma Client from either path');
    throw new Error('Cannot find Prisma Client. Run `npx prisma generate` first.');
  }
}
```

Also converted ES6 imports to `require()` for consistency since we're mixing module systems.

## Why This Works

1. **In Production Docker**: Uses absolute path `/app/apps/api/src/generated/client`
2. **In Development**: Falls back to relative path `../src/generated/client`
3. **Clear Logging**: Shows which path was successfully loaded
4. **Helpful Error**: If both fail, tells you to run `prisma generate`

## Alternative Solutions Considered

### ❌ Option 1: Change Dockerfile COPY location
```dockerfile
COPY --from=build /app/apps/api/src/generated ./src/generated
```
**Rejected**: Would break other imports in the application

### ❌ Option 2: Use tsconfig paths
```json
{
  "paths": {
    "@generated/*": ["./src/generated/*"]
  }
}
```
**Rejected**: tsx doesn't always respect tsconfig paths in runtime

### ✅ Option 3: Dynamic require with fallback
**Chosen**: Works in both environments, no config changes needed

## Impact

This fix allows the database seeding step to complete successfully:

**Before**:
```
🔄 Seeding database...
Error: Cannot find module '../src/generated/client'
Process exited with status 1
```

**After**:
```
🔄 Seeding database...
✅ Loaded Prisma Client from production path
✅ Database seeded successfully
```

## Files Changed

- `apps/api/prisma/seed.ts` - Updated Prisma Client import logic

## Verification

The seed script now:
1. ✅ Works in Docker production environment
2. ✅ Works in local development
3. ✅ Provides clear feedback about which path is used
4. ✅ Gives helpful error if Prisma client is not generated

## Related

This complements the Dockerfile which copies the generated client to:
```dockerfile
COPY --from=build /app/apps/api/src/generated ./apps/api/src/generated
```

The seed script must match this production structure.

---

**Status**: FIXED ✅  
**Root Cause**: Relative import path only worked in development  
**Solution**: Dual-path loader with production path first, development fallback  
**Date**: December 1, 2026
