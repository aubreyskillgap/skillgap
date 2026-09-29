---
name: skillgap-money-settlement
description: Use when touching balances, deposits, withdrawals, escrow, payouts, contest settlement, or vote-driven payouts in Skillgap (apps/api payments, contests, services). Covers idempotency, guarded state transitions, Decimal-for-money, transaction boundaries, and the known payout/double-credit bugs.
---

# Skillgap — money & settlement invariants

This is the highest-risk area in the codebase. Read this before editing it.

Primary files:
- `apps/api/src/modules/payments/payments.service.ts` (617 lines, god service)
- `apps/api/src/modules/contests/contests.service.ts` (1566 lines)
- `apps/api/src/modules/contests/services/voting.service.ts`
- `apps/api/prisma/schema.prisma` (money columns)

## Invariants (non-negotiable)

1. **No `Float` for money.** New columns are `Decimal @db.Decimal(p, s)` or integer minor units. Existing `Float` columns are a known defect — migrate them in a dedicated phase, don't extend them.
2. **Every credit/debit is idempotent.** Dedupe on a unique gateway reference or a dedicated idempotency key. A retried webhook or duplicate verify must not move money twice.
3. **State transitions are guarded.** Claim the transition atomically before acting:
   ```ts
   const { count } = await tx.transaction.updateMany({
     where: { id, status: 'pending' },
     data: { status: 'success' },
   });
   if (count !== 1) return; // someone else already processed it
   ```
   Never check a flag outside the transaction that mutates (`settleContest` currently does — known bug).
4. **No side effects inside `$transaction`.** No email, no push, no analytics inside a transaction. Commit, then enqueue (`MailService` → BullMQ `email` queue) or emit socket events after.
5. **Ownership is checked.** Finalize/verify/withdraw must assert the transaction belongs to `req.user.sub`. Recipient listings must be scoped to the caller.
6. **External calls have timeouts.** Wrap Paystack `fetch` calls with `AbortController` + retry/backoff; never hold a DB transaction open across a network call.

## Known defects — fix, do not replicate

- **Payout uses `tx` closure instead of the `client` parameter** — `apps/api/src/modules/contests/contests.service.ts` ~lines 1300–1412 (`performPayout`). Direct administrative settlement throws `Cannot read properties of undefined (reading 'user')`. Fix: replace `tx.` with `client.` inside `performPayout`.
- **Deposit double-credit** — `payments.service.ts` ~83–139. `findFirst({ reference, status: 'pending' })` is not atomic and `Transaction.reference` is nullable/non-unique/unindexed. Fix: a conditional `updateMany` (credit only when `count === 1`) plus a dedicated idempotency key — add `paymentReference String? @unique` to `Transaction` and populate it only on deposit/withdrawal write paths. Do **not** add `@@unique([reference])`: `reference` intentionally holds duplicate `settle_*`/`escrow_refund_*`/`escrow_accept_*` values and must stay untouched.
- **Duplicate vote race → HTTP 500** — `voting.service.ts` ~56–67. Duplicate check reads pre-transaction state; DB `@@unique([contestId, voterId])` rejects with raw Prisma `P2002`. Fix: catch `P2002` → `ConflictException`.
- **Concurrent settlement** — `settleContest` checks `settled` outside the payout transaction (~1259–1273); two callers can both enter `executePayout`. Fix with a guarded `updateMany` on `settled: false`.
- **Raw Paystack payloads logged** — `payments.service.ts` ~159, 282, 299, 636, 690. Delete; log reference IDs via `Logger` only.

## Transaction patterns

```ts
// Read + guarded write in ONE transaction
await this.prisma.$transaction(async (tx) => {
  const { count } = await tx.transaction.updateMany({
    where: { id, status: 'pending' },
    data: { status: 'success' },
  });
  if (count !== 1) throw new ConflictException('Already processed');
  await tx.user.update({
    where: { id: userId },
    data: { balance: { increment: amount } },  // atomic increment, not read-then-set
  });
});
// side effects AFTER commit
await this.mailService.queueMail(...);
```

- Prefer `{ increment: n }` / `{ decrement: n }` over read → compute → write.
- Type transaction clients as `Prisma.TransactionClient`, never `any`.
- Keep transactions short; they default to a 15s timeout.

## Schema/index dependencies

These fixes require migrations (see `skillgap-db-change`):
- `paymentReference String? @unique` on `Transaction` (dedicated deposit/withdrawal idempotency key — **not** `reference`, which is intentionally non-unique); index on `Transaction.status`.
- Indexes on `Contest.hostId`, `Contest.opponentId`, `Contest.state`, `UserSession.userId`.

## Checklist

- [ ] Money is `Decimal`/integer, not `Float`
- [ ] Operation is idempotent (unique key or guarded transition)
- [ ] Transition claimed atomically; `count === 1` verified before crediting
- [ ] No email/push/socket side effects inside `$transaction`
- [ ] Ownership/role check present on the endpoint
- [ ] External calls have timeout + retry; not inside a transaction
- [ ] Balance changes use atomic `increment`/`decrement`
- [ ] Regression test added for concurrent/repeat execution
