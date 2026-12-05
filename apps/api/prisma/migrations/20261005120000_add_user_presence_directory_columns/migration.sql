-- Phase 3 / plan 03-01 — additive presence + directory columns and the mixed-direction
-- directory ordering index (D-06, D-19, D-20, D-22).
--
-- Additive only: two columns are added with NOT NULL DEFAULT (metadata-only on
-- PostgreSQL 11+), a one-time behavior-preserving backfill sets `openToContest`
-- from the `preferences` JSON, and the composite index matches the directory
-- ORDER BY (isOnline DESC, openToContest DESC, lastActiveAt DESC, id ASC).
--
-- LOCK NOTE (review M5): the CREATE INDEX below is NON-CONCURRENT and takes a
-- write-blocking lock on the live `users` table. Prisma runs migrations inside a
-- transaction, so `CREATE INDEX CONCURRENTLY` is not available here. Apply this
-- migration in a maintenance window on production; it is safe on the disposable
-- test DB first.

-- 1) New columns (the NOT NULL DEFAULTs make ADD COLUMN metadata-only on PG 11+).
ALTER TABLE "users" ADD COLUMN "isOnline" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "openToContest" BOOLEAN NOT NULL DEFAULT true;

-- 2) D-19/D-20: behavior-preserving backfill. Compare the JSON value as TEXT
--    (never a boolean cast) so a malformed/odd value cannot abort the migration, and
--    narrow with WHERE so only rows that actually differ are rewritten — the
--    ADD COLUMN DEFAULT true already covers the rest. Anything other than the
--    explicit string 'false' stays true, matching the mobile `?? true` default.
UPDATE "users"
SET "openToContest" = false
WHERE (preferences ->> 'openToContest') = 'false';

-- 3) D-22: index the directory ORDER BY prefix. Mixed directions are required —
--    a backward scan reverses every column, so `id` must stay ASC. Prisma's
--    schema cannot express NULLS LAST, so this index is lastActiveAt DESC
--    NULLS FIRST while the query orders NULLS LAST; Postgres may add a small
--    Sort for the nullable tail (correctness unaffected — plan review L1).
CREATE INDEX "users_directory_order_idx"
  ON "users" ("isOnline" DESC, "openToContest" DESC, "lastActiveAt" DESC, "id" ASC);
