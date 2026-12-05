# 🎯 Next Steps: Withdrawal Debugging

## Current Status

✅ **Deposits**: Fully working with Bachs!  
🔍 **Withdrawals**: Implementation complete, but failing with unknown error  
📋 **Issue**: Error is caught on mobile app side, not showing in API logs

---

## 🚨 What You Need To Do RIGHT NOW

### Step 1: Get the Actual Error Message

The withdrawal error is being logged in your **mobile app console**, not the API logs. You need to see it.

**Run the mobile dev server:**

```bash
cd updated-repo
pnpm dev:mobile
```

**Then attempt a withdrawal** in the app and watch the terminal output for lines containing:

```
Withdrawal Mutation Failed: ...
Withdrawal Mutation Server Error Data: ...
```

### Step 2: Share the Error Logs

Once you see the error, share:

1. **The complete error message** from the mobile console
2. **Any API logs** that appear at the same time (if any)
3. **The withdrawal amount** you tried
4. **The bank you selected**

---

## 📊 Expected Outcomes

### ✅ If you see: "Invalid bank code"
**Solution**: Bachs uses different bank codes than Paystack. 

**Fix**: 
1. Check your database: `SELECT * FROM "BankAccount"`
2. If bank codes look like Paystack codes, delete saved accounts
3. Try withdrawal again with freshly resolved account

### ✅ If you see: "Account number not found" / "Invalid account"
**Solution**: Test account doesn't exist in sandbox.

**Fix**: Use a valid test account from Bachs documentation, or use the account you successfully resolved.

### ✅ If you see: "Insufficient funds" / "Balance too low"
**Solution**: Not enough money for withdrawal + fees.

**Fix**: 
1. Make sure your test user has sufficient balance
2. Check the fee calculation is working correctly

### ✅ If you see: "Minimum amount not met"
**Solution**: Net amount after fees is below minimum withdrawal.

**Fix**: Try a larger withdrawal amount (e.g., ₦5,000 instead of ₦1,000)

### ✅ If you see: "Payout destination creation failed"
**Solution**: Invalid bank details or bank code.

**Fix**: 
1. Verify the bank code is from Bachs' bank list (not Paystack's)
2. Ensure account number is exactly 10 digits
3. Check account name matches the resolved name exactly

---

## 🔧 Alternative: Test Via API Directly

If you can't run the mobile app, test withdrawals directly via API:

**Prerequisites:**
- Get a valid JWT token (login via mobile/web)
- Have bash/curl available

**Run the test script:**

```bash
cd updated-repo
chmod +x test-withdrawal.sh
./test-withdrawal.sh "YOUR_JWT_TOKEN_HERE"
```

This will show you the exact API error response.

---

## 📝 What I've Already Done

1. ✅ Enhanced `BachsGateway.createPayout()` with detailed logging:
   - Logs the amount, account number, and bank code being sent
   - Logs when destination is created
   - Logs when payout is created
   - Logs full error details if anything fails

2. ✅ Added `transferCode` field to response (for compatibility with existing flow)

3. ✅ Created comprehensive debugging documentation:
   - `WITHDRAWAL_DEBUG_GUIDE.md` - Full troubleshooting guide
   - `test-withdrawal.sh` - Bash script for direct API testing
   - `NEXT_STEPS.md` - This file (what to do next)

4. ✅ Updated `PHASE_2_PROGRESS.md` with current status

---

## 🎯 Once You Share the Error

Based on the actual error message you see, I can:

1. **Identify the root cause** (bank code issue, validation error, Bachs API rejection, etc.)
2. **Implement the fix** in the backend code
3. **Test the fix** to ensure withdrawals work
4. **Document the solution** for future reference

---

## 🚀 After Withdrawals Work

Once we fix withdrawals, the Phase 2 integration will be **100% complete**:

- ✅ Deposits working
- ✅ Withdrawals working  
- ✅ Webhooks handling both gateways
- ✅ Gateway abstraction layer complete
- ✅ Switching between Paystack/Bachs via feature flag

Then we can:
1. Test gateway switching (Paystack → Bachs → Paystack)
2. Run regression tests
3. Deploy to staging
4. Test with real Bachs production credentials

---

## 📞 How to Share Results

After running the mobile dev server and attempting a withdrawal, share:

1. **Screenshot or copy-paste** of the mobile console error
2. **Any related API logs** from the same timeframe
3. **What you tried** (withdrawal amount, bank selected, etc.)

I'll analyze the error and provide the fix immediately!

---

**Updated:** [Current Date]  
**Status:** Waiting for mobile console error logs to continue debugging  
**ETA:** 1-2 hours once error message is received
