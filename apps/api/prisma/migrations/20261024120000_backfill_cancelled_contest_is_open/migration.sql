-- Backfill: cancelled contests must not still advertise themselves as open.
--
-- `cancelContest` (and the decline->cancel branch) used to write only
-- `state = 'cancelled'`, leaving `isOpen = true`. Every public list query keys
-- on `isOpen`, so those rows kept appearing in the Arena list / Highest Stake
-- row, and the contest detail rendered a "Cancelled" badge next to an "Open"
-- chip. The write paths now clear `isOpen` in the same transaction; the public
-- queries additionally exclude `state = 'cancelled'` at read time.
--
-- This data-only migration brings already-cancelled rows in line with the new
-- write shape. It is idempotent, touches only `isOpen`, and deliberately does
-- NOT set `settled` (settlement is a payout concept, not a cancellation one).
UPDATE "contests"
SET "isOpen" = false
WHERE "state" = 'cancelled'
  AND "isOpen" = true;
