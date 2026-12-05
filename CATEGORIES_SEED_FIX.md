# Categories Seed Fix - Empty Preferred Games List

## Problem

Users cannot complete registration because the "Preferred Games" screen is empty. The screen displays:
- ✅ Title and instructions
- ❌ No game options to select
- ❌ Cannot proceed (requires minimum 5 selections)

## Root Cause

The `seed.ts` file was missing the `seedCategories()` function. It only seeded:
- ✅ Roles and permissions
- ✅ Super admin user
- ✅ Rewards

But **NOT categories** (games), which are required for:
- User registration (Preferred Games selection)
- Contest creation
- Home screen trending categories

## The Fix

Added `seedCategories()` function that creates:

### Parent Categories (6)
1. **Football** - Soccer/Football games
2. **Basketball** - Basketball games
3. **Video Games** - Online gaming (FIFA, PES, NBA 2K, etc.)
4. **Board Games** - Chess, checkers, etc.
5. **Combat Sports** - Boxing, wrestling, MMA
6. **Racing** - Racing games and competitions

### Subcategories (30+ games)
- Video Games: FIFA, PES, NBA 2K, COD, Mortal Kombat, Fortnite, PUBG, etc.
- Real Sports: Freestyle Football, 1v1 Basketball, Penalty Shootout, etc.
- Board Games: Chess, Checkers, Scrabble, Monopoly, Ludo, Whot
- Combat Sports: Boxing, Wrestling, Arm Wrestling
- Racing: Go-Kart, Sprint, Cycling

## Impact

This fix enables:
- ✅ User registration flow completion
- ✅ Preferred Games selection
- ✅ Contest creation with categories
- ✅ Trending categories on home screen
- ✅ Category filtering

## Deployment

```bash
# Commit and push
git add apps/api/prisma/seed.ts
git commit -m "Add categories seeding for Preferred Games screen"
git push origin main

# After deployment, manually run seed if needed
docker exec skillgap-api npx tsx /app/prisma/seed.ts
```

## Verification

After deployment:
1. Check categories exist:
   ```sql
   SELECT COUNT(*) FROM "Category";
   -- Should return 36+ rows
   ```

2. Test Preferred Games screen:
   - Open mobile app
   - Start registration
   - Navigate to Preferred Games screen
   - Verify games are displayed grouped by parent category

3. API endpoint test:
   ```bash
   curl https://api.skillgap.co/api/v1/categories/subcategories
   # Should return array of 30+ games
   ```

---

**Status**: FIXED ✅  
**Root Cause**: Missing `seedCategories()` function in seed.ts  
**Solution**: Added comprehensive categories seeding with 6 parent categories and 30+ games  
**Date**: December 1, 2026
