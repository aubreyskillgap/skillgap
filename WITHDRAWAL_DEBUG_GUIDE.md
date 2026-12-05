# Withdrawal Debugging Guide

## 🔍 How to Debug Withdrawal Errors

Since withdrawal errors are caught on the **mobile app** side, you need to check the mobile console logs, not the API logs.

### Step 1: Check Mobile Console Logs

When a withdrawal fails, the mobile app logs detailed error information:

```typescript
// From: apps/mobile/app/(tabs)/components/wallet/withdraw.tsx (lines 288-294)
onError: (error: any) => {
  console.log("Withdrawal Mutation Failed:", error);
  if (error.response) {
     console.log("Withdrawal Mutation Server Error Data:", error.response.data);
  } else if (error.message) {
     console.log("Withdrawal Mutation Error Message:", error.message);
  }
}
```

**To see these logs:**

1. Run the mobile app dev server:
   ```bash
   cd updated-repo
   pnpm dev:mobile
   ```

2. In the Metro bundler terminal, attempt a withdrawal

3. Look for lines containing:
   - `"Withdrawal Mutation Failed:"`
   - `"Withdrawal Mutation Server Error Data:"`
   - `"Withdrawal Mutation Error Message:"`

### Step 2: Check API Logs (Enhanced)

The updated `BachsGateway.createPayout()` now logs detailed information:

```typescript
this.logger.log(`Creating Bachs payout: amount=${amountDecimal}, account=${params.accountNumber}, bank=${params.bankCode}`);
this.logger.log(`Bachs payout destination created: ${destination.id}`);
this.logger.log(`Bachs payout created: ${payout.id}, status=${payout.status}`);
this.logger.error('Bachs payout creation failed', error);
this.logger.error(`Bachs error details: code=${error.errorCode}, message=${error.message}`, error.body);
```

**To see API logs:**

```bash
# If using Docker
docker logs <container-name> -f --tail 50

# If using pnpm
cd updated-repo
pnpm dev:api
# Watch the terminal output
```

### Step 3: Common Withdrawal Errors

#### ❌ **Error: "Invalid bank code"**
- **Cause:** Bachs uses different bank codes than Paystack
- **Solution:** Check bank codes returned by `GET /payments/banks` API
- **Fix:** Use the bank code from the Bachs banks list

#### ❌ **Error: "Account number not found"**
- **Cause:** Bank account doesn't exist or account number is invalid
- **Solution:** Verify account with `POST /payments/resolve-account` before withdrawal

#### ❌ **Error: "Insufficient balance"**
- **Cause:** User doesn't have enough funds (including fees)
- **Solution:** Show clear fee breakdown before confirming withdrawal

#### ❌ **Error: "Minimum amount not met"**
- **Cause:** Net amount after fees is below minimum withdrawal
- **Solution:** Client-side validation already checks this (see WR-07 guards)

#### ❌ **Error: "Payout destination creation failed"**
- **Cause:** Invalid account name, bank code, or account number
- **Solution:** 
  1. Check if account name matches bank records
  2. Verify bank code is valid for Bachs (not Paystack)
  3. Ensure account number is exactly 10 digits

### Step 4: Test Withdrawal Flow

**Manual Test Steps:**

1. **Check balance:**
   ```bash
   # In mobile app, verify user has sufficient balance
   ```

2. **Resolve account:**
   ```bash
   curl -X POST http://localhost:3500/api/v1/payments/resolve-account \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{
       "accountNumber": "0123456789",
       "bankCode": "058"
     }'
   ```

3. **Initiate withdrawal:**
   ```bash
   curl -X POST http://localhost:3500/api/v1/payments/withdraw \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{
       "amount": 1000,
       "bankCode": "058",
       "accountNumber": "0123456789",
       "accountName": "John Doe",
       "bankName": "GTBank",
       "saveAccount": true
     }'
   ```

4. **Check response:**
   - Success: Returns `{ success: true, data: { transactionId, amount, fee, netAmount, ... } }`
   - Error: Returns `{ success: false, message: "error details" }`

### Step 5: Verify Bachs Configuration

**Check environment variables:**

```bash
# Check .env file
cat updated-repo/apps/api/.env | grep BACHS

# Should have:
BACHS_SECRET_KEY=sk_sandbox_... or sk_live_...
BACHS_WEBHOOK_SECRET=whsec_...
BACHS_ENVIRONMENT=sandbox or production
```

**Check database settings:**

```sql
SELECT 
  "bachsSecretKey",
  "bachsWebhookSecret",
  "bachsEnvironment",
  "activePaymentGateway",
  "minWithdrawal",
  "maxWithdrawal",
  "withdrawCommission",
  "withdrawCommissionType"
FROM "SystemSettings";
```

### Step 6: Common Fixes

#### Fix 1: Bank Code Mismatch
If Paystack bank codes are stored but Bachs is active:

```sql
-- Check if saved bank accounts have Paystack codes
SELECT * FROM "BankAccount" WHERE "bankCode" NOT IN (
  SELECT code FROM bachs_banks -- hypothetical
);
```

**Solution:** Delete saved accounts or migrate bank codes.

#### Fix 2: Account Resolution Disabled
Bachs SDK doesn't support account resolution natively. The warning:

```
WARN [BachsGateway] Bachs SDK does not support account resolution
```

Is **NORMAL** - it's just a placeholder. For production, integrate a third-party account resolution service.

#### Fix 3: Amount Too Small After Fees
Client-side preview shows negative "You receive":

**Solution:** Already implemented in `withdraw.tsx` (WR-07 guards). Ensure transaction info is loaded:

```typescript
const previewInvalid = previewFee >= previewGross || previewNet < minLimit;

if (previewInvalid) {
  setError("amount", { message: "Fee settings changed. Please review the amount" });
  return;
}
```

## 📊 Expected Log Flow (Success)

**API Logs:**
```
[PaymentsService] Processing withdrawal request...
[BachsGateway] Creating Bachs payout: amount=1000.00, account=0123456789, bank=058
[BachsGateway] Bachs payout destination created: dest_xxx
[BachsGateway] Bachs payout created: payout_xxx, status=pending
[PaymentsService] Payout initiated via bachs: reference=payout_xxx
```

**Mobile Logs:**
```
✅ Withdrawal successful
transactionId: "txn_xxx"
amount: 1000
fee: 20
netAmount: 980
```

## 📊 Expected Log Flow (Failure)

**API Logs:**
```
[PaymentsService] Processing withdrawal request...
[BachsGateway] Creating Bachs payout: amount=1000.00, account=0123456789, bank=058
[BachsGateway] Bachs payout creation failed [Error object]
[BachsGateway] Bachs error details: code=invalid_account, message=Account not found
```

**Mobile Logs:**
```
❌ Withdrawal Mutation Failed: [Error object]
❌ Withdrawal Mutation Server Error Data: {
  success: false,
  message: "Account not found"
}
```

## 🔧 Next Steps

1. **Run the mobile app** and attempt a withdrawal
2. **Check the Metro bundler logs** for the actual error message
3. **Share the error logs** (both mobile and API) for further diagnosis
4. **Verify Bachs credentials** are correct and active

---

**Updated:** Enhanced logging added to `BachsGateway.createPayout()` on [Current Date]
**Status:** Deposits working ✅ | Withdrawals debugging 🔍
