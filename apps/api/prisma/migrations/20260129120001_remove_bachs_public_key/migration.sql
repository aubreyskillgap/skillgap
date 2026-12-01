-- Migration: Remove bachsPublicKey (Bachs doesn't use public keys)
-- 
-- Context: Bachs only issues secret API keys (sk_sandbox_... or sk_live_...)
-- Unlike Stripe/Paystack, Bachs has no client-side "public key" concept.
-- All API calls must be made server-side with the secret key.

-- Remove the bachsPublicKey column
ALTER TABLE "system_settings" 
  DROP COLUMN IF EXISTS "bachsPublicKey";

-- Update comment on bachsSecretKey
COMMENT ON COLUMN "system_settings"."bachsSecretKey" IS 'Bachs API secret key (sk_sandbox_ or sk_live_). This is the ONLY key needed - Bachs has no public key.';
