-- Migration: Add Bachs feature flags
-- Phase 1A: Add feature flags to control Bachs deployment
--
-- Strategy: Add flags to gradually roll out Bachs functionality
-- while maintaining Paystack as the default.

-- Add useBachsForDeposits flag
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "useBachsForDeposits" BOOLEAN DEFAULT FALSE;

-- Add useBachsForWithdrawals flag  
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "useBachsForWithdrawals" BOOLEAN DEFAULT FALSE;

-- Add bachsRolloutPercentage flag (0-100)
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "bachsRolloutPercentage" INTEGER DEFAULT 0;

-- Add comments explaining the feature flags
COMMENT ON COLUMN "system_settings"."useBachsForDeposits" IS 'Enable Bachs for deposit transactions (default: false = use Paystack)';
COMMENT ON COLUMN "system_settings"."useBachsForWithdrawals" IS 'Enable Bachs for withdrawal transactions (default: false = use Paystack)';
COMMENT ON COLUMN "system_settings"."bachsRolloutPercentage" IS 'Percentage of users to enable Bachs for (0-100, default 0 = no users)';
