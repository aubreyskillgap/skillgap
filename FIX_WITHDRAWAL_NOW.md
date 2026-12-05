# 🚨 WITHDRAWAL FIX - DO THIS NOW!

## ❌ THE PROBLEM

You're running the **OLD mobile app** from the root directory (`app/`, `services/`), which calls **non-existent API endpoints**:

```
OLD APP CALLS:          BACKEND HAS:
/transactions/withdraw-resolve   ❌ → /payments/resolve-account ✅
/transactions/withdraw-initiate  ❌ → /payments/withdraw ✅
```

**Result:** Withdrawals fail silently with 404 errors that are swallowed by error handling!

---

## ✅ THE FIX

### Step 1: Stop Running the OLD App

If you have the OLD app running, stop it.

### Step 2: Run the UPDATED Mobile App

```bash
cd updated-repo
pnpm dev:mobile
```

**OR** if you're using the mobile app directly:

```bash
cd updated-repo/apps/mobile
npx expo start
```

### Step 3: Verify You're Using the Right Code

The **UPDATED app** at `updated-repo/apps/mobile/app/(tabs)/components/wallet/withdraw.tsx` has:

✅ Correct API endpoints (`/payments/resolve-account`, `/payments/withdraw`)  
✅ Correct parameter types (`bankCode` string, not `bankId` number)  
✅ Idempotency keys (prevents double withdrawals)  
✅ Fee calculation and disclosure  
✅ React Hook Form validation  
✅ TanStack Query mutations  
✅ Saved accounts support  

The **OLD app** at `app/(tabs)/components/wallet/withdraw.tsx` has:

❌ Wrong API endpoints that don't exist  
❌ Wrong parameter types  
❌ No idempotency keys  
❌ No fee disclosure  
❌ Silent error swallowing  

---

## 🔍 How to Verify You're Running the Right Code

After starting the app, attempt a withdrawal and check the **API logs**:

### ✅ CORRECT (Updated App):
```
[PaymentsService] Processing withdrawal request...
[BachsGateway] Creating Bachs payout: amount=1000.00, account=0123456789, bank=058
```

### ❌ WRONG (Old App):
```
(no withdrawal logs, only account resolution warnings)
```

---

## 📋 Additional Files to Update

If you want to keep using the root-level app structure, you need to copy these files from `updated-repo/apps/mobile/` to the root:

1. **Services:**
   ```bash
   copy updated-repo\apps\mobile\services\transaction.ts services\transaction.ts
   copy updated-repo\apps\mobile\services\api.ts services\api.ts
   ```

2. **Withdraw Component:**
   ```bash
   copy updated-repo\apps\mobile\app\(tabs)\components\wallet\withdraw.tsx app\(tabs)\components\wallet\withdraw.tsx
   ```

3. **Hooks:**
   ```bash
   mkdir hooks\api\mutations
   copy updated-repo\apps\mobile\hooks\api\mutations\useInitiateWithdrawal.ts hooks\api\mutations\
   copy updated-repo\apps\mobile\hooks\api\mutations\useResolveAccount.ts hooks\api\mutations\
   copy updated-repo\apps\mobile\hooks\api\queries\useSavedAccounts.ts hooks\api\queries\
   ```

4. **Dependencies:**
   Make sure you have these installed:
   ```bash
   npm install react-hook-form @hookform/resolvers zod
   ```

---

## 🎯 Summary

**Problem:** You're running code from two different repositories  
- **Backend:** Updated monorepo with `/payments/*` endpoints ✅
- **Mobile:** OLD standalone app with `/transactions/*` endpoints ❌

**Solution:** Run the mobile app from `updated-repo/apps/mobile/` which matches the backend!

```bash
cd updated-repo
pnpm dev:mobile
```

**After this, withdrawals will work!** 🎉

---

**Next Steps After Fix:**
1. Test withdrawal flow end-to-end
2. Verify webhooks update transaction status
3. Test saved accounts feature
4. Confirm fees are calculated correctly
