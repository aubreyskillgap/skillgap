-- CreateTable
CREATE TABLE "contest_chat_messages" (
    "id" TEXT NOT NULL,
    "contestId" TEXT NOT NULL,
    "userId" TEXT,
    "message" TEXT,
    "attachments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "replyToId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contest_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contest_chat_messages_contestId_idx" ON "contest_chat_messages"("contestId");

-- CreateIndex
CREATE INDEX "contest_chat_messages_userId_idx" ON "contest_chat_messages"("userId");

-- CreateIndex
CREATE INDEX "contest_chat_messages_createdAt_idx" ON "contest_chat_messages"("createdAt");

-- AddForeignKey
ALTER TABLE "contest_chat_messages" ADD CONSTRAINT "contest_chat_messages_contestId_fkey" FOREIGN KEY ("contestId") REFERENCES "contests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_chat_messages" ADD CONSTRAINT "contest_chat_messages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_chat_messages" ADD CONSTRAINT "contest_chat_messages_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "contest_chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
