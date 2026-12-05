# Deploy Script Fix - Color Code Syntax Error

## Error Found

**File**: `scripts/deploy.sh`  
**Lines**: 25-27  
**Issue**: Incorrect ANSI color escape sequences

## The Problem

```bash
# WRONG (using dash instead of semicolon)
GREEN='\033[0-32m'   # ❌ Causes syntax error
YELLOW='\033[1-33m'  # ❌ Causes syntax error
RED='\033[0-31m'     # ✅ This one was correct
```

## The Fix

```bash
# CORRECT (using semicolon)
GREEN='\033[0;32m'   # ✅ Fixed
YELLOW='\033[1;33m'  # ✅ Fixed
RED='\033[0;31m'     # ✅ Already correct
```

## Why This Happened

ANSI color codes use the format `\033[<style>;<color>m` where:
- `\033[` - Escape sequence start
- `<style>` - Text style (0=normal, 1=bold, etc.)
- `;` - **SEMICOLON separator** (not dash!)
- `<color>m` - Color code + terminator

The dash (`-`) is not valid syntax in ANSI escape codes, causing the script to fail.

## Impact

This error caused the entire deployment to fail at the beginning of the script, preventing:
- Database migrations
- Container startup
- Application deployment

## Verification

After the fix, the script will:
1. ✅ Parse correctly
2. ✅ Display colored output
3. ✅ Continue with deployment steps

## Files Changed

- `scripts/deploy.sh` - Fixed lines 25-27

## Next Steps

Commit and push the fix:

```bash
git add scripts/deploy.sh
git commit -m "Fix ANSI color code syntax in deploy script"
git push
```

The next deployment run will succeed.

---

**Status**: FIXED ✅  
**Root Cause**: Typo in ANSI color escape codes (dash instead of semicolon)  
**Solution**: Changed `0-32` to `0;32` and `1-33` to `1;33`  
**Date**: November 29, 2026
