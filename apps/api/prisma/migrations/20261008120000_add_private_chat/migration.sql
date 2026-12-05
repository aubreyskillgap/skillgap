-- Phase 4 / plan 04-01 — additive private 1:1 chat schema (D-01, D-02, D-05, D-18).
--
-- Additive only: this migration creates three new tables (`conversations`,
-- `conversation_participants`, `private_messages`), their indexes and their FK
-- constraints. It does NOT drop, rename, or alter any pre-existing table or
-- column (brownfield /api/v1 constraint, T-04-01).
--
-- `conversations.pairKey` is the DB-enforced normalized ordered pair (D-02) and
-- `private_messages.(senderId, clientId)` is the outbox-idempotency key; the
-- database is the single race-safe owner of both.
--
-- LOCK NOTE: the CREATE INDEX statements below are NON-CONCURRENT and take a
-- write-blocking lock on the new (empty) tables only. Prisma runs migrations
-- inside a transaction, so `CREATE INDEX CONCURRENTLY` is unavailable here
-- (RESEARCH Pitfall 9). The tables are created by this migration, so the lock
-- is on empty structures — apply in a maintenance window on production anyway.

-- CreateTable
CREATE TABLE "conversations" (
    "id" TEXT NOT NULL,
    "pairKey" TEXT NOT NULL,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_participants" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "lastReadAt" TIMESTAMP(3),
    "lastReadMessageId" TEXT,
    "hiddenAt" TIMESTAMP(3),

    CONSTRAINT "conversation_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private_messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "clientId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "private_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "conversations_pairKey_key" ON "conversations"("pairKey");

-- CreateIndex
CREATE INDEX "conversations_lastMessageAt_idx" ON "conversations"("lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_participants_conversationId_userId_key" ON "conversation_participants"("conversationId", "userId");

-- CreateIndex
CREATE INDEX "conversation_participants_userId_idx" ON "conversation_participants"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "private_messages_senderId_clientId_key" ON "private_messages"("senderId", "clientId");

-- CreateIndex
CREATE INDEX "private_messages_conversationId_createdAt_id_idx" ON "private_messages"("conversationId", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "private_messages" ADD CONSTRAINT "private_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "private_messages" ADD CONSTRAINT "private_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
