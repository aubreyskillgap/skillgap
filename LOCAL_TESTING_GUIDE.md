# 🧪 Local Testing Guide - Skillgap Bachs Integration

**Goal**: Test the payment gateway integration on your local machine  
**Time Required**: 30-45 minutes setup + testing  
**Prerequisites**: Docker Desktop OR PostgreSQL + Redis installed

---

## 🎯 Two Options for Local Testing

### **Option A: Using Docker** (Recommended - Easiest)
### **Option B: Manual Setup** (PostgreSQL + Redis manually)

---

## 📦 Option A: Docker Setup (Recommended)

### **Prerequisites**:
- Docker Desktop installed ([download](https://www.docker.com/products/docker-desktop/))

### **Step 1: Create docker-compose.yml**

Create this file in `updated-repo/`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: skillgap-postgres-test
    environment:
      POSTGRES_USER: skillgap
      POSTGRES_PASSWORD: skillgap123
      POSTGRES_DB: skillgap_test
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    container_name: skillgap-redis-test
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

volumes:
  postgres_data:
  redis_data:
```

### **Step 2: Start Infrastructure**

```bash
# In updated-repo/ directory
docker-compose up -d

# Verify containers are running
docker ps
# Should show: skillgap-postgres-test and skillgap-redis-test
```

### **Step 3: Configure Environment**

Update `apps/api/.env`:

```bash
# Database (Local Docker)
DATABASE_URL=postgresql://skillgap:skillgap123@localhost:5432/skillgap_test

# Redis (Local Docker)
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT Secrets (use test secrets for local)
JWT_ACCESS_SECRET=local-test-access-secret-12345
JWT_REFRESH_SECRET=local-test-refresh-secret-67890

# Bachs (Sandbox)
BACHS_SECRET_KEY=sk_sandbox_63aa386b_9ec5SB2TOiDieRAfZyf_yNXWWjTPLSP_t5IHsBnyYAA
BACHS_PUBLIC_KEY=pk_sandbox_placeholder
BACHS_WEBHOOK_SECRET=whsec_sandbox_placeholder
BACHS_ENVIRONMENT=sandbox
BACHS_SUPPORTED_CURRENCIES=NGN

# System Settings Encryption
SETTINGS_ENCRYPTION_KEY=local-test-encryption-key-32-characters

# Server
PORT=3500
WEBSITE_URL=http://localhost:3001
```

### **Step 4: Run Migrations**

```bash
cd apps/api

# Generate Prisma client
npm run prisma:generate

# Apply all migrations
npx prisma migrate deploy

# Verify migrations
npx prisma studio
# Opens http://localhost:5555 - Check SystemSettings table exists
```

### **Step 5: Start API Server**

```bash
# In apps/api directory
npm run start:dev

# Expected output:
# [Nest] LOG [NestApplication] Nest application successfully started
# [Nest] LOG Server running on http://localhost:3500
```

### **Step 6: Test Endpoints**

```bash
# Health check
curl http://localhost:3500/health
# Expected: 200 OK

# Check active payment gateway (requires auth, may 401)
curl http://localhost:3500/api/system-settings/active-payment-gateway
# Expected: { "gateway": "paystack" } or 401 Unauthorized

# List banks (requires auth)
curl http://localhost:3500/api/payments/banks \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## 🔧 Option B: Manual Setup (Without Docker)

### **Prerequisites**:
- PostgreSQL 14+ installed
- Redis 6+ installed
- Node.js 20+ installed

### **Step 1: Install PostgreSQL**

**Windows**:
```bash
# Download from https://www.postgresql.org/download/windows/
# Or use Chocolatey:
choco install postgresql
```

**Create Database**:
```sql
-- Open pgAdmin or psql
CREATE DATABASE skillgap_test;
CREATE USER skillgap WITH PASSWORD 'skillgap123';
GRANT ALL PRIVILEGES ON DATABASE skillgap_test TO skillgap;
```

### **Step 2: Install Redis**

**Windows**:
```bash
# Download from https://github.com/microsoftarchive/redis/releases
# Or use WSL2:
wsl --install
wsl
sudo apt update && sudo apt install redis-server
redis-server
```

### **Step 3: Configure & Run**

Follow Steps 3-6 from Option A above with same commands.

---

## 🧪 Testing Checklist

### **1. API Startup** ✅
```bash
npm run start:dev

# Success indicators:
✅ No compilation errors
✅ "Nest application successfully started"
✅ Server listens on http://localhost:3500
✅ No database connection errors
```

### **2. Database Migrations** ✅
```bash
npx prisma studio

# Verify tables exist:
✅ SystemSettings table with Bachs columns
✅ Transaction table
✅ User table
✅ BankAccount table
```

### **3. Gateway Selection** ✅
```bash
# Should default to Paystack
curl http://localhost:3500/api/system-settings/active-payment-gateway

# Expected: { "gateway": "paystack" }
```

### **4. Create Test User** (For Full Testing)

You'll need a test JWT token. Options:

**Option A: Use Existing Account**
- Login via mobile app or website
- Copy JWT token from browser DevTools (Application → Local Storage)

**Option B: Create Test Account via Prisma**
```bash
npx prisma studio
# Navigate to User table
# Create user manually
# Then generate JWT token (see JWT generation script below)
```

**Option C: JWT Generation Script**

Create `apps/api/scripts/generate-test-jwt.ts`:

```typescript
import { JwtService } from '@nestjs/jwt';

const jwtService = new JwtService({
  secret: 'local-test-access-secret-12345',
});

const payload = {
  sub: 'test-user-id-12345',
  email: 'test@example.com',
  permissions: ['manage settings', 'manage payments'],
};

const token = jwtService.sign(payload, { expiresIn: '7d' });
console.log('\n🔑 Test JWT Token:\n');
console.log(token);
console.log('\n✅ Expires in 7 days\n');
```

Run:
```bash
npx ts-node scripts/generate-test-jwt.ts
```

### **5. Test Deposit Flow** ✅

```bash
# Initialize deposit (Paystack default)
curl -X POST http://localhost:3500/api/payments/initialize \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "amount": 1000
  }'

# Expected: Paystack authorization URL returned
# {
#   "status": true,
#   "data": {
#     "authorization_url": "https://checkout.paystack.com/...",
#     "reference": "..."
#   }
# }
```

### **6. Test Gateway Switching** ✅

```bash
# Switch to Bachs
curl -X POST http://localhost:3500/api/system-settings/payment-gateway \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "gateway": "bachs",
    "bachsSecretKey": "sk_sandbox_63aa386b_9ec5SB2TOiDieRAfZyf_yNXWWjTPLSP_t5IHsBnyYAA",
    "bachsPublicKey": "pk_sandbox_placeholder",
    "bachsWebhookSecret": "whsec_sandbox_placeholder"
  }'

# Expected: { "success": true, "gateway": "bachs" }

# Now initialize deposit again (should use Bachs)
curl -X POST http://localhost:3500/api/payments/initialize \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "amount": 1000
  }'

# Expected: Bachs checkout session URL returned
```

### **7. Test Bank Operations** ✅

```bash
# List banks
curl http://localhost:3500/api/payments/banks \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Expected: Array of banks (from active gateway)

# Resolve account
curl -X POST http://localhost:3500/api/payments/resolve-account \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "accountNumber": "0123456789",
    "bankCode": "058"
  }'

# Expected: Account name or error if invalid
```

---

## 🚨 Common Issues & Solutions

### **Issue 1: "Database connection failed"**
```bash
# Check PostgreSQL is running
docker ps  # (if using Docker)
# OR
pg_isready  # (if manual install)

# Verify DATABASE_URL in .env is correct
# Format: postgresql://USER:PASSWORD@HOST:PORT/DATABASE
```

### **Issue 2: "Redis connection failed"**
```bash
# Check Redis is running
docker ps  # (if using Docker)
# OR
redis-cli ping  # Should return "PONG"

# Verify REDIS_HOST and REDIS_PORT in .env
```

### **Issue 3: "Prisma Client not generated"**
```bash
cd apps/api
npm run prisma:generate
# This creates the Prisma client from your schema
```

### **Issue 4: "Module @bachs/sdk not found"**
```bash
cd apps/api
npm install
# Reinstall all dependencies including @bachs/sdk
```

### **Issue 5: "Port 3500 already in use"**
```bash
# Change PORT in .env to something else
PORT=3501

# Or kill existing process
# Windows:
netstat -ano | findstr :3500
taskkill /PID <PID> /F
```

---

## 📊 Testing Verification Matrix

| Test | Command | Expected Result | Status |
|------|---------|----------------|--------|
| **Install Dependencies** | `npm install` | No errors | ⏳ |
| **Generate Prisma** | `npm run prisma:generate` | Client generated | ⏳ |
| **Run Migrations** | `npx prisma migrate deploy` | 2 migrations applied | ⏳ |
| **Start API** | `npm run start:dev` | Server starts on :3500 | ⏳ |
| **Health Check** | `curl /health` | 200 OK | ⏳ |
| **Default Gateway** | Check active gateway | Returns 'paystack' | ⏳ |
| **Initialize Deposit** | POST /initialize | Paystack URL | ⏳ |
| **Switch Gateway** | POST /payment-gateway | Success response | ⏳ |
| **Initialize with Bachs** | POST /initialize | Bachs URL | ⏳ |
| **List Banks** | GET /banks | Array of banks | ⏳ |

---

## 🎓 What You're Testing

### **1. Code Compilation** ✅
- TypeScript compiles without errors
- All imports resolve correctly
- No syntax errors

### **2. Database Integration** ✅
- Migrations apply successfully
- Prisma generates client
- Tables created correctly

### **3. Gateway Routing** ✅
- Defaults to Paystack
- Can switch to Bachs
- Operations route correctly

### **4. API Endpoints** ✅
- All endpoints respond
- Authentication works
- Error handling functions

---

## 🔐 Security Notes for Local Testing

**Local Environment Only**:
- Use test secrets (not production!)
- Database is local only
- API key is Bachs sandbox (safe)
- No real money involved

**Clean Up After Testing**:
```bash
# Stop Docker containers
docker-compose down

# Remove test data (optional)
docker volume rm skillgap_postgres_data skillgap_redis_data
```

---

## ✅ Success Criteria

Your local testing is successful when:
- ✅ API starts without errors
- ✅ Database migrations apply
- ✅ Can initialize deposits
- ✅ Can switch between gateways
- ✅ Banks API returns data
- ✅ No console errors

---

## 🚀 After Local Testing

Once local testing passes:
1. ✅ Code is verified working
2. ✅ Ready for staging deployment
3. ✅ Confident for production release

---

**Local testing validates that the code works before deploying to production!** 🎯
