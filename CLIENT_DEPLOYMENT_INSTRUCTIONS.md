# 📦 Deployment Instructions for Client Team

**Project**: Skillgap Bachs Payment Integration v2.0.0  
**Deployed By**: Developer (via GitHub)  
**Client Action Required**: Yes - Run migrations on server

---

## 🎯 Overview

**What was delivered**:
- ✅ Code pushed to GitHub repository
- ✅ Complete Bachs payment integration
- ✅ Zero-downtime migration strategy
- ✅ Full documentation provided

**What you need to do**:
- ⚠️ **Run database migrations on your server** (Critical!)
- ⚠️ **Restart API server** after deployment
- ⚠️ **Deploy during low traffic** (2-5 AM recommended)

---

## 📋 Pre-Deployment Checklist

Before you start, ensure:
- [ ] You have SSH access to production server
- [ ] You have database backup capability
- [ ] PostgreSQL is running
- [ ] Redis is running
- [ ] You scheduled deployment during low traffic (2-5 AM recommended)
- [ ] You have pm2/process manager access
- [ ] You reviewed `VERSION.md` to understand changes

---

## 🚀 Deployment Steps (Execute on Server)

### **Step 1: Backup Database** ⚠️ **CRITICAL - DO NOT SKIP**

```bash
# SSH into your production server
ssh user@production-server.com

# Create database backup
pg_dump skillgap_production > /backups/backup_$(date +%Y%m%d_%H%M%S).sql

# Verify backup created
ls -lh /backups/backup_*.sql

# ✅ If you see the backup file with size > 0, proceed
```

**Why critical**: If anything goes wrong, you can restore from this backup.

---

### **Step 2: Pull Latest Code from GitHub**

```bash
# Navigate to your project directory
cd /path/to/skillgap/apps/api

# Pull latest code from GitHub
git pull origin main

# Or if using a specific branch:
# git pull origin feature/bachs-integration

# Expected output:
# Updating abc1234..def5678
# Fast-forward
#  13 files changed, 2500 insertions(+), 400 deletions(-)
```

**What this does**: Updates your server code with the new Bachs integration.

---

### **Step 3: Install New Dependencies**

```bash
# Still in /path/to/skillgap/apps/api directory
npm install

# This may take 2-5 minutes
# Expected output: "added X packages, audited Y packages"

# ✅ If you see "audited X packages", dependencies are installed
```

**What this does**: Installs the `@bachs/sdk` package and updates existing packages.

---

### **Step 4: Generate Prisma Client**

```bash
npx prisma generate

# Expected output:
# ✔ Generated Prisma Client (7.2.0) to ./src/generated/client

# ✅ If you see "Generated Prisma Client", proceed
```

**What this does**: Generates TypeScript types for your database schema.

---

### **Step 5: Run Database Migrations** ⚠️ **MOST CRITICAL STEP**

```bash
npx prisma migrate deploy

# Expected output:
# 2 migrations found in prisma/migrations
# 
# The following migration(s) have been applied:
# 
# migrations/
#   └─ 20260129120000_replace_paystack_with_bachs/
#      └─ migration.sql
#   └─ 20260130120000_add_payment_gateway_flag/
#      └─ migration.sql
# 
# All migrations have been successfully applied.

# ✅ If you see "successfully applied", migrations worked!
```

**What this does**: 
- Adds Bachs configuration columns to `system_settings` table
- Adds payment gateway feature flag
- **NO DATA IS DELETED** (only adds new columns)

**If you see errors**: STOP and contact developer immediately!

---

### **Step 6: Verify Migration Success**

```bash
# Check database has new columns
psql -U skillgap -d skillgap_production -c "\d system_settings"

# You should see these new columns:
# - paymentGateway
# - paymentGatewayChangedAt
# - paymentGatewayChangedBy
# - bachsSecretKey
# - bachsPublicKey
# - bachsWebhookSecret
# - bachsEnvironment
# - supportedCurrencies

# ✅ If you see these columns, migration successful!
```

---

### **Step 7: Restart API Server**

```bash
# Using pm2:
pm2 restart api

# Using systemd:
sudo systemctl restart skillgap-api

# Using Docker:
docker-compose restart api

# Wait 10-15 seconds for server to start
```

---

### **Step 8: Verify Deployment** ✅

```bash
# Health check
curl http://localhost:3500/health
# Expected: 200 OK response

# Check active payment gateway (should default to 'paystack')
curl http://localhost:3500/api/system-settings/active-payment-gateway
# Expected: { "gateway": "paystack" }

# Check logs for errors
pm2 logs api --lines 50
# Look for: "Nest application successfully started"
# Should NOT see: error messages

# ✅ If health check passes and no errors, deployment successful!
```

---

## 📊 Post-Deployment Verification

### **Immediate Tests** (5 minutes after deployment):

1. **Health Check**: ✅ Server responds
2. **Logs**: ✅ No error messages
3. **Active Gateway**: ✅ Returns 'paystack'
4. **User Actions**: ✅ Users can still make deposits/withdrawals

### **Within 1 Hour**:

Monitor these metrics:
- Error rate (should not increase)
- Response times (should stay normal)
- Transaction success rate (should stay same)
- User complaints (should be zero)

### **Within 24 Hours**:

- All metrics stable
- No unexpected errors
- Ready to plan Bachs testing

---

## 🚨 If Something Goes Wrong (Rollback)

### **Quick Rollback** (Revert Code):

```bash
# Stop server
pm2 stop api

# Revert to previous commit
cd /path/to/skillgap/apps/api
git log --oneline -5  # Find previous commit hash
git reset --hard <previous-commit-hash>

# Restart server
pm2 start api

# Server is now running old code (Paystack only)
```

### **Full Rollback** (Restore Database):

**⚠️ Only if database corruption occurs (very unlikely)**

```bash
# Stop server
pm2 stop api

# Restore database backup
psql -U skillgap -d skillgap_production < /backups/backup_YYYYMMDD_HHMMSS.sql

# Restart server
pm2 start api
```

---

## ✅ Success Criteria

**Deployment is successful when**:
1. ✅ Migrations applied without errors
2. ✅ Server starts successfully
3. ✅ Health check returns 200 OK
4. ✅ Active gateway is 'paystack'
5. ✅ Users can make deposits
6. ✅ Users can make withdrawals
7. ✅ No error rate increase

**Mark as complete when all 7 pass for 24 hours.**

---

## 📞 Support

**If you encounter issues**:
1. Check `DEPLOYMENT_GUIDE.md` for detailed troubleshooting
2. Review `VERSION.md` to understand what changed
3. Check application logs: `pm2 logs api`
4. Contact developer with error messages

**Common Issues**:
- "Module not found" → Run `npm install` again
- "Prisma not generated" → Run `npx prisma generate`
- "Migration failed" → Check database connection
- "Port in use" → Change PORT in .env

---

## 📋 Deployment Checklist

Print this and check off as you complete:

**Before Deployment**:
- [ ] Database backup created
- [ ] Low traffic time selected (2-5 AM)
- [ ] Team notified
- [ ] Reviewed deployment steps

**During Deployment**:
- [ ] Pulled latest code from GitHub
- [ ] Ran `npm install`
- [ ] Ran `npx prisma generate`
- [ ] Ran `npx prisma migrate deploy` ⚠️
- [ ] Restarted server
- [ ] Verified health check

**After Deployment**:
- [ ] Checked logs (no errors)
- [ ] Verified active gateway (paystack)
- [ ] Tested deposit flow
- [ ] Monitored for 1 hour
- [ ] Monitored for 24 hours

---

## 🎯 Timeline

**Recommended Schedule**:
```
Day 1, 2:00 AM:  Deploy code and run migrations
Day 1, 2:15 AM:  Verify deployment
Day 1, 2:30 AM:  Monitor for 30 minutes
Day 1, 3:00 AM:  Confirm stable or rollback
Day 2, 10:00 AM: Review metrics (24 hours later)
```

---

## 📚 Additional Documentation

For more details, see:
- `VERSION.md` - What changed
- `DEPLOYMENT_GUIDE.md` - Detailed deployment guide
- `TESTING_SUMMARY.md` - Testing results
- `LOCAL_TESTING_GUIDE.md` - Local testing (optional)

---

**Deployment Date**: _____________  
**Deployed By**: _____________  
**Migration Status**: ⬜ Success  ⬜ Failed  ⬜ Rollback  
**Server Status**: ⬜ Running  ⬜ Down  

---

**Questions or issues? Contact the developer who pushed this code.** 📞
