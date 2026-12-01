-- Migration: Add payment gateway feature flag
-- Phase 1A: Enable admin to switch between Paystack and Bachs
-- 
-- Strategy: Add a flag to control which gateway is active. During transition,
-- both gateways remain operational, but only one handles NEW transactions.
-- After migration is complete, Paystack columns can be removed in a future migration.

-- Add payment gateway selection flag
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "paymentGateway" TEXT DEFAULT 'paystack' CHECK ("paymentGateway" IN ('paystack', 'bachs'));

-- Add timestamp for tracking when gateway was last changed
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "paymentGatewayChangedAt" TIMESTAMP;

-- Add field to track who changed the gateway (audit trail)
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "paymentGatewayChangedBy" TEXT;

-- Comments
COMMENT ON COLUMN "system_settings"."paymentGateway" IS 'Active payment gateway: paystack (legacy) or bachs (new). Controls which gateway processes NEW deposits/withdrawals.';
COMMENT ON COLUMN "system_settings"."paymentGatewayChangedAt" IS 'Timestamp of last gateway change (for audit and rollback tracking)';
COMMENT ON COLUMN "system_settings"."paymentGatewayChangedBy" IS 'User ID or email of admin who changed the gateway (audit trail)';

-- Create index for quick gateway lookups
CREATE INDEX IF NOT EXISTS "idx_system_settings_payment_gateway" ON "system_settings"("paymentGateway");

-- Update the default system_settings row if it exists (safe to run multiple times)
UPDATE "system_settings" 
SET 
  "paymentGateway" = 'paystack',
  "paymentGatewayChangedAt" = NOW(),
  "paymentGatewayChangedBy" = 'system-migration'
WHERE "id" = 'default' 
  AND "paymentGateway" IS NULL;
