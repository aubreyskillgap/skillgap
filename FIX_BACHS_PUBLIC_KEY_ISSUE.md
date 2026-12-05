# Fix: Remove bachsPublicKey Column (Bachs Doesn't Use It)

## Issue

The API code expects `bachsPublicKey` column in `system_settings` table, but:
1. Bachs payment gateway doesn't use public keys (unlike Paystack)
2. The database doesn't have this column
3. This causes a P2022 error when calling `/api/v1/users/me`

## Solution

Remove `bachsPublicKey` from the Prisma schema since Bachs doesn't need it.

---

## Steps to Fix

### 1. Update Schema (Already Done)

Removed `bachsPublicKey` line from `apps/api/prisma/schema.prisma`.

### 2. Create Migration

**On your Windows machine:**

```bash
cd "d:\Work\work files\Clients\skillgap\skillgapMobile-main\skillgapMobile-main\updated-repo"
cd apps/api
npx prisma migrate dev --name remove_bachs_public_key
```

### 3. Commit and Push

```bash
cd "d:\Work\work files\Clients\skillgap\skillgapMobile-main\skillgapMobile-main\updated-repo"
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations
git commit -m "fix(schema): remove bachsPublicKey - Bachs doesn't use public keys"
git push origin main
```

### 4. Deploy on Server

**After GitHub Actions completes:**

```bash
ssh root@76.13.252.153
cd /var/www/skillgap/prod
git pull origin main
docker exec skillgap-api npx prisma migrate deploy
docker restart skillgap-api
```

### 5. Verify Fix

```bash
# Test /users/me endpoint
curl -s https://api.skillgap.co/api/v1/users/me

# Test categories endpoint
curl -s https://api.skillgap.co/api/v1/categories/subcategories

# Check logs
docker logs skillgap-api --tail 50
```

---

## Alternative Quick Fix (If Migration Fails)

If you can't create a migration locally, manually drop the column expectation by deploying existing migrations:

```bash
# On server
docker exec skillgap-api npx prisma db pull
docker exec skillgap-api npx prisma generate
docker restart skillgap-api
```

This syncs the Prisma client with the actual database schema.

---

## Summary

✅ Removed `bachsPublicKey` from schema  
⏳ Need to create migration  
⏳ Need to commit and push  
⏳ Need to deploy on server  

**Next step: Create the migration on your Windows machine!**
