-- Chat notification deep-link target (follow-up to phase 04 private chat).
--
-- A `type = 'chat'` notification carries no `contestId`/`transactionId`, so the
-- mobile in-app row had nothing to route to and fell through to a non-existent
-- path. Store the peer's user id on the row so the tap can open
-- `/(tabs)/mainApp/chat/<senderId>` (the same route the OS-push `data.url`
-- already uses).
--
-- Additive only: nullable column, no default. No index: the column is only ever
-- read with its owning notification row.

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN "senderId" TEXT;

-- Backfill pre-existing chat notifications so they deep-link to the actual
-- conversation instead of the chats-list fallback.
--
-- Chat rows have no contestId/transactionId and store the sender's username in
-- `header` (chat.service.ts sets `header: message.sender.username`). Map it back
-- through `users.username` (@unique). LEFT JOIN + IS NULL keeps this idempotent
-- and a no-op where the sender renamed themselves since sending; those rows keep
-- the chats-list fallback rather than risking a wrong conversation.
UPDATE "notifications" AS n
SET "senderId" = u."id"
FROM "users" AS u
WHERE n."type" = 'chat'
  AND n."senderId" IS NULL
  AND n."header" = u."username";
