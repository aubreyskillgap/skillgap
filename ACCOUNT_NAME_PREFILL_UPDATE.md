# Account Name Pre-fill Update - v1.1.1

## Overview

Enhanced the withdrawal flow to automatically pre-fill the account name field with the user's first and last name when bank account resolution is unsupported.

## What Changed

### Mobile App (v1.1.1)

**File:** `apps/mobile/app/(tabs)/components/wallet/withdraw.tsx`

**Changes:**
1. ✅ **Pre-fill account name** with `user.firstName + user.lastName` when resolution is unsupported
2. ✅ Updated help text: "Verify or edit the account holder name. It should match your bank account name exactly."
3. ✅ Changed placeholder from "Enter account name" to "Your full name"
4. ✅ Toast message updated to "Please verify the account name below" (instead of "ensure you enter")

**User Experience:**
- User enters account number for a bank without resolution support (e.g., Lotus Bank - 305)
- Toast appears: "Account verification not available for this bank. Please verify the account name below."
- Account name field appears **pre-filled** with "John Doe" (user's firstName + lastName)
- User can verify it's correct or edit if their bank account has a different name
- Much better UX than starting with an empty field

### Backend API

**File:** `apps/api/src/modules/payments/payments.service.ts`

**Changes:**
1. ✅ Updated comments to reflect new mobile behavior (v1.1.1+ pre-fills name)
2. ✅ Kept fallback mechanism as safety net for edge cases
3. ✅ Added debug log when name is provided vs fallback used

**Logic Flow:**
```
IF account name is provided (from resolution OR user input):
  → Use the provided name
  → Log: "Using provided account name"
  
ELSE IF account name is empty/placeholder:
  → Use fallback: "BankName AccountNumber"
  → Log: "Using fallback strategy"
  → Warn in logs
```

## Example User Flow

### Before (v1.1.0):
1. User enters account number → Resolution fails (404)
2. UI blocks user OR shows empty field
3. User confused about what to enter
4. ❌ Poor UX

### After (v1.1.1):
1. User enters account number → Resolution fails (404)
2. Toast: "Account verification not available for this bank. Please verify the account name below."
3. Account name field appears **pre-filled** with "John Doe"
4. User sees familiar name, can verify or edit
5. User proceeds confidently ✅
6. ✅ Great UX

## Test Cases

### Test Case 1: Resolution Unsupported (Common)
- **Bank:** Lotus Bank (code 305)
- **Account:** 8155790849
- **Expected:**
  - Resolution returns 404
  - Toast shows info message
  - Account name field shows "John Doe" (pre-filled)
  - User can edit or confirm
  - Withdrawal proceeds successfully

### Test Case 2: Resolution Succeeds
- **Bank:** GTBank (code 058)
- **Account:** Valid 10-digit number
- **Expected:**
  - Resolution returns account name (e.g., "John Doe Smith")
  - Account name field does NOT appear (resolution succeeded)
  - Withdrawal proceeds with resolved name

### Test Case 3: User with Only First Name
- **User profile:** `{ firstName: "John", lastName: null }`
- **Expected:**
  - Account name field pre-fills with "John"
  - User can add last name if needed

### Test Case 4: User with Only Last Name
- **User profile:** `{ firstName: null, lastName: "Doe" }`
- **Expected:**
  - Account name field pre-fills with "Doe"
  - User can add first name if needed

### Test Case 5: Empty Name Fallback (Edge Case)
- **Scenario:** Somehow account name is still empty on backend
- **Expected:**
  - Backend fallback activates
  - Uses "BankName AccountNumber" format
  - Logs warning
  - Payout still attempts

## Expected Server Logs

### When User Provides Name (New Behavior):
```
🔍 Attempting Bachs account resolution
🔍 Bachs account resolution API error (404 expected)
🔍 WITHDRAWAL DEBUG #1 - Request received
🔍 WITHDRAWAL - Using provided account name
├─ Account name: John Doe
└─ Source: Resolution or user input
🔍 BACHS PAYOUT DEBUG #1 - createPayout called
├─ Account Name: John Doe
🔍 BACHS PAYOUT DEBUG #6 - Payout created successfully
```

### When Fallback Used (Old App or Edge Case):
```
🔍 Attempting Bachs account resolution
🔍 Bachs account resolution API error (404 expected)
🔍 WITHDRAWAL DEBUG #1 - Request received
🔍 WITHDRAWAL - Account name empty or placeholder
├─ Using fallback strategy
└─ Fallback name: Lotus Bank 8155790849
🔍 BACHS PAYOUT DEBUG #1 - createPayout called
├─ Account Name: Lotus Bank 8155790849
```

## Code Implementation

### Mobile: Pre-fill Logic

```typescript
if (isResolutionUnsupported) {
  // Pre-fill account name with user's first and last name
  const userFullName = user?.firstName && user?.lastName 
    ? `${user.firstName} ${user.lastName}`.trim()
    : user?.firstName || user?.lastName || '';
  
  setValue('accountName', userFullName);
  
  ToastBox("info", "Account verification not available for this bank. Please verify the account name below.");
  
  setResolve({
    ...result,
    accountName: userFullName, // Pre-filled
    resolutionStatus: 'unsupported',
  });
}
```

### Backend: Account Name Handling

```typescript
// Handle empty or placeholder account names
if (!accountName || accountName.trim() === '' || accountName === 'Unnamed Recipient') {
  // Fallback for edge cases
  accountName = `${bankName} ${dto.accountNumber}`;
  console.log('└─ Fallback name:', accountName);
} else {
  // Name provided (normal path)
  console.log('🔍 WITHDRAWAL - Using provided account name');
  console.log('├─ Account name:', accountName);
}
```

## Benefits

1. ✅ **Better UX** - Users see familiar name instead of empty field
2. ✅ **Faster** - Users don't have to type their full name
3. ✅ **Fewer errors** - Pre-filled reduces typos
4. ✅ **Clearer intent** - User knows what the field is for
5. ✅ **Editable** - User can still change if bank account has different name
6. ✅ **Backward compatible** - Fallback still works for old apps

## Migration Notes

- **Mobile app v1.1.0** (old): Does not send account name → Backend uses fallback
- **Mobile app v1.1.1** (new): Pre-fills and sends user's name → Backend uses provided name
- **Both versions work** - No breaking changes

## Deployment Steps

1. ✅ Code changes committed
2. ⏳ Push to GitHub (triggers backend deployment)
3. ⏳ Build mobile app v1.1.1 with EAS
4. ⏳ Test withdrawal with Lotus Bank
5. ⏳ Deploy to production / app stores

## Version History

- **v1.1.0** - Added account name input field (empty)
- **v1.1.1** - Pre-fill account name with user's first+last name ← **Current**

---

**Status:** Ready for deployment 🚀
**Testing:** Required after mobile build
**Impact:** Low risk, improved UX
