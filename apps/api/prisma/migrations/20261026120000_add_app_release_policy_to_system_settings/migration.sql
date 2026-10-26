-- Quick task 261026-k07 — dashboard-managed mobile release policy.
--
-- Additive only: four nullable TEXT columns on the existing singleton
-- `system_settings` table. No index, no rename, no drop, no data seed.
--
-- NULL is the intended post-migration state: the read path
-- (SystemSettingsService.getAppVersionPolicy) falls back to the existing
-- APP_LATEST_VERSION / APP_MIN_VERSION / APP_IOS_UPDATE_URL /
-- APP_ANDROID_UPDATE_URL env values, which preserves today's behaviour
-- byte-for-byte until an admin saves a value from the dashboard.

ALTER TABLE "system_settings"
    ADD COLUMN "appLatestVersion"    TEXT,
    ADD COLUMN "appMinimumVersion"   TEXT,
    ADD COLUMN "appIosUpdateUrl"     TEXT,
    ADD COLUMN "appAndroidUpdateUrl" TEXT;
