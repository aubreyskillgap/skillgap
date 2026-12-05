# Bachs Payment Gateway - Deployment Checklist

## ✅ Completed Steps

### 1. Code Integration
- ✅ BachsService created for SDK client management
- ✅ BachsGateway implements PaymentGateway interface
- ✅ GatewayFactory routes between Paystack/Bachs
- ✅ PaymentsService updated to use gateway abstraction
- ✅ Webhook handler supports both gateways
- ✅ @bachs/sdk package added to dependencies
- ✅ Docker images built successfully

### 2. Database Schema
- ✅ SystemSettings has `paymentGateway` field
- ✅ Bachs credential fields added (bachsSecretKey, bachsWebhookSecret, etc.)
- ✅ Migrations already applied
- ✅ No pending schema changes needed

---

## 🎯 Next Steps: Configuration & Testing

### Step 1: Configure Bachs Credentials in Database

You need to add Bachs API credentials to the SystemSettings table.

#### Option A: Via Admin API (Recommended)

```bash
# Get your admin JWT token first
curl -X POST https://your-api.com/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-password"}'

# Then update system settings
curl -X PUT https://your-api.com/system-settings \
  -H "Authorization: Bearer YOUR_ADMIN_JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "paymentGateway": "bachs",
    "bachsSecretKey": "sk_sandbox_YOUR_BACHS_SECRET_KEY",
    "bachsWebhookSecret": "whsec_YOUR_WEBHOOK_SECRET",
    "bachsEnvironment": "sandbox"
  }'
```

#### Option B: Direct Database Update (Alternative)

```sql
UPDATE "SystemSettings"
SET 
  "paymentGateway" = 'bachs',
  "bachsSecretKey" = 'sk_sandbox_YOUR_BACHS_SECRET_KEY',
  "bachsWebhookSecret" = 'whsec_YOUR_WEBHOOK_SECRET',
  "bachsEnvironment" = 'sandbox',
  "paymentGatewayChangedAt" = NOW(),
  "paymentGatewayChangedBy" = 'admin'
WHERE id = 1;
```

**Important**: Replace placeholder values with your actual Bachs credentials from the Bachs dashboard.

---

### Step 2: Get Bachs API Credentials

1. **Sign up/Login to Bachs Dashboard**
   - Go to https://dashboard.bachs.com (or your Bachs dashboard URL)
   - Create an account or sign in

2. **Get Sandbox Credentials**
   - Navigate to API Keys section
   - Copy your **Sandbox Secret Key** (starts with `sk_sandbox_`)
   - Copy your **Webhook Secret** (starts with `whsec_`)

3. **Configure Webhook Endpoint**
   - In Bachs dashboard, go to Webhooks settings
   - Add webhook URL: `https://your-api.com/payments/webhook`
   - Select events to subscribe to:
     - ✅ `checkout.session.completed`
     - ✅ `payout.succeeded`
     - ✅ `payout.failed`
     - ✅ `payout.canceled`

---

### Step 3: Test the Integration

Use the **Postman collection** we created earlier to test all endpoints.

#### A. Test Deposit Flow (Payment In)

```bash
# 1. Create a checkout session
curl -X POST https://your-api.com/payments/initialize \
  -H "Authorization: Bearer USER_JWT" \
  -H "Content-Type: application/json" \
  -d '{"amount": 1000}'

# Response will include:
# - reference: checkout session ID
# - authorizationUrl: redirect user here
# - accessCode: checkout session ID

# 2. User completes payment at authorizationUrl

# 3. Webhook will be called automatically by Bachs

# 4. Verify the deposit
curl -X GET https://your-api.com/payments/verify/REFERENCE \
  -H "Authorization: Bearer USER_JWT"
```

#### B. Test Withdrawal Flow (Payment Out)

```bash
# 1. Get list of banks
curl -X GET https://your-api.com/payments/banks?country=NG \
  -H "Authorization: Bearer USER_JWT"

# 2. Resolve bank account
curl -X POST https://your-api.com/payments/resolve-account \
  -H "Authorization: Bearer USER_JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "accountNumber": "0123456789",
    "bankCode": "058"
  }'

# 3. Initiate withdrawal
curl -X POST https://your-api.com/payments/withdraw \
  -H "Authorization: Bearer USER_JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 500,
    "accountNumber": "0123456789",
    "bankCode": "058"
  }'

# 4. Check withdrawal status
curl -X GET https://your-api.com/transactions/TRANSACTION_ID \
  -H "Authorization: Bearer USER_JWT"
```

#### C. Test Webhook Locally (Optional)

If testing locally, use ngrok to expose your server:

```bash
# Install ngrok if not already installed
# Download from https://ngrok.com/download

# Expose your local API
ngrok http 3500

# Update Bachs webhook URL to your ngrok URL
# Example: https://abc123.ngrok.io/payments/webhook
```

---

### Step 4: Monitor and Verify

#### Check Application Logs

```bash
# View API logs
docker logs skillgap-api -f --tail=100

# Look for:
# - "BachsService initialized with environment: sandbox"
# - "Active payment gateway: bachs"
# - "Bachs checkout session created: checkout_xxx"
# - "Webhook verified successfully"
```

#### Check Database Records

```sql
-- Verify transactions are being created
SELECT * FROM "Transaction" 
WHERE "createdAt" > NOW() - INTERVAL '1 hour'
ORDER BY "createdAt" DESC
LIMIT 10;

-- Check payment references match Bachs format
SELECT "paymentReference", "type", "status", "amount"
FROM "Transaction"
WHERE "paymentReference" LIKE 'checkout_%'
   OR "paymentReference" LIKE 'payout_%';

-- Verify webhook events
SELECT * FROM "AuditLog"
WHERE "action" LIKE '%webhook%'
ORDER BY "createdAt" DESC
LIMIT 20;
```

---

### Step 5: Switch Between Gateways (Testing)

You can switch back to Paystack or toggle between gateways:

```bash
# Switch to Paystack
curl -X PUT https://your-api.com/system-settings \
  -H "Authorization: Bearer ADMIN_JWT" \
  -H "Content-Type: application/json" \
  -d '{"paymentGateway": "paystack"}'

# Switch back to Bachs
curl -X PUT https://your-api.com/system-settings \
  -H "Authorization: Bearer ADMIN_JWT" \
  -H "Content-Type: application/json" \
  -d '{"paymentGateway": "bachs"}'
```

The system will immediately start using the selected gateway for new transactions.

---

## 🚨 Important Security Notes

### 1. Environment Variables (Alternative to Database)

For better security, you can also use environment variables:

```bash
# In your .env file or Docker environment
BACHS_SECRET_KEY=sk_sandbox_your_secret_key
BACHS_WEBHOOK_SECRET=whsec_your_webhook_secret
BACHS_ENVIRONMENT=sandbox
```

The system will use environment variables if database values are not set.

### 2. Production Credentials

When going to production:

```bash
# Update to production credentials
{
  "paymentGateway": "bachs",
  "bachsSecretKey": "sk_live_YOUR_PRODUCTION_KEY",
  "bachsWebhookSecret": "whsec_YOUR_PRODUCTION_SECRET",
  "bachsEnvironment": "live"
}
```

**Warning**: Never commit production credentials to Git!

### 3. Webhook Security

The system automatically:
- ✅ Verifies HMAC-SHA256 signatures
- ✅ Uses constant-time comparison (prevents timing attacks)
- ✅ Validates timestamp (prevents replay attacks)
- ✅ Checks event structure

---

## 📊 Testing Checklist

Use this checklist to verify everything works:

### Deposit Flow
- [ ] User can initiate deposit
- [ ] Checkout URL is generated correctly
- [ ] User is redirected to Bachs payment page
- [ ] Payment completion triggers webhook
- [ ] Webhook signature is verified
- [ ] User balance is updated correctly
- [ ] Transaction record is created
- [ ] User receives notification/email

### Withdrawal Flow
- [ ] Banks list API returns Nigerian banks
- [ ] Account resolution validates account numbers
- [ ] Withdrawal request creates payout
- [ ] Payout status can be checked
- [ ] Payout completion triggers webhook
- [ ] User balance is debited correctly
- [ ] Transaction record shows net amount and fee
- [ ] User receives confirmation

### Gateway Switching
- [ ] Can switch from Paystack to Bachs via API
- [ ] New transactions use the selected gateway
- [ ] Old transactions remain unaffected
- [ ] Can switch back to Paystack if needed
- [ ] Logs show which gateway is active

### Error Handling
- [ ] Invalid credentials show clear error
- [ ] Network failures are logged
- [ ] Duplicate webhooks are ignored (idempotency)
- [ ] Invalid signatures are rejected
- [ ] User sees meaningful error messages

---

## 🎉 When Everything Works

You'll see:

1. **Deposits**: Users can fund wallets using Bachs checkout
2. **Withdrawals**: Users can cash out to Nigerian bank accounts
3. **Webhooks**: Real-time payment status updates
4. **Switching**: Seamless fallback to Paystack if needed
5. **Monitoring**: Clear logs and transaction records

---

## 📚 Additional Resources

- **API Testing Guide**: `BACHS_API_TESTING.md`
- **Webhook Setup Guide**: `WEBHOOK_SETUP_GUIDE.md`
- **Phase 2 Progress**: `PHASE_2_PROGRESS.md`
- **Docker Build Fix**: `DOCKER_BUILD_FIX.md`

- **Postman Collection**: Already created in your workspace
  - Collection: "Bachs Payment Gateway API Tests"
  - Environment: "Bachs Gateway Test Environment"

---

## 🆘 Troubleshooting

### "Cannot find module '@bachs/sdk'"
✅ **Fixed**: Package added to package.json and lockfile updated

### "Webhook signature verification failed"
- Check `bachsWebhookSecret` matches Bachs dashboard
- Verify webhook URL is correct in Bachs settings
- Check server logs for detailed error message

### "BachsConfigError: No API key provided"
- Add `bachsSecretKey` to SystemSettings table
- Or set `BACHS_SECRET_KEY` environment variable

### "Network timeout"
- Check server can reach Bachs API (firewall/proxy)
- Verify API endpoint is correct
- Check Bachs service status

### Deposits work but withdrawals fail
- Verify you have balance in Bachs account
- Check destination account is valid (use resolve endpoint)
- Review payout creation logs for specific error

---

**Current Status**: ✅ BUILD SUCCESSFUL - Ready for configuration and testing  
**Next Action**: Configure Bachs credentials in database/environment  
**Then**: Run test transactions using Postman collection  

**Deployment Date**: November 29, 2026
