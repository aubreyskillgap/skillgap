-- Phase 1 / plan 01-04 (D-07 revised) — enforce the deposit/withdrawal idempotency key.
--
-- Applied ONLY after the backfill/repair migration (`<ts>_backfill_payment_reference`):
-- at this point every duplicate `reference` group among payment rows has exactly one
-- non-null `paymentReference`, so the index build cannot fail on a duplicate.
--
-- A plain (non-CONCURRENT) `CREATE UNIQUE INDEX` is used deliberately: Prisma wraps
-- each migration in a transaction, where `CREATE INDEX CONCURRENTLY` is illegal
-- (Pitfall 3). It takes an ACCESS EXCLUSIVE lock for its duration — schedule it in a
-- low-traffic window. Multiple NULLs are permitted (PostgreSQL unique-index semantics),
-- so `reference`-only settlement/escrow/transfer history stays NULL and unaffected.
--
-- `reference` is intentionally NOT unique — it holds by-design duplicates
-- (`settle_<contestId>` / `escrow_refund_<contestId>` / `escrow_accept_<contestId>`).

-- CreateIndex
CREATE UNIQUE INDEX "transactions_paymentReference_key" ON "transactions"("paymentReference");
