-- Migration: Replace Paystack credentials with Bachs
-- Phase 1: Add Bachs fields, deprecate Paystack fields (but keep for rollback safety)
-- 
-- Strategy: Additive changes only. We ADD Bachs fields without dropping Paystack
-- fields yet, allowing for a gradual migration and easy rollback if needed.

-- Add Bachs API credentials to SystemSettings
ALTER TABLE "system_settings" 
  ADD COLUMN IF NOT EXISTS "bachsSecretKey" TEXT,
  ADD COLUMN IF NOT EXISTS "bachsWebhookSecret" TEXT,
  ADD COLUMN IF NOT EXISTS "bachsEnvironment" TEXT DEFAULT 'sandbox' CHECK ("bachsEnvironment" IN ('sandbox', 'live'));

-- Add Bachs-specific currency settings (Bachs supports multi-currency)
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "supportedCurrencies" TEXT[] DEFAULT ARRAY['NGN']::TEXT[];

-- Comment on migration approach
COMMENT ON COLUMN "system_settings"."bachsSecretKey" IS 'Bachs API secret key (sk_sandbox_ or sk_live_). This is the ONLY key - Bachs has no public key.';
COMMENT ON COLUMN "system_settings"."bachsWebhookSecret" IS 'Bachs webhook signing secret (whsec_...)';
COMMENT ON COLUMN "system_settings"."bachsEnvironment" IS 'Bachs environment: sandbox or live (auto-detected from API key prefix)';
COMMENT ON COLUMN "system_settings"."supportedCurrencies" IS 'Array of ISO currency codes supported by Bachs (NGN, USD, GBP, etc.)';

-- Mark Paystack fields as deprecated (but don't remove them yet for rollback safety)
COMMENT ON COLUMN "system_settings"."paystackSecretKey" IS 'DEPRECATED: Use bachsSecretKey instead';
COMMENT ON COLUMN "system_settings"."paystackCallbackUrl" IS 'DEPRECATED: Bachs uses success_url/return_url per checkout';
