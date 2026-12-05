-- Phase 7 / plan 07-01 — additive region gating columns (D-07 / D-08 / D-09).
--
-- Additive only: this migration adds two columns to the existing
-- `system_settings` table and backfills legacy `users.country` display names to
-- ISO 3166-1 alpha-2. It does NOT drop, rename, or alter any pre-existing table
-- or column, and it adds no index.
--
-- `allowedCountries` stores ISO 3166-1 alpha-2 codes (D-09). An empty list while
-- `regionGatingEnabled` is true means allow-all (D-08 fail-open).
--
-- The trailing seed upserts the five target markets into the singleton `default`
-- row via INSERT ... ON CONFLICT: no prior migration inserts the `default` row
-- (it is created lazily by SystemSettingsService.getSettings() via upsert), so a
-- bare UPDATE could match zero rows on a fresh install and leave the seed
-- unwritten. `updatedAt` has no DB default (Prisma @updatedAt), so it is set
-- explicitly here.
--
-- `regionGatingEnabled` is deliberately left at its `false` default (D-08
-- fail-open): enabling the toggle is an explicit admin action after the store
-- console markets are reconciled (07-03 runbook).

-- AlterTable
ALTER TABLE "system_settings" ADD COLUMN "allowedCountries" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "system_settings" ADD COLUMN "regionGatingEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Data backfill (D-09): the only legacy value produced by code is the schema
-- default "Nigeria"; harmless no-op if absent.
UPDATE "users" SET "country" = 'NG' WHERE "country" = 'Nigeria';

-- Seed the target-market allow-list into the singleton row (creating it when
-- absent, refreshing it when present). `regionGatingEnabled` stays at its
-- `false` default (D-08).
INSERT INTO "system_settings" ("id", "updatedAt", "allowedCountries")
VALUES ('default', now(), ARRAY['NG','US','GB','CA','GH']::TEXT[])
ON CONFLICT ("id") DO UPDATE SET "allowedCountries" = EXCLUDED."allowedCountries";
