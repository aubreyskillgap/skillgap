# 🚀 Deployment Guide - Bachs Payment Integration

**Project**: Skillgap Payment Migration  
**Version**: 2.0.0  
**Target**: Production Server  
**Estimated Time**: 15-30 minutes  
**Downtime**: 0 minutes (rolling deployment)

---

## ⏰ DEPLOYMENT TIMING RECOMMENDATION

### **📅 Best Time to Deploy**: ✅

Deploy during **LOW TRAFFIC PERIODS** to minimize user impact:

**Recommended Times**:
- 🌙 **Late Night**: 2:00 AM - 5:00 AM (local time)
- 🏖️ **Weekend**: Saturday/Sunday early morning
- 📉 **Off-Peak**: Monitor your analytics for lowest traffic hours

**Why Low Traffic?**:
- Fewer active users if issues occur
- Time to monitor and rollback if needed
- Database migration won't interfere with active transactions
- Can test thoroughly before peak hours

**Example Schedule**:
```
Saturday 3:00 AM: Deploy to production
Saturday 3:15 AM: Verify deployment
Saturday 3:30 AM: Monitor for 30 minutes
Saturday 4:00 AM: Confirm stable or rollback
```

---

## 📋 Pre-Deployment Checklist

### **1. Backup** (Critical!)
```bash
# Backup database
pg_dump skillgap_production > backup_$(date +%Y%m%d_%H%M%S).sql

# Backup current code
cd /path/to/skillgap
tar -czf backup_code_$(date +%Y%m%d).tar.gz .

# Store backups in safe location
mv backup_* /backups/skillgap/
```

### **2. Verify Prerequisites** ✅
- [ ] PostgreSQL 14+ running
- [ ] Redis 6+ running
- [ ] Node.js 18+ installed
- [ ] pm2 or process manager configured
- [ ] Disk space sufficient (>1GB free)
- [ ] Backup completed successfully

### **3. Communication** 📢
- [ ] Notify team of deployment window
- [ ] Have rollback plan ready
- [ ] Keep monitoring dashboard open
- [ ] Have admin credentials ready

---

## 🎯 Deployment Methods

Choose **ONE** of these methods:

### **Method A: Git Pull** (If using Git)
### **Method B: ZIP Upload** (Recommended for this project)

---

## 📦 Method B: ZIP Upload Deployment (Recommended)

### **Step 1: Extract ZIP File**

```bash
# On your local machine, extract the ZIP
# Then upload to server via SCP/FTP

# OR on server directly:
cd /path/to/skillgap
unzip skillgap-bachs-integration.zip

# This extracts to: skillgap-bachs-integration/updated-repo/
```

### **Step 2: Backup Current Code**

```bash
# Move current code to backup
cd /path/to/skillgap
mv skillgap-api skillgap-api-backup-$(date +%Y%m%d)

# Move new code into place
mv skillgap-bachs-integration/updated-repo skillgap-api
cd skillgap-api
```

### **Step 3: Install Dependencies**

```bash
cd apps/api
npm install

# Wait for completion (may take 2-5 minutes)
# Should complete without errors
```

### **Step 4: Configure Environment**

```bash
# Copy .env from backup if needed
cp /path/to/skillgap-api-backup/.env apps/api/.env

# OR edit .env manually
nano apps/api/.env

# Add Bachs configuration:
BACHS_SECRET_KEY=sk_sandbox_63aa386b_9ec5SB2TOiDieRAfZyf_yNXWWjTPLSP_t5IHsBnyYAA
BACHS_PUBLIC_KEY=pk_sandbox_your_key_here
BACHS_WEBHOOK_SECRET=whsec_your_secret_here
BACHS_ENVIRONMENT=sandbox
BACHS_SUPPORTED_CURRENCIES=NGN
```

### **Step 5: Generate Prisma Client**

```bash
cd apps/api
npx prisma generate

# Expected output:
# ✔ Generated Prisma Client
```

### **Step 6: Run Database Migrations** ⚠️ **CRITICAL STEP**

```bash
# IMPORTANT: This modifies your database!
# Backup completed in Step 1? ✅ Then proceed:

cd apps/api
npx prisma migrate deploy

# Expected output:
# 2 migrations applied:
# ✔ 20260129120000_replace_paystack_with_bachs
# ✔ 20260130120000_add_payment_gateway_flag
```

**What This Does**:
- Adds `bachsSecretKey`, `bachsPublicKey`, etc. columns to `system_settings`
- Adds `paymentGateway` feature flag column
- **NO DATA IS DELETED** (additive only)
- **NO DOWNTIME** (columns added while app runs)

### **Step 7: Restart API Server**

```bash
# Using pm2:
pm2 restart api

# Using systemd:
sudo systemctl restart skillgap-api

# Using Docker:
docker-compose restart api

# Wait 10-15 seconds for startup
```

### **Step 8: Verify Deployment** ✅

```bash
# Health check
curl https://api.skillgap.co/health
# Expected: 200 OK

# Check active gateway (should be 'paystack')
curl https://api.skillgap.co/api/system-settings/active-payment-gateway
# Expected: { "gateway": "paystack" }

# Check logs
pm2 logs api --lines 50
# Look for:
# ✅ "Nest application successfully started"
# ✅ No error messages
# ✅ "BachsService" may appear (optional, only if Bachs key configured)
```

---

## 🧪 Post-Deployment Testing

### **Phase 1: Verify Existing Functionality** (5 minutes)

**Test that Paystack still works (default behavior)**:

```bash
# 1. Test deposit initialization
curl -X POST https://api.skillgap.co/api/payments/initialize \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "amount": 100
  }'

# Expected: Paystack authorization URL returned
# {
#   "status": true,
#   "data": {
#     "authorization_url": "https://checkout.paystack.com/...",
#     "reference": "..."
#   }
# }

# ✅ If this works, Paystack is still functional!
```

```bash
# 2. Test banks API
curl https://api.skillgap.co/api/payments/banks \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Expected: Array of Nigerian banks
# ✅ If this works, gateway routing is working!
```

```bash
# 3. Check error logs
pm2 logs api --lines 100 | grep -i error

# Expected: No new errors
# ✅ If no errors, deployment is stable!
```

### **Phase 2: Test Gateway Switching** (Optional - After Phase 1 passes)

**Switch to Bachs for testing** (can switch back anytime):

```bash
# Get admin JWT token
# (Login as admin user and copy token from browser DevTools)

# Switch to Bachs
curl -X POST https://api.skillgap.co/api/system-settings/payment-gateway \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "gateway": "bachs",
    "bachsSecretKey": "sk_sandbox_63aa386b_9ec5SB2TOiDieRAfZyf_yNXWWjTPLSP_t5IHsBnyYAA",
    "bachsPublicKey": "pk_sandbox_placeholder",
    "bachsWebhookSecret": "whsec_sandbox_placeholder"
  }'

# Expected: { "success": true, "gateway": "bachs" }

# Now test deposit initialization again
curl -X POST https://api.skillgap.co/api/payments/initialize \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "amount": 100
  }'

# Expected: Bachs checkout session URL
# {
#   "status": true,
#   "data": {
#     "authorization_url": "https://checkout.bachs.io/...",
#     "reference": "cs_..." # Bachs session ID
#   }
# }

# ✅ If this works, Bachs integration is functional!
```

---

## 🚨 Monitoring After Deployment

### **What to Monitor** (First 24 Hours)

```bash
# 1. API Logs
pm2 logs api --lines 200

# Watch for:
❌ "GatewayError"
❌ "Database connection failed"
❌ "Prisma"
❌ "timeout"
✅ "Payment initialized" (normal)
✅ "Webhook verified" (normal)

# 2. Error Rate
# Check your monitoring dashboard (Datadog, New Relic, etc.)
# Error rate should NOT increase

# 3. Response Times
# Average response time should remain same (< 200ms)

# 4. Database
# Check for connection pool exhaustion
# Check for slow queries

# 5. Redis
# Check for connection issues
# Memory usage should be stable
```

### **Success Indicators** ✅

After 1 hour:
- ✅ No increase in error rate
- ✅ Response times normal
- ✅ Users can make deposits (Paystack)
- ✅ Users can make withdrawals (Paystack)
- ✅ No customer complaints

After 24 hours:
- ✅ All metrics stable
- ✅ No unexpected errors
- ✅ Gateway switching works (if tested)
- ✅ Ready to plan Bachs full migration

---

## 🔄 Rollback Procedures

### **If Issues Occur** ⚠️

#### **Option 1: Switch Back to Paystack** (Instant - No Code Changes)

```bash
# If you switched to Bachs and having issues:
curl -X POST https://api.skillgap.co/api/system-settings/payment-gateway \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"gateway":"paystack"}'

# Takes effect immediately!
# No restart needed!
```

#### **Option 2: Restore Code** (Full Rollback)

```bash
# Stop API
pm2 stop api

# Restore backup code
cd /path/to/skillgap
rm -rf skillgap-api
mv skillgap-api-backup-YYYYMMDD skillgap-api

# Restart API
cd skillgap-api/apps/api
pm2 start

# Verify
curl https://api.skillgap.co/health
```

#### **Option 3: Restore Database** (Nuclear Option - Only if Database Corrupted)

```bash
# Stop API
pm2 stop api

# Restore database backup
psql skillgap_production < /backups/skillgap/backup_YYYYMMDD_HHMMSS.sql

# Restart API
pm2 start api
```

**When to Rollback**:
- 🚨 Error rate increases >50%
- 🚨 Database connection failures
- 🚨 Users cannot make deposits/withdrawals
- 🚨 Multiple customer complaints
- ⚠️ Minor issues → Switch to Paystack (Option 1)
- 🚨 Major issues → Full rollback (Option 2)

---

## 📊 Deployment Verification Checklist

### **Immediately After Deployment** (5 minutes)
- [ ] API health check passes (200 OK)
- [ ] No errors in logs
- [ ] Active gateway is 'paystack'
- [ ] Can initialize deposit (Paystack)
- [ ] Banks API returns data

### **Within 1 Hour**
- [ ] No increase in error rate
- [ ] Response times normal
- [ ] At least 5-10 successful transactions
- [ ] No customer support tickets

### **Within 24 Hours**
- [ ] All metrics stable
- [ ] Gateway switching tested (optional)
- [ ] Webhooks processing correctly
- [ ] Ready for Bachs migration planning

---

## 🎓 Understanding What Changed

### **For Non-Technical Team Members**:

**What was deployed**:
- New code that supports both Paystack AND Bachs
- By default, still uses Paystack (nothing changes for users)
- Admin can switch to Bachs when ready

**What users will see**:
- **Nothing different!** (unless admin switches to Bachs)
- Deposits work same way
- Withdrawals work same way
- Same payment flow

**Safety measures**:
- Code defaults to Paystack
- Can switch back instantly if issues
- Full backup taken before deployment
- Database changes are safe (additive only)

---

## 📞 Support & Escalation

### **If You Need Help**:

**Check Documentation First**:
1. `VERSION.md` - What changed
2. `TESTING_SUMMARY.md` - Testing results
3. `LOCAL_TESTING_GUIDE.md` - Local setup
4. This file - Deployment steps

**Common Issues**:
- "Module not found" → Run `npm install` again
- "Prisma client not generated" → Run `npx prisma generate`
- "Database error" → Check DATABASE_URL in .env
- "Port in use" → Change PORT in .env or kill existing process

**External Support**:
- **Bachs Support**: support@bachs.io
- **Bachs Docs**: https://docs.bachs.io
- **Bachs Dashboard**: https://dashboard.bachs.io

---

## ✅ Success Criteria

**Deployment is successful when**:
1. ✅ API starts without errors
2. ✅ Health check returns 200 OK
3. ✅ Active gateway is 'paystack'
4. ✅ Users can make deposits
5. ✅ Users can make withdrawals
6. ✅ No error rate increase
7. ✅ No customer complaints

**You can mark deployment as complete** when all 7 criteria are met for 24 hours.

---

## 🎯 Next Steps After Deployment

### **Short Term** (Week 1):
1. ✅ Monitor metrics daily
2. ✅ Verify no issues
3. ⏳ Complete Bachs KYC (if not done)
4. ⏳ Get production Bachs API keys

### **Medium Term** (Weeks 2-3):
1. ⏳ Test Bachs in sandbox (switch via admin API)
2. ⏳ Configure Bachs webhook URLs
3. ⏳ Test end-to-end deposit flow
4. ⏳ Test end-to-end withdrawal flow

### **Long Term** (Week 4+):
1. ⏳ Switch to Bachs for real users (gradual rollout)
2. ⏳ Monitor Bachs transactions
3. ⏳ Full migration to Bachs
4. ⏳ Optional: Remove Paystack (after stable 1-2 months)

---

## 🎉 Congratulations!

**If you've reached this point and all checks pass**:

✅ Deployment successful!  
✅ Zero downtime achieved!  
✅ Bachs integration ready!  
✅ Users unaffected!

**You can now**:
- Monitor for 24-48 hours
- Plan Bachs migration schedule
- Test Bachs when ready

---

**Deployment Date**: _____________  
**Deployed By**: _____________  
**Verification Time**: _____________  
**Status**: ⬜ Success  ⬜ Rollback  ⬜ Partial

---

**For questions or issues, refer to documentation or contact technical support.** 📞
