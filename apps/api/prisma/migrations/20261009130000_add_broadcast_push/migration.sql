-- Phase 5 / plan 05-01 — additive broadcast push schema (D-10/D-17/D-18/D-19).
--
-- Additive only: this migration creates three new tables (`push_tokens`,
-- `broadcasts`, `broadcast_recipients`), their indexes and FK constraints. It
-- does NOT drop, rename, or alter any pre-existing table or column. Keep
-- `users.expoPushToken` for shipped mobile builds (C1/D-19).
--
-- REQUIRES PostgreSQL 13+ (built-in `gen_random_uuid()`) or the `pgcrypto`
-- extension on older servers. The backfill below uses `gen_random_uuid()` and
-- will fail loudly rather than silently on an unsupported database.
--
-- LOCK NOTE: the CREATE INDEX statements below are NON-CONCURRENT and take a
-- write-blocking lock on the new (empty) tables only. Prisma runs migrations
-- inside a transaction, so `CREATE INDEX CONCURRENTLY` is unavailable here.
-- Apply in a maintenance window on production.

-- CreateTable
CREATE TABLE "push_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'unknown',
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "push_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "broadcasts" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "imageUrl" TEXT,
    "segment" TEXT NOT NULL,
    "pickedUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "scheduledAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "recipientCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "broadcasts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "broadcast_recipients" (
    "id" TEXT NOT NULL,
    "broadcastId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "receiptId" TEXT,
    "error" TEXT,
    "receiptCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "broadcast_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_tokens_token_key" ON "push_tokens"("token");

-- CreateIndex
CREATE INDEX "push_tokens_userId_idx" ON "push_tokens"("userId");

-- CreateIndex
CREATE INDEX "broadcasts_status_idx" ON "broadcasts"("status");

-- CreateIndex
CREATE INDEX "broadcasts_createdAt_idx" ON "broadcasts"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "broadcast_recipients_broadcastId_token_key" ON "broadcast_recipients"("broadcastId", "token");

-- CreateIndex
CREATE INDEX "broadcast_recipients_broadcastId_status_idx" ON "broadcast_recipients"("broadcastId", "status");

-- CreateIndex
CREATE INDEX "broadcast_recipients_receiptId_idx" ON "broadcast_recipients"("receiptId");

-- AddForeignKey
ALTER TABLE "push_tokens" ADD CONSTRAINT "push_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "broadcast_recipients" ADD CONSTRAINT "broadcast_recipients_broadcastId_fkey" FOREIGN KEY ("broadcastId") REFERENCES "broadcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Idempotent data backfill (D-18/D-19): every non-empty legacy token becomes a
-- PushToken row exactly once. Re-running changes no row count (ON CONFLICT).
INSERT INTO "push_tokens" ("id","userId","token","platform","lastSeenAt","createdAt","updatedAt")
SELECT gen_random_uuid()::text, u."id", u."expoPushToken", 'unknown', now(), now(), now()
FROM "users" u
WHERE u."expoPushToken" IS NOT NULL AND u."expoPushToken" <> ''
ON CONFLICT ("token") DO NOTHING;

-- Permission seed for the existing live DB (D-21). seed.ts only runs on a fresh
-- DB; this makes `manage notifications` present on a brownfield database too.
INSERT INTO "permissions" ("id","name") VALUES (gen_random_uuid()::text, 'manage notifications')
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role_permissions" ("roleId","permissionId")
SELECT r."id", p."id"
FROM "roles" r, "permissions" p
WHERE r."name" IN ('super admin','admin') AND p."name" = 'manage notifications'
ON CONFLICT DO NOTHING;
