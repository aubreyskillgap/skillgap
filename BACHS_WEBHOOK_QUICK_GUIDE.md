# Bachs Webhook Quick Setup Guide (Visual)

**Time Required:** 5 minutes  
**Existing Endpoint:** `POST /api/payments/webhook` (already implemented - no code changes needed!)

---

## Step 1: Access Bachs Dashboard

1. Go to: https://dashboard.bachs.io
2. Log in with your Bachs credentials
3. Click **Developers** → **Webhooks** → **Add Endpoint**

---

## Step 2: Fill Out the Form

Based on your Bachs dashboard screenshots, here's exactly what to fill in:

### **Endpoint URL**

**VERIFIED Route Path:** `/api/payments/webhook`

**Full URL Format:**
```
https://YOUR-ACTUAL-DOMAIN/api/payments/webhook
```

**⚠️ IMPORTANT:** Replace `YOUR-ACTUAL-DOMAIN` with your actual production server domain/IP.

**Examples (you must verify your actual domain):**
- If backend is at: `api.skillgap.co` → Use: `https://api.skillgap.co/api/payments/webhook`
- If backend is at: `skillgap.co` → Use: `https://skillgap.co/api/payments/webhook`
- If backend is at: `backend.skillgap.co` → Use: `https://backend.skillgap.co/api/payments/webhook`
- Staging: `https://staging.yourserver.com/api/payments/webhook`
- Local testing (ngrok): `https://abc123.ngrok.io/api/payments/webhook`

**How to verify your domain:**
1. Check where your production API is deployed
2. Test with: `curl https://YOUR-DOMAIN/api/health` (should return server response)
3. Use that domain + `/api/payments/webhook`

---

### **Name**
```
SkillGap Production
```
(or any descriptive name you prefer)

---

### **Event Source**

Select: ✅ **Account events**

This is the default and correct option. It means:
- "Events from your Bachs account only"
- NOT "Connected account events" (that's for platforms like Stripe Connect)

---

### **Events to Select**

Scroll through the event list and check these **5 events**:

#### Deposit Events (Checkout)
- ✅ **Checkout completed**
  - Internal name: `checkout.session.completed`
  - Triggers when: Customer completes payment
  - Application action: Credits user balance

- ✅ **Checkout expired**
  - Internal name: `checkout.session.expired`
  - Triggers when: Session times out (15 minutes)
  - Application action: None (stays pending)

#### Withdrawal Events (Payouts)
- ✅ **Payout paid**
  - Internal name: `payout.succeeded`
  - Triggers when: Bank transfer successful
  - Application action: Sends success notification

- ✅ **Payout failed**
  - Internal name: `payout.failed`
  - Triggers when: Bank transfer fails
  - Application action: Refunds gross amount to user balance

- ✅ **Payout canceled**
  - Might appear as: `payout.canceled` or combined with "Payout failed"
  - Triggers when: Payout cancelled by Bachs
  - Application action: Refunds gross amount to user balance

---

## Step 3: Save and Copy Secret

1. Click **Continue** or **Add Endpoint**
2. You'll see a screen with:
   ```
   Signing secret: whsec_live_1234567890abcdef...
   ```
3. **COPY THIS SECRET IMMEDIATELY** (shown only once)
4. If you lose it, click **Roll signing secret** to generate a new one

---

## Step 4: Update Production .env

SSH into your production server and update `.env`:

```bash
# Replace this placeholder:
BACHS_WEBHOOK_SECRET=whsec_sandbox_placeholder  # ❌ OLD

# With your actual secret:
BACHS_WEBHOOK_SECRET=whsec_live_A1B2C3D4E5F6...  # ✅ NEW
```

**Then restart your application:**
```bash
pm2 restart skillgap-api
# or
npm run start:prod
```

---

## Step 5: Test the Webhook

### In Bachs Dashboard:
1. Go to **Developers** → **Webhooks**
2. Click your newly created webhook endpoint
3. Click **Send test event**
4. Select: `Checkout completed` (or any of the 5 events)
5. Click **Send test webhook**

### Expected Response:
- **Status:** 200 OK
- **Response body:** `{"received":true}`
- **Response time:** < 1000ms

### Check Your Application Logs:
```bash
pm2 logs skillgap-api --lines 50
```

**Expected log output:**
```
[PaymentsService] Received Bachs webhook: checkout.session.completed
```

If you see this, **webhook is working!** ✅

---

## Common Issues & Solutions

### ❌ Webhook returns 401 Unauthorized

**Problem:** Signature verification failed

**Solutions:**
1. Verify `.env` has correct `BACHS_WEBHOOK_SECRET` (starts with `whsec_`)
2. Check for extra spaces: `BACHS_WEBHOOK_SECRET=whsec_...` (no quotes)
3. Restart app after updating `.env`: `pm2 restart skillgap-api`
4. If secret was rolled, update `.env` with new secret

---

### ❌ Webhook returns 500 Internal Server Error

**Problem:** Webhook secret not configured or null

**Solutions:**
1. Verify `.env` exists and has `BACHS_WEBHOOK_SECRET` defined
2. Check SystemSettings table: `SELECT bachsWebhookSecret FROM SystemSettings;`
3. Check application logs for specific error

---

### ❌ Webhook returns 404 Not Found

**Problem:** Incorrect URL in Bachs dashboard

**Solutions:**
1. Verify URL: `https://your-domain.com/api/payments/webhook`
2. Check path is `/api/payments/webhook` (not `/payments/webhook`)
3. If using API prefix (e.g., `/v1/`), adjust URL accordingly

---

## How the Existing Endpoint Works

Your webhook endpoint (`/api/payments/webhook`) is **smart** - it automatically detects which gateway sent the webhook:

```typescript
// payments.controller.ts - handleWebhook()

// Detects Paystack webhook
if (paystackSignature) {
  // Verify HMAC-SHA512
  // Process Paystack events
}

// Detects Bachs webhook
if (bachsSignature || bachsSignatureV2) {
  // Verify HMAC-SHA256
  // Process Bachs events
}
```

**This means:**
- ✅ One endpoint handles both gateways
- ✅ No routing logic needed
- ✅ Automatic signature detection
- ✅ Gateway-specific event handling

---

## Security Features Already Implemented

Your webhook endpoint has these security protections:

✅ **Signature Verification**
- Paystack: HMAC-SHA512
- Bachs: HMAC-SHA256
- Constant-time comparison (prevents timing attacks)

✅ **Fail-Closed**
- Missing secret → 500 Internal Server Error
- Invalid signature → 401 Unauthorized
- Never processes unverified webhooks

✅ **Idempotency**
- Duplicate webhooks handled gracefully
- No duplicate balance credits
- Conditional `updateMany` with `count === 1` guard

✅ **Rate Limiting Exempt**
- `@SkipThrottle()` decorator
- Webhooks can burst (gateways retry for 72h)
- Signature verification is the security gate

---

## Multi-Environment Setup

### Sandbox (Staging)
```env
BACHS_SECRET_KEY=sk_sandbox_...
BACHS_WEBHOOK_SECRET=whsec_sandbox_...
BACHS_ENVIRONMENT=sandbox
```

Webhook URL: `https://staging.skillgap.co/api/payments/webhook`

### Production
```env
BACHS_SECRET_KEY=sk_live_...
BACHS_WEBHOOK_SECRET=whsec_live_...
BACHS_ENVIRONMENT=production
```

Webhook URL: `https://api.skillgap.co/api/payments/webhook`

**Note:** Create separate webhook endpoints in Bachs dashboard for sandbox vs production (each has its own signing secret).

---

## Event Name Mapping

Bachs dashboard may show human-readable names. Here's the mapping:

| Dashboard Name | Internal Event Type | Your Code Handles |
|----------------|-------------------|-------------------|
| Checkout completed | `checkout.session.completed` | ✅ Yes |
| Checkout expired | `checkout.session.expired` | ✅ Yes |
| Payout paid | `payout.succeeded` | ✅ Yes |
| Payout failed | `payout.failed` | ✅ Yes |
| Payout canceled | `payout.canceled` | ✅ Yes |

**All 5 events are already implemented in your code** - no changes needed!

---

## Checklist

Before marking webhook setup as complete:

- [ ] Webhook endpoint created in Bachs dashboard
- [ ] Endpoint URL: `https://your-domain.com/api/payments/webhook`
- [ ] Event source: **Account events** selected
- [ ] 5 events selected: Checkout completed, Checkout expired, Payout paid, Payout failed, Payout canceled
- [ ] Webhook signing secret copied
- [ ] Production `.env` updated with real secret (not placeholder)
- [ ] Application restarted after `.env` update
- [ ] Test webhook sent from Bachs dashboard (200 OK received)
- [ ] Application logs show: "Received Bachs webhook: checkout.session.completed"
- [ ] Webhook secret NOT committed to git

---

## Summary

**What you need to do:**
1. ✅ Use existing endpoint: `/api/payments/webhook` (already implemented)
2. ✅ Register it in Bachs dashboard (5 minutes)
3. ✅ Select 5 events (Checkout × 2, Payout × 3)
4. ✅ Copy webhook secret to `.env`
5. ✅ Restart app and test

**What you DON'T need to do:**
- ❌ Write any new code (endpoint already exists)
- ❌ Create separate endpoints for Paystack/Bachs (one handles both)
- ❌ Modify webhook handler (dual gateway support already implemented)

**Total time:** 5-10 minutes ⏱️

---

**Last Updated:** January 29, 2026  
**Questions?** See full guide: `WEBHOOK_SETUP_GUIDE.md`
