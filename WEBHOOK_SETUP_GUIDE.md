# Webhook Setup Guide - Bachs Payment Gateway

## ⚠️ CRITICAL: This Must Be Completed Before Deployment

Webhooks are **REQUIRED** for the payment system to work. Without webhook configuration:
- ❌ Deposits will never credit user balances (stay pending forever)
- ❌ Withdrawals won't send success/failure notifications
- ❌ Users will see "processing" indefinitely

**IMPORTANT:** Your project already has a fully functional webhook endpoint at:
```
POST /api/payments/webhook
```

This endpoint handles **BOTH Paystack AND Bachs webhooks** automatically (it detects which gateway sent the webhook based on signature headers). You just need to **register this existing endpoint** in the Bachs dashboard - no code changes needed!

---

## Prerequisites

- Bachs account with admin access
- Production server deployed and accessible via HTTPS
- Production `.env` file access

---

## Step 1: Register Webhook Endpoint in Bachs Dashboard

### 1.1 Access Bachs Dashboard

1. Navigate to: https://dashboard.bachs.io
2. Log in with your Bachs account credentials
3. Select your project/workspace

### 1.2 Create Webhook Endpoint

1. Click **Developers** (left sidebar) → **Webhooks**
2. Click **Add Endpoint** button
3. Fill in the form:

   **Endpoint URL:**
   
   **VERIFIED Route Path:** `/api/payments/webhook`
   
   **Full URL Format:**
   ```
   https://YOUR-ACTUAL-DOMAIN/api/payments/webhook
   ```
   
   **⚠️ REPLACE** `YOUR-ACTUAL-DOMAIN` with your production server's actual domain/IP.
   
   **Examples (verify your actual domain first):**
   - Backend at `api.skillgap.co`: `https://api.skillgap.co/api/payments/webhook`
   - Backend at main domain: `https://skillgap.co/api/payments/webhook`
   - Staging server: `https://staging.yourserver.com/api/payments/webhook`
   - Local testing (ngrok): `https://abc123.ngrok.io/api/payments/webhook`
   
   **How to find your domain:**
   - Check where your production API is currently deployed
   - Test health endpoint: `curl https://YOUR-DOMAIN/api/health`
   - Use that verified domain + `/api/payments/webhook`

   **Name:** (optional)
   ```
   SkillGap Production - Deposits and Withdrawals
   ```

   **Event source:**
   - ✅ Select **Account events** (default)
   - Description: "Events from your Bachs account only"

   **Events to send:** (select these 5 events - match exactly as shown in Bachs dashboard)
   
   **For Deposits:**
   - ✅ **Checkout completed** (or `checkout.session.completed`)
   - ✅ **Checkout expired** (or `checkout.session.expired`)
   
   **For Withdrawals/Payouts:**
   - ✅ **Payout paid** (or `payout.succeeded`)
   - ✅ **Payout failed** (or `payout.failed`)
   - ✅ **Payout canceled** (or `payout.canceled`) - if available as separate event
   
   **Note:** Event names may appear in human-readable format (e.g., "Checkout completed") or technical format (e.g., "checkout.session.completed"). Both refer to the same event.

4. Click **Continue** or **Add Endpoint**

### 1.3 Copy the Webhook Signing Secret

After creating the endpoint, you'll see a screen with:

```
Signing secret: whsec_live_1234567890abcdef...
```

**🔒 IMPORTANT:** This secret is shown ONCE. Copy it immediately.

If you lose it:
- Click your webhook endpoint in the list
- Click **Roll signing secret** (generates a new one)
- Copy the new secret

---

## Step 2: Update Production Environment Variables

### 2.1 Add Webhook Secret to `.env`

SSH into your production server and update `.env`:

```bash
# Replace placeholder with actual secret from Step 1.3
BACHS_WEBHOOK_SECRET=whsec_live_actual_secret_from_bachs_dashboard
```

**Before:**
```env
BACHS_WEBHOOK_SECRET=whsec_sandbox_placeholder  # ❌ Won't work
```

**After:**
```env
BACHS_WEBHOOK_SECRET=whsec_live_A1B2C3D4E5F6...  # ✅ Real secret
```

### 2.2 Restart Application

After updating `.env`, restart your Node.js application:

```bash
pm2 restart skillgap-api
# OR
npm run start:prod
# OR your deployment's restart command
```

---

## Step 3: Test Webhook

### 3.1 Send Test Event from Bachs Dashboard

1. In Bachs Dashboard → Developers → Webhooks
2. Click your webhook endpoint
3. Click **Send test event**
4. Select event: `checkout.session.completed`
5. Click **Send test webhook**

### 3.2 Verify Response

You should see:
- **Status:** 200 OK
- **Response time:** < 1000ms
- **Response body:** `{"received":true}`

### 3.3 Check Application Logs

SSH into your server and check logs:

```bash
# If using PM2
pm2 logs skillgap-api --lines 50

# If using Docker
docker logs skillgap-api --tail 50

# If using systemd
journalctl -u skillgap-api -n 50
```

**Expected log output:**
```
[PaymentsService] Received Bachs webhook: checkout.session.completed
```

If you see this, webhook is working! ✅

---

## Step 4: Test End-to-End Flow

### 4.1 Test Deposit Flow

1. Use mobile app or Postman to initialize a deposit
2. Complete payment in Bachs checkout page
3. Verify:
   - ✅ User balance updated in database
   - ✅ Transaction status changed from `pending` → `success`
   - ✅ User receives in-app notification: "Deposit credited"
   - ✅ Application logs show: "Received Bachs webhook: checkout.session.completed"

### 4.2 Test Withdrawal Flow

1. Initiate a withdrawal from mobile app
2. Wait for Bachs to process payout
3. Verify:
   - ✅ User receives notification: "Withdrawal successful"
   - ✅ Email sent: "Withdrawal Alert: Successful"
   - ✅ Transaction status changed to `success`
   - ✅ Application logs show: "Received Bachs webhook: payout.succeeded"

---

## Troubleshooting

### ❌ Webhook Returns 401 Unauthorized

**Cause:** Webhook signature verification failed

**Solutions:**
1. Verify `.env` has correct `BACHS_WEBHOOK_SECRET` (starts with `whsec_`)
2. Verify no extra spaces in secret: `BACHS_WEBHOOK_SECRET=whsec_...` (no quotes, no spaces)
3. Restart application after updating `.env`
4. If secret was rolled in Bachs dashboard, update `.env` with new secret

**Check logs for:**
```
[PaymentsController] Invalid Bachs signature
```

---

### ❌ Webhook Returns 500 Internal Server Error

**Cause:** Webhook secret not configured or null

**Solutions:**
1. Verify `.env` exists and has `BACHS_WEBHOOK_SECRET` defined
2. Verify SystemSettings table has `bachsWebhookSecret` populated
3. Check application logs for specific error

**Check logs for:**
```
[PaymentsController] Bachs webhook secret is not configured
```

---

### ❌ Webhook Returns 404 Not Found

**Cause:** Incorrect webhook URL in Bachs dashboard

**Solutions:**
1. Verify URL in Bachs dashboard matches your server's URL
2. Verify path is `/api/payments/webhook` (not `/payments/webhook`)
3. Check if API base path has prefix (e.g., `/v1/api/payments/webhook`)

---

### ❌ Deposits Stay Pending Forever

**Cause:** Webhook not configured or not receiving events

**Solutions:**
1. Verify webhook endpoint is created in Bachs dashboard
2. Verify `checkout.session.completed` event is selected
3. Test webhook delivery using "Send test event" in dashboard
4. Check if production server firewall blocks Bachs IPs

**Bachs webhook IPs** (allow these if firewall is active):
- Check Bachs documentation for current webhook IP ranges
- Whitelist Bachs webhook IPs in your server firewall/security group

---

### ❌ Duplicate Webhook Deliveries

**Cause:** Bachs retries webhooks for up to 72 hours if no 200 OK response

**Expected behavior:**
- Application handles duplicates via idempotency (guarded `updateMany`)
- Duplicate events return `{"received":true}` without re-processing
- No duplicate balance credits or notifications sent

**Not an error** - this is by design and already handled in code.

---

## Security Notes

### ✅ Webhook Signature Verification

The application verifies webhook signatures using HMAC-SHA256:

```typescript
const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest();
const provided = Buffer.from(signature, 'hex');

if (!crypto.timingSafeEqual(expected, provided)) {
  throw new UnauthorizedException('Invalid Bachs signature');
}
```

**Protection against:**
- ❌ Forged webhook requests
- ❌ Man-in-the-middle attacks
- ❌ Replay attacks (combined with idempotency checks)

### ✅ Rate Limiting Skipped for Webhooks

Webhooks are exempt from rate limiting (`@SkipThrottle()`):
- Bachs can send multiple events per transaction
- Retries for up to 72 hours (legitimate burst traffic)
- Signature verification is the security gate (not rate limiting)

### 🔒 Keep Webhook Secret Private

**DO NOT:**
- ❌ Commit webhook secret to git
- ❌ Share secret in Slack/email
- ❌ Log secret in application logs
- ❌ Expose in API responses

**DO:**
- ✅ Store in `.env` (gitignored)
- ✅ Rotate secret if compromised (Bachs dashboard → Roll signing secret)
- ✅ Use separate secrets for sandbox vs production

---

## Multi-Environment Setup

### Sandbox Environment

1. Create webhook in Bachs **sandbox** dashboard
2. URL: `https://staging.skillgap.co/api/payments/webhook`
3. Copy sandbox webhook secret
4. Update staging `.env`:
   ```env
   BACHS_SECRET_KEY=sk_sandbox_...
   BACHS_WEBHOOK_SECRET=whsec_sandbox_...
   BACHS_ENVIRONMENT=sandbox
   ```

### Production Environment

1. Create webhook in Bachs **production** dashboard
2. URL: `https://api.skillgap.co/api/payments/webhook`
3. Copy production webhook secret
4. Update production `.env`:
   ```env
   BACHS_SECRET_KEY=sk_live_...
   BACHS_WEBHOOK_SECRET=whsec_live_...
   BACHS_ENVIRONMENT=production
   ```

---

## Webhook Event Reference

### Deposit Events

| Event | Description | Application Action |
|-------|-------------|-------------------|
| `checkout.session.completed` | Payment successful | Credit user balance, send notification |
| `checkout.session.expired` | Session timeout (15 min) | No action (stays pending) |

### Withdrawal Events

| Event | Description | Application Action |
|-------|-------------|-------------------|
| `payout.succeeded` | Payout successful | Update status to success, send notification |
| `payout.failed` | Payout failed | Refund gross amount, send notification |
| `payout.canceled` | Payout cancelled by Bachs | Refund gross amount, send notification |

---

## Support

If webhook setup fails after following this guide:

1. **Check Bachs Status Page:** https://status.bachs.io
2. **Review Application Logs:** Look for specific error messages
3. **Test Signature Locally:** Use test script (see below)
4. **Contact Bachs Support:** support@bachs.io (include webhook delivery logs)

---

## Test Webhook Signature Locally (Optional)

Create a test script to verify signature verification logic:

```bash
# test-webhook.sh
#!/bin/bash

WEBHOOK_URL="https://your-domain.com/api/payments/webhook"
WEBHOOK_SECRET="whsec_sandbox_your_secret"

PAYLOAD='{"event_type":"checkout.session.completed","data":{"id":"cs_test123","amount_total":500000,"status":"completed"}}'

SIGNATURE=$(echo -n "$PAYLOAD" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" | awk '{print $2}')

curl -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -H "X-Bachs-Signature-V2: $SIGNATURE" \
  -d "$PAYLOAD"
```

**Expected response:**
```json
{"received":true}
```

---

## Deployment Checklist

Before marking webhook setup as complete:

- [ ] Webhook endpoint created in Bachs dashboard
- [ ] All 5 events selected (checkout.session.completed, checkout.session.expired, payout.succeeded, payout.failed, payout.canceled)
- [ ] Webhook secret copied to production `.env`
- [ ] Application restarted after `.env` update
- [ ] Test webhook sent from Bachs dashboard (200 OK received)
- [ ] Application logs show "Received Bachs webhook: ..." message
- [ ] End-to-end deposit test passed (balance credited)
- [ ] End-to-end withdrawal test passed (notification sent)
- [ ] Webhook secret NOT committed to git (verify with `git log -p | grep whsec`)

---

**Last Updated:** January 29, 2026  
**Next Review:** After first production deployment
