-- Phase 6 / plan 06-02 — additive site contact/social settings (D-12/D-13/D-14/D-15).
--
-- Additive only: this migration adds six nullable TEXT columns to the existing
-- `system_settings` table. It does NOT drop, rename, or alter any pre-existing
-- table or column, and it adds no index. The values are non-secret plaintext
-- (never encrypted); the existing Paystack/Cloudinary encrypt branches are
-- untouched.
--
-- The trailing UPDATE seeds the D-15 shipped defaults into the existing
-- `default` row (the exact current website literals) so a fresh install's admin
-- card and the public read pre-populate rather than rendering empty. It is a
-- harmless no-op when no `default` row exists yet (affects zero rows).

-- AlterTable
ALTER TABLE "system_settings"
    ADD COLUMN "contactPhone"    TEXT,
    ADD COLUMN "contactEmail"    TEXT,
    ADD COLUMN "socialX"         TEXT,
    ADD COLUMN "socialInstagram" TEXT,
    ADD COLUMN "socialLinkedin"  TEXT,
    ADD COLUMN "socialTiktok"    TEXT;

-- Seed shipped current values into the singleton row (D-15).
UPDATE "system_settings"
SET "contactPhone"    = '+234 90 3972 8166',
    "contactEmail"    = 'mail@skillgap.co',
    "socialX"         = 'https://x.com/SkillgapCo',
    "socialInstagram" = 'https://instagram.com/skillgap.co',
    "socialLinkedin"  = 'https://linkedin.com/company/skillgap-co',
    "socialTiktok"    = 'https://www.tiktok.com/@skillgap.co?_r=1&_t=ZS-95MkOJmqO6p'
WHERE "id" = 'default';
