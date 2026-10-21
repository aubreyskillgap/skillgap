-- Private chat media (follow-up to plan 04-01 / CHAT-04).
--
-- Additive only: private messages can now carry uploaded media URLs. The
-- existing `body` column stays NOT NULL; attachment-only messages persist an
-- empty body. Existing rows backfill to an empty array via the column default.
--
-- LOCK NOTE: adding a column with a constant default is a metadata-only change
-- on PostgreSQL 11+ (no table rewrite). No index is required because attachments
-- are always read with their owning message row.

-- AlterTable
ALTER TABLE "private_messages" ADD COLUMN "attachments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
