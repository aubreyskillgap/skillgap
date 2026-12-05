# How to Find the Webhook Endpoint on Production Server

**Goal:** Determine the exact webhook URL to register in Bachs dashboard

---

## Option 1: Check Existing Paystack Webhook Configuration (Fastest - 2 minutes)

Since your production already has Paystack webhooks working, **the Bachs webhook uses the SAME endpoint**.

### Steps:

1. **Log into Paystack Dashboard**
   - Go to: https://dashboard.paystack.com
   - Navigate to: **Settings** → **Webhooks**

2. **Check the registered webhook URL**
   - You'll see something like:
     ```
     https://api.skillgap.co/api/payments/webhook
     ```
     OR
     ```
     https://api.skillgap.co/api/v1/payments/webhook
     ```

3. **Use the EXACT same URL for Bachs**
   - Copy the Paystack webhook URL
   - Register it in Bachs dashboard (same URL, same path)
   - Both gateways will send webhooks to this single endpoint

**Why this works:**
- The endpoint already handles dual webhooks (Paystack + Bachs)
- It detects which gateway sent the webhook based on signature headers
- No separate endpoints needed

---

## Option 2: Check Production Server Files (5 minutes)

If you have SSH access to the production server:

```bash
# 1. SSH into production
ssh your-user@production-server

# 2. Navigate to deployed API directory
cd /path/to/skillgap-api
# Common paths:
# - /var/www/skillgap-api
# - /home/deploy/skillgap-api
# - /opt/skillgap-api

# 3. Check the main.ts file for global prefix
cat apps/api/src/main.ts | grep -A 3 "setGlobalPrefix"

# Expected output:
# app.setGlobalPrefix('api');

# 4. Check if versioning is enabled
cat apps/api/src/main.ts | grep -A 5 "enableVersioning"

# Expected output:
# app.enableVersioning({
#   type: VersioningType.URI,
#   defaultVersion: '1',
# });

# 5. Check payments controller path
cat apps/api/src/modules/payments/payments.controller.ts | grep "@Controller"

# Expected output:
# @Controller('payments')
# OR
# @Controller({ path: 'payments', version: '1' })
```

### Interpret the Results:

**If you see:**
- `setGlobalPrefix('api')` → Path starts with `/api`
- `enableVersioning` with `defaultVersion: '1'` → May include `/v1`
- `@Controller('payments')` without version → `/api/payments/webhook`
- `@Controller({ path: 'payments', version: '1' })` → `/api/v1/payments/webhook`

---

## Option 3: Test the Endpoint Directly (5 minutes)

Send a POST request to test which path responds:

### Test WITHOUT version:

```bash
curl -X POST https://api.skillgap.co/api/payments/webhook \
  -H "Content-Type: application/json" \
  -H "X-Bachs-Signature-V2: test_signature" \
  -d '{"test": "data"}'
```

**Possible responses:**

| Response | Meaning |
|----------|---------|
| `400 Bad Request` or `Missing raw body` | ✅ **Endpoint EXISTS** - correct path! |
| `401 Unauthorized` or `Invalid signature` | ✅ **Endpoint EXISTS** - correct path! |
| `404 Not Found` or `Cannot POST /api/payments/webhook` | ❌ **Wrong path** - try with version |

### Test WITH version:

```bash
curl -X POST https://api.skillgap.co/api/v1/payments/webhook \
  -H "Content-Type: application/json" \
  -H "X-Bachs-Signature-V2: test_signature" \
  -d '{"test": "data"}'
```

**Interpretation:**
- 400/401 error = Endpoint found, signature verification kicked in ✅
- 404 error = Wrong path, try the other one ❌

---

## Option 4: Check Application Logs (3 minutes)

If you have access to production logs:

```bash
# 1. SSH into production
ssh your-user@production-server

# 2. Check application logs for recent webhook deliveries
# (Paystack sends webhooks regularly)

# If using PM2:
pm2 logs skillgap-api --lines 100 | grep -i "webhook"

# If using Docker:
docker logs skillgap-api --tail 100 | grep -i "webhook"

# If using systemd:
journalctl -u skillgap-api -n 100 | grep -i "webhook"

# If using log files:
tail -100 /var/log/skillgap-api/app.log | grep -i "webhook"
```

**Look for log entries like:**
```
[PaymentsController] Received Paystack webhook: transfer.success
[PaymentsService] Handling webhook for reference: TRF_xxx
```

These logs will show the endpoint is active and working.

---

## Option 5: Check Environment Variables (If Needed)

Some deployments set the base URL in environment variables:

```bash
# SSH into production
ssh your-user@production-server

# Check .env file
cat /path/to/skillgap-api/.env | grep -i "url\|host\|domain"

# Common variables to look for:
# API_URL=https://api.skillgap.co
# APP_URL=https://api.skillgap.co
# BASE_URL=https://api.skillgap.co
```

---

## Option 6: Ask Your DevOps/Backend Team (Fastest if available)

Send this message:

```
Hi team,

I need to configure the Bachs payment webhook. Can you confirm:

1. What is the production webhook endpoint URL?
   - Format: https://[domain]/[path]/payments/webhook
   - Example: https://api.skillgap.co/api/payments/webhook

2. Does the production API use versioning (/v1/) in the URL?

This is the same endpoint that currently receives Paystack webhooks.
I just need to register it in the Bachs dashboard.

Thanks!
```

---

## 🎯 Most Likely URLs

Based on the codebase analysis, the endpoint is **one of these two**:

### **Option A (Most Common):**
```
https://api.skillgap.co/api/payments/webhook
```

**Characteristics:**
- Global prefix: `/api`
- No explicit versioning in PaymentsController
- Standard NestJS setup

### **Option B (If Versioning Enforced):**
```
https://api.skillgap.co/api/v1/payments/webhook
```

**Characteristics:**
- Global prefix: `/api`
- Default version: `/v1`
- Versioning applied to all controllers

---

## 🔍 How to Confirm Which One

### Quick Test (30 seconds):

**Check Paystack Dashboard:**
1. Login: https://dashboard.paystack.com
2. Go to: Settings → Webhooks
3. The registered URL is your answer ✅

**That's the same URL you'll use for Bachs.**

---

## 📝 Once You Have the URL

### Register in Bachs Dashboard:

1. **Login:** https://dashboard.bachs.io
2. **Navigate:** Developers → Webhooks → Add Endpoint
3. **Enter URL:** (the one you confirmed above)
   ```
   https://api.skillgap.co/api/payments/webhook
   ```
4. **Select Events:**
   - ✅ Checkout completed
   - ✅ Checkout expired
   - ✅ Payout paid
   - ✅ Payout failed
   - ✅ Payout canceled

5. **Copy webhook secret** (starts with `whsec_live_...`)
6. **Update production .env:**
   ```env
   BACHS_WEBHOOK_SECRET=whsec_live_actual_secret_from_dashboard
   ```
7. **Restart application:**
   ```bash
   pm2 restart skillgap-api
   ```

---

## ⚠️ Common Mistakes to Avoid

### ❌ Wrong:
- Using frontend URL: `https://skillgap.co/api/payments/webhook`
- Guessing the path: `https://api.skillgap.co/payments/webhook` (missing `/api`)
- Using localhost: `http://localhost:3500/api/payments/webhook`

### ✅ Correct:
- Production API URL: `https://api.skillgap.co/api/payments/webhook`
- Same as Paystack webhook URL
- HTTPS (not HTTP)
- Full path including `/api` prefix

---

## 🎓 Technical Details

### Why One Endpoint Works for Both Gateways

The `/api/payments/webhook` endpoint is **smart** - it auto-detects which gateway sent the webhook:

```typescript
// payments.controller.ts - handleWebhook()

// Detects Paystack
if (paystackSignature) {
  // Verify HMAC-SHA512
  // Process Paystack events
}

// Detects Bachs
if (bachsSignature || bachsSignatureV2) {
  // Verify HMAC-SHA256
  // Process Bachs events
}
```

**This means:**
- ✅ One URL handles both gateways
- ✅ No routing conflicts
- ✅ Automatic signature detection
- ✅ Gateway-specific event handling

---

## 📞 Need Help?

If you're still unsure about the endpoint URL:

1. **Check Paystack dashboard** (fastest method - 1 minute)
2. **Ask your DevOps team** (they deployed it, they know)
3. **SSH and check logs** (if you have server access)
4. **Test both URLs** (Option A and Option B above)

---

**Last Updated:** January 29, 2026  
**Next Step:** Once you have the URL, follow `BACHS_WEBHOOK_QUICK_GUIDE.md` for registration steps
