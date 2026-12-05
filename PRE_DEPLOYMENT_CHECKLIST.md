# Pre-Deployment Checklist - Bachs Payment Gateway Integration

**Last Updated:** January 29, 2026  
**Target Deployment:** Low traffic window (2-5 AM)  
**Risk Level:** Medium (dual gateway transition)

---

## ⚠️ CRITICAL BLOCKERS (Must Complete Before Deployment)

### 🔴 Security Configuration

- [ ] **Webhook Secret Configured**
  - Bachs webhook endpoint created in dashboard
  - Real webhook secret copied (not `whsec_sandbox_placeholder`)
  - Production `.env` updated with real secret
  - **Status:** ❌ NOT DONE (see WEBHOOK_SETUP_GUIDE.md)

- [ ] **Webhook URL Registered**
  - URL registered in Bachs dashboard: `https://your-domain.com/api/payments/webhook`
  - Events selected: checkout.session.completed, checkout.session.expired, payout.succeeded, payout.failed, payout.canceled
  - Test webhook sent from dashboard (200 OK response)
  - **Status:** ❌ NOT DONE (see WEBHOOK_SETUP_GUIDE.md)

- [ ] **BachsGateway.verifyWebhook() Fixed**
  - Stub implementation replaced with real HMAC-SHA256 verification
  - Constant-time comparison implemented
  - Fail-closed error handling
  - **Status:** ✅ FIXED (commit: removed stub, added real verification)

---

## 🔐 Environment Variables

### Production `.env` File

Verify these variables are set correctly:

```bash
# Bachs Configuration (REQUIRED)
BACHS_SECRET_KEY=sk_live_actual_production_key_from_bachs
BACHS_WEBHOOK_SECRET=whsec_live_actual_webhook_secret_from_dashboard
BACHS_ENVIRONMENT=production
BACHS_SUPPORTED_CURRENCIES=NGN

# Legacy Paystack (keep during transition)
PAYSTACK_SECRET_KEY=sk_live_your_paystack_key
PAYSTACK_CALLBACK_URL=https://your-domain.com/payment-callback
```

**Verification Commands:**

```bash
# SSH into production server
ssh user@your-production-server

# Check .env exists and has Bachs keys
grep -E "BACHS_(SECRET|WEBHOOK)" /path/to/.env

# Verify no placeholder values
grep "placeholder" /path/to/.env  # Should return nothing

# Verify no secrets committed to git
cd /path/to/repo
git log -p | grep -E "sk_live|whsec_live"  # Should return nothing
```

**Checklist:**
- [ ] `.env` file exists on production server
- [ ] `BACHS_SECRET_KEY` starts with `sk_live_` (not `sk_sandbox_`)
- [ ] `BACHS_WEBHOOK_SECRET` starts with `whsec_live_` (not `whsec_sandbox_placeholder`)
- [ ] `BACHS_ENVIRONMENT=production` (not `sandbox`)
- [ ] No secrets in git history
- [ ] `.env` file has correct permissions (600 or 400)

---

## 🗄️ Database Migrations

### Migration Files to Apply

```bash
# SSH into production server
cd /path/to/skillgap-api

# Apply all migrations
npx prisma migrate deploy

# Expected migrations:
# - 20260129120000_replace_paystack_with_bachs
# - 20260129120001_remove_bachs_public_key
# - 20260130120000_add_payment_gateway_flag
```

**Verification:**

```bash
# Check migration status
npx prisma migrate status

# Should show:
# Database schema is up to date!
# No pending migrations.
```

**Checklist:**
- [ ] Prisma CLI installed (`npx prisma --version` works)
- [ ] Database connection string in `.env` (DATABASE_URL)
- [ ] All 3 migrations applied successfully
- [ ] No pending migrations
- [ ] SystemSettings table has new Bachs columns (bachsSecretKey, bachsWebhookSecret, paymentGateway)

---

## 🏗️ Code Deployment

### Files Changed (Git Status)

```bash
# Verify all changes are committed
git status

# Should show: "nothing to commit, working tree clean"
```

**Key Files Modified:**
- ✅ `apps/api/src/modules/payments/payments.service.ts` (gateway routing)
- ✅ `apps/api/src/modules/payments/payments.controller.ts` (dual webhook verification)
- ✅ `apps/api/src/modules/system-settings/system-settings.service.ts` (admin API)
- ✅ `apps/api/prisma/schema.prisma` (Bachs columns)

**Key Files Created:**
- ✅ `apps/api/src/modules/payments/interfaces/payment-gateway.interface.ts`
- ✅ `apps/api/src/modules/payments/gateways/bachs.gateway.ts`
- ✅ `apps/api/src/modules/payments/gateways/paystack.gateway.ts`
- ✅ `apps/api/src/modules/payments/gateway-factory.service.ts`

**Checklist:**
- [ ] All changes committed to git
- [ ] No uncommitted changes (`git status` clean)
- [ ] Latest commit pushed to GitHub/GitLab
- [ ] Production server pulled latest code

---

## 🧪 Pre-Deployment Testing (Staging/Sandbox)

### Sandbox Environment Tests

Before deploying to production, test in **sandbox environment**:

**Deposit Flow:**
- [ ] Initialize deposit via Paystack (verify still works)
- [ ] Initialize deposit via Bachs (new functionality)
- [ ] Complete Bachs checkout session
- [ ] Verify webhook received (check logs)
- [ ] Verify balance credited
- [ ] Verify notification sent

**Withdrawal Flow:**
- [ ] Initiate withdrawal via Paystack (verify still works)
- [ ] Initiate withdrawal via Bachs (new functionality)
- [ ] Verify payout created at Bachs
- [ ] Verify webhook received (success/failed)
- [ ] Verify notifications sent
- [ ] Verify refund on failure

**Admin API:**
- [ ] Test `POST /system-settings/payment-gateway` (switch gateway)
- [ ] Test `POST /system-settings/test-bachs-connection` (test credentials)
- [ ] Test `GET /system-settings/payment-gateway` (get active gateway)

**Webhook Security:**
- [ ] Test valid webhook signature (should return 200 OK)
- [ ] Test invalid webhook signature (should return 401 Unauthorized)
- [ ] Test webhook replay (should be idempotent, no duplicate credits)
- [ ] Test amount mismatch (should return 409 Conflict)

---

## 🚀 Deployment Steps

### Recommended Deployment Window

**Best Time:** 2:00 AM - 5:00 AM (local time)
- Lowest user activity
- Minimal active transactions
- Support team available for rollback

### Deployment Sequence

```bash
# 1. Backup database
pg_dump skillgap_production > backup_$(date +%Y%m%d_%H%M%S).sql

# 2. Pull latest code
cd /path/to/skillgap-api
git pull origin main

# 3. Install dependencies
npm ci --production

# 4. Run migrations
npx prisma migrate deploy

# 5. Restart application
pm2 restart skillgap-api

# 6. Verify application started
pm2 logs skillgap-api --lines 50

# 7. Health check
curl https://your-domain.com/api/health
# Expected: {"status":"ok"}
```

**Checklist:**
- [ ] Database backup created
- [ ] Latest code pulled
- [ ] Dependencies installed
- [ ] Migrations applied successfully
- [ ] Application restarted
- [ ] Health check passed
- [ ] No errors in logs

---

## ✅ Post-Deployment Verification

### Immediate Checks (First 5 Minutes)

```bash
# Check application logs
pm2 logs skillgap-api --lines 100

# Look for:
# ✅ "Application started on port 3000"
# ✅ "Database connection successful"
# ✅ No startup errors

# Test health endpoint
curl https://your-domain.com/api/health

# Test Paystack (verify backward compatibility)
curl -X POST https://your-domain.com/api/payments/initialize \
  -H "Authorization: Bearer <test_user_jwt>" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","amount":1000}'

# Should return: Paystack authorization_url (gateway still Paystack)
```

**Checklist:**
- [ ] Application started without errors
- [ ] Database connected
- [ ] Paystack deposits still work (backward compatibility)
- [ ] No 500 errors in logs
- [ ] API responds within 500ms

### Extended Checks (First Hour)

**Monitor:**
- [ ] Paystack webhook deliveries (should still work)
- [ ] Existing pending transactions (should complete normally)
- [ ] User balance updates (should credit correctly)
- [ ] No ConflictException errors (amount mismatch)
- [ ] No 401 Unauthorized errors (signature verification)

**Test Bachs Webhook:**
- [ ] Send test webhook from Bachs dashboard
- [ ] Verify 200 OK response
- [ ] Check logs for: "Received Bachs webhook: checkout.session.completed"

---

## 🔄 Rollback Plan

### If Critical Issues Occur

**Symptoms requiring rollback:**
- ❌ All deposits failing (500 errors)
- ❌ Database corruption (migration issue)
- ❌ Application won't start
- ❌ Webhooks returning 500 (not 401 - authentication issues can be fixed)

**Rollback Steps:**

```bash
# 1. Revert code to previous version
git checkout <previous_commit_hash>

# 2. Revert database migrations
npx prisma migrate resolve --rolled-back 20260130120000_add_payment_gateway_flag
npx prisma migrate resolve --rolled-back 20260129120001_remove_bachs_public_key
npx prisma migrate resolve --rolled-back 20260129120000_replace_paystack_with_bachs

# 3. Restart application
pm2 restart skillgap-api

# 4. Verify Paystack works
curl -X POST https://your-domain.com/api/payments/initialize \
  -H "Authorization: Bearer <test_jwt>" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","amount":1000}'
```

**Checklist:**
- [ ] Code reverted to previous stable version
- [ ] Migrations rolled back
- [ ] Application restarted
- [ ] Paystack deposits work
- [ ] Existing users unaffected
- [ ] Incident report created (root cause analysis)

---

## 📊 Monitoring Dashboard

### Metrics to Watch (First 24 Hours)

**Transaction Success Rates:**
- Paystack deposits: > 95% success rate
- Bachs deposits: N/A (not active yet)
- Withdrawals: > 90% success rate

**Error Rates:**
- 500 errors: < 0.1% of requests
- 401 webhook errors: 0% (signature verification)
- 409 amount mismatch: 0% (ledger/gateway sync)

**Performance:**
- API response time: < 500ms (p95)
- Webhook processing time: < 1000ms
- Database query time: < 100ms (p95)

**Alerts to Configure:**
- 🚨 Webhook 500 errors > 5 in 10 minutes
- 🚨 Deposit success rate < 90% (30 min window)
- 🚨 Withdrawal failure rate > 20% (30 min window)
- 🚨 Amount mismatch ConflictException > 1 in 1 hour

---

## 🎯 Success Criteria

### Deployment Considered Successful When:

- ✅ Application deployed without errors
- ✅ Database migrations applied successfully
- ✅ Paystack deposits still work (backward compatibility)
- ✅ Bachs webhook endpoint responds 200 OK
- ✅ No 500 errors in first hour
- ✅ No user balance corruption (audit transaction ledger)
- ✅ Support team reports no payment issues

### Next Steps After Successful Deployment:

1. **Monitor for 1 week** (Paystack remains active)
2. **Enable Bachs via admin API** (gradual rollout to 10% users)
3. **Monitor for 3-5 days** (compare Bachs vs Paystack metrics)
4. **Increase Bachs to 50%** (if metrics are good)
5. **Full migration to Bachs** (after 1-2 weeks of stability)
6. **Remove Paystack integration** (after 100% Bachs for 1 week)

---

## 📞 Emergency Contacts

**During Deployment Window:**
- Backend Team Lead: [Name] - [Phone]
- DevOps Engineer: [Name] - [Phone]
- Database Admin: [Name] - [Phone]

**Bachs Support:**
- Support Email: support@bachs.io
- Dashboard: https://dashboard.bachs.io
- Status Page: https://status.bachs.io

**Paystack Support** (for rollback):
- Support Email: support@paystack.com
- Dashboard: https://dashboard.paystack.com

---

## 📋 Final Approval

**Deployment Approved By:**

- [ ] Backend Team Lead: __________________ Date: __________
- [ ] DevOps Engineer: __________________ Date: __________
- [ ] Security Reviewer: __________________ Date: __________

**All Critical Blockers Resolved:**

- [ ] Webhook secret configured (not placeholder)
- [ ] Webhook URL registered in Bachs dashboard
- [ ] BachsGateway.verifyWebhook() fixed
- [ ] Sandbox testing passed (all flows work)

**Deployment Authorization:**

I confirm all pre-deployment checks are complete and approve production deployment.

**Name:** __________________  
**Role:** __________________  
**Signature:** __________________  
**Date:** __________________

---

**Next Review:** Post-deployment retrospective (within 48 hours)
