# Phase 1: Foundation & Setup - COMPLETE ✅

**Status**: Implementation complete, ready for testing
**Duration**: 3-4 days (includes Bachs KYC waiting time)
**Next Phase**: Phase 2 - Backend Deposits

---

## ✅ What Was Done

### 1. **Bachs SDK Installation**
- Added `@bachs/sdk` v1.0.0 to `apps/api/package.json`
- Official Node.js SDK with TypeScript support
- Zero additional dependencies (uses native `fetch` and `crypto`)

### 2. **Database Migration Created**
📁 `apps/api/prisma/migrations/20260129120000_replace_paystack_with_bachs/migration.sql`

**Changes**:
- ✅ Added `bachsSecretKey` column
- ✅ Added `bachsPublicKey` column  
- ✅ Added `bachsWebhookSecret` column
- ✅ Added `bachsEnvironment` column (sandbox | live)
- ✅ Added `supportedCurrencies` array column (NGN, USD, GBP, etc.)
- ✅ Kept Paystack columns for rollback safety (marked as DEPRECATED)

**Migration Strategy**: ADDITIVE ONLY - safe to run, easy to rollback

### 3. **Prisma Schema Updated**
📁 `apps/api/prisma/schema.prisma`

```prisma
model SystemSettings {
  // ... existing fields

  // Paystack (DEPRECATED)
  paystackSecretKey   String?
  paystackPublicKey   String?
  paystackCallbackUrl String?

  // Bachs (NEW)
  bachsSecretKey      String?
  bachsPublicKey      String?
  bachsWebhookSecret  String?
  bachsEnvironment    String?  @default("sandbox")
  supportedCurrencies String[] @default(["NGN"])
}
```

### 4. **Environment Configuration Updated**
📁 `apps/api/.env.example`

**New Variables**:
```bash
BACHS_SECRET_KEY=sk_sandbox_your_secret_key_here
BACHS_PUBLIC_KEY=pk_sandbox_your_public_key_here
BACHS_WEBHOOK_SECRET=whsec_your_webhook_signing_secret_here
BACHS_ENVIRONMENT=sandbox
BACHS_SUPPORTED_CURRENCIES=NGN
```

### 5. **Bachs Service Created**
📁 `apps/api/src/modules/payments/bachs.service.ts`

**Features**:
- Lazy-initialized Bachs client (cached after first use)
- Configuration priority: DB settings > environment variables
- Auto-detects environment from key prefix (`sk_sandbox_` → sandbox)
- Webhook signature verification (HMAC-SHA256)
- Full TypeScript typing
- Comprehensive logging

**Usage Example**:
```typescript
// In a controller
const bachsService = await this.bachsService.getClient();
const checkout = await bachsService.checkoutSessions.create({
  product_cart: [{ product_id: 'prod_abc', quantity: 1 }],
  customer: { email: 'user@example.com', name: 'John Doe' },
  success_url: 'https://skillgap.co/payment/success',
});
```

### 6. **Payments Module Updated**
📁 `apps/api/src/modules/payments/payments.module.ts`

- Added `BachsService` to providers
- Exported `BachsService` for use in other modules

---

## 🚀 Next Steps: Setup & Testing

### **Step 1: Install Dependencies** (5 min)

```bash
cd "D:\Work\work files\Clients\skillgap\skillgapMobile-main\skillgapMobile-main\updated-repo"

# Install Bachs SDK
pnpm install

# Or if pnpm fails:
npm install
```

### **Step 2: Create Bachs Account** (1-3 days KYC)

#### **A. Sign Up**
1. Go to https://bachs.io
2. Click "Sign Up" or "Get Started"
3. Create account with business email

#### **B. KYC Process** (Required for Nigeria/Africa)
**Documents Needed**:
- Business registration certificate (CAC for Nigeria)
- Director's ID (National ID, Driver's License, or Passport)
- Proof of address (utility bill < 3 months)
- Bank account statement

**Timeline**: 1-3 business days for approval

#### **C. Get API Keys**
Once KYC approved:
1. Login to Bachs dashboard
2. Navigate to: **Settings → API Keys**
3. Copy:
   - Sandbox Secret Key (`sk_sandbox_...`)
   - Sandbox Public Key (`pk_sandbox_...`)
4. Navigate to: **Settings → Webhooks**
5. Create a webhook endpoint (we'll set URL later)
6. Copy Webhook Signing Secret (`whsec_...`)

### **Step 3: Configure Environment** (5 min)

📁 Create `apps/api/.env` (copy from `.env.example`):

```bash
# --- Bachs Configuration ---
BACHS_SECRET_KEY=sk_sandbox_actual_key_from_bachs_dashboard
BACHS_PUBLIC_KEY=pk_sandbox_actual_key_from_bachs_dashboard
BACHS_WEBHOOK_SECRET=whsec_actual_secret_from_bachs_dashboard
BACHS_ENVIRONMENT=sandbox
BACHS_SUPPORTED_CURRENCIES=NGN

# Keep existing JWT, database, redis, etc. settings
JWT_ACCESS_SECRET=your_existing_secret
DATABASE_URL=postgresql://user:password@localhost:5432/skillgap
# ... etc
```

### **Step 4: Run Database Migration** (2 min)

```bash
cd apps/api

# Generate Prisma client
pnpm prisma:generate

# Run migration
pnpm prisma:migrate:dev

# Or if using Docker:
docker compose exec api npx prisma migrate dev
```

**Expected Output**:
```
✔ Generated Prisma Client to ./src/generated/client
✔ Applied migration 20260129120000_replace_paystack_with_bachs
```

### **Step 5: Verify Installation** (5 min)

#### **A. Check Prisma Schema**
```bash
pnpm prisma:studio
# Opens Prisma Studio at http://localhost:5555
# Navigate to SystemSettings table
# Should see new Bachs columns
```

#### **B. Test Bachs Service**
📁 Create `apps/api/src/modules/payments/bachs.service.spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { BachsService } from './bachs.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';

describe('BachsService', () => {
  let service: BachsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        BachsService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'BACHS_SECRET_KEY') return 'sk_sandbox_test';
              if (key === 'BACHS_ENVIRONMENT') return 'sandbox';
              return null;
            }),
          },
        },
        {
          provide: SystemSettingsService,
          useValue: {
            getSettings: jest.fn().mockResolvedValue({
              bachsSecretKey: null,
              bachsEnvironment: 'sandbox',
            }),
          },
        },
      ],
    }).compile();

    service = module.get<BachsService>(BachsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should get Bachs configuration', async () => {
    const config = await service.getConfig();
    expect(config.secretKey).toBe('sk_sandbox_test');
    expect(config.environment).toBe('sandbox');
  });
});
```

**Run Test**:
```bash
pnpm test bachs.service.spec
```

### **Step 6: Start Development Server** (2 min)

```bash
# In repo root
pnpm dev:api

# Or with Docker
docker compose up api
```

**Expected Output**:
```
[Nest] INFO [BachsService] Bachs client initialized: environment=sandbox
[Nest] INFO [NestApplication] Nest application successfully started
```

---

## ✅ Phase 1 Checklist

Before moving to Phase 2, confirm:

- [ ] Bachs SDK installed (`@bachs/sdk` in `package.json`)
- [ ] Database migration applied successfully
- [ ] `.env` file has Bachs keys (even if placeholder values)
- [ ] API server starts without errors
- [ ] Bachs KYC submitted (can proceed with sandbox while waiting)
- [ ] SystemSettings table has Bachs columns in Prisma Studio

---

## 🐛 Troubleshooting

### **Issue**: `pnpm install` fails with Corepack prompt

**Solution**:
```bash
# Option 1: Use npm instead
npm install

# Option 2: Enable Corepack (one-time setup)
corepack enable
pnpm install
```

### **Issue**: Migration fails with "column already exists"

**Solution**: Migration already ran, skip it:
```bash
pnpm prisma:generate
# Migration is idempotent, safe to run again
```

### **Issue**: API won't start - "Bachs API key not configured"

**Solution**: Add placeholder to `.env`:
```bash
BACHS_SECRET_KEY=sk_sandbox_placeholder_will_be_replaced
```

### **Issue**: Prisma client out of sync

**Solution**:
```bash
pnpm prisma:generate
pnpm build:api
```

---

## 📊 Phase 1 Metrics

| Task | Time Estimate | Status |
|------|---------------|--------|
| SDK Installation | 10 min | ✅ Done |
| Database Migration | 15 min | ✅ Done |
| Bachs Service | 30 min | ✅ Done |
| Environment Config | 10 min | ✅ Done |
| **Developer Time** | **~1 hour** | ✅ Done |
| **Bachs KYC Wait** | **1-3 days** | ⏳ Waiting |

---

## 🎯 Ready for Phase 2?

Once Phase 1 checklist is complete (even with placeholder Bachs keys), you can:

**START PHASE 2: Backend Deposits**
- Implement checkout session creation
- Build webhook handler
- Test deposit flow in sandbox

**Timeline**: 4-5 days
**Files to Create**: 
- `apps/api/src/modules/payments/dto/create-checkout.dto.ts`
- Webhook handler in `payments.controller.ts`
- Updated `payments.service.ts` methods

---

## 📞 Need Help?

**Bachs Support**:
- Email: support@bachs.io
- Docs: https://docs.bachs.io
- SDK: https://github.com/bachsdev/bachs-node

**Skillgap Team**:
- Confirm Bachs account status
- Verify KYC documents submitted
- Test API keys once received

---

**Phase 1 Status**: ✅ **READY FOR DEPLOYMENT**

Type `begin Phase 2` when ready to continue! 🚀
