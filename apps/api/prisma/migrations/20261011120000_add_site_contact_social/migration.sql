-- Phase 6 / plan 06-02 — additive site contact/social settings (D-12/D-13/D-14/D-15).
--
-- Additive only: this migration adds six nullable TEXT columns to the existing
-- `system_settings` table. It does NOT drop, rename, or alter any pre-existing
-- table or column, and it adds no index. The values are non-secret plaintext
-- (never encrypted); the existing Paystack/Cloudinary encrypt branches are
-- untouched.
--
-- The trailing seed upserts the D-15 shipped defaults into the singleton
-- `default` row (the exact current website literals) so a fresh install's admin
-- card and the public read pre-populate rather than rendering empty.
--
-- It MUST be an INSERT ... ON CONFLICT rather than a bare UPDATE: no migration
-- inserts the `default` row (it is created lazily by
-- SystemSettingsService.getSettings() via upsert), so on a fresh install a bare
-- UPDATE would match zero rows and leave all six columns NULL — contradicting
-- D-15. `updatedAt` has no DB default (Prisma `@updatedAt`), so it is set
-- explicitly here.

-- AlterTable
ALTER TABLE "system_settings"
    ADD COLUMN "contactPhone"    TEXT,
    ADD COLUMN "contactEmail"    TEXT,
    ADD COLUMN "socialX"         TEXT,
    ADD COLUMN "socialInstagram" TEXT,
    ADD COLUMN "socialLinkedin"  TEXT,
    ADD COLUMN "socialTiktok"    TEXT;

-- Seed shipped current values into the singleton row (D-15), creating it when
-- absent (fresh install) and refreshing it when present.
INSERT INTO "system_settings" (
    "id", "updatedAt",
    "contactPhone", "contactEmail",
    "socialX", "socialInstagram", "socialLinkedin", "socialTiktok"
)
VALUES (
    'default', now(),
    '+234 90 3972 8166', 'mail@skillgap.co',
    'https://x.com/SkillgapCo', 'https://instagram.com/skillgap.co',
    'https://linkedin.com/company/skillgap-co',
    'https://www.tiktok.com/@skillgap.co?_r=1&_t=ZS-95MkOJmqO6p'
)
ON CONFLICT ("id") DO UPDATE SET
    "contactPhone"    = EXCLUDED."contactPhone",
    "contactEmail"    = EXCLUDED."contactEmail",
    "socialX"         = EXCLUDED."socialX",
    "socialInstagram" = EXCLUDED."socialInstagram",
    "socialLinkedin"  = EXCLUDED."socialLinkedin",
    "socialTiktok"    = EXCLUDED."socialTiktok";
