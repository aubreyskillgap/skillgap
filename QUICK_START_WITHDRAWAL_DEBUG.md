# ⚡ Quick Start: Withdrawal Debugging

## 🚨 TL;DR - Do This Now

```bash
# Terminal 1: Start mobile dev server
cd updated-repo
pnpm dev:mobile

# In your mobile app: Attempt a withdrawal

# Look at Terminal 1 for error logs like:
# "Withdrawal Mutation Failed: ..."
# "Withdrawal Mutation Server Error Data: ..."
```

**Then share the error message with me!**

---

## 💡 Why Can't I See The Error?

The withdrawal error is being logged in the **React Native console** (Metro bundler), not the API logs.

This is because the error handling code is in the mobile app:

```typescript
// apps/mobile/app/(tabs)/components/wallet/withdraw.tsx
onError: (error: any) => {
  console.log("Withdrawal Mutation Failed:", error);  // ← HERE
  console.log("Withdrawal Mutation Server Error Data:", error.response.data);
}
```

---

## 🎯 Three Ways to Debug

### Option 1: Mobile Dev Server (Recommended)
```bash
pnpm dev:mobile
# Attempt withdrawal → Check terminal output
```

### Option 2: Direct API Test
```bash
chmod +x test-withdrawal.sh
./test-withdrawal.sh "YOUR_JWT_TOKEN"
```

### Option 3: Check Docker Logs
```bash
docker logs <api-container-name> -f | findstr /i "payout withdraw"
# Attempt withdrawal → Watch for logs
```

---

## 🔎 What I'm Looking For

Share any of these:

1. ❌ Error message from mobile console
2. ❌ Error response from API
3. ❌ Screenshot of error dialog in app
4. ✅ Success response (if it suddenly works!)

---

## 📊 Expected Errors & Quick Fixes

| Error Message | Quick Fix |
|---------------|-----------|
| "Invalid bank code" | Delete saved accounts, use fresh bank from Bachs list |
| "Account not found" | Use valid test account or resolved account name |
| "Insufficient balance" | Deposit more money first |
| "Amount too small" | Try ₦5,000 instead of ₦1,000 |
| "Destination creation failed" | Verify bank code is from Bachs, not Paystack |

---

## ✅ What's Already Done

- ✅ Enhanced error logging in BachsGateway
- ✅ Added detailed logging for each payout step
- ✅ Created debugging documentation
- ✅ Deposits are fully working
- ✅ Webhooks are processing correctly

**Only withdrawal needs the final push!**

---

## 🎁 Bonus: If You Want To Test Deposits

Deposits are already working! To verify:

1. Start API: `pnpm dev:api`
2. Initialize deposit via app
3. Complete payment on Bachs checkout page
4. Check API logs for:
   ```
   [PaymentsService] Received Bachs webhook: checkout.completed
   [PaymentsService] Received Bachs webhook: collection.succeeded
   ```

---

**Status:** Waiting for withdrawal error logs  
**Files to Check:**
- `WITHDRAWAL_DEBUG_GUIDE.md` - Full guide
- `NEXT_STEPS.md` - Detailed instructions
- `test-withdrawal.sh` - Testing script

**Let's finish this! 🚀**
