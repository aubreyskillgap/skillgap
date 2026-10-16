import { IS_REGION_GATED_KEY } from '../decorators/region-gated.decorator';
import { PaymentsController } from '../../modules/payments/payments.controller';
import { ContestsController } from '../../modules/contests/contests.controller';

/**
 * Phase 7 / D-05 — money-route `@RegionGated()` coverage guard.
 *
 * This is a DB-FREE Jest UNIT spec (`rootDir: src`, `testRegex: .*\.spec\.ts$`),
 * deliberately NOT wrapped in `describeDb`: the D-05 coverage guarantee must
 * execute unconditionally, so it never self-skips when `DATABASE_URL_TEST` is
 * unset. No `createTestApp`, no `TestingModule`, no database — it only imports
 * the two controller classes and reads real handler metadata.
 *
 * The enumerated route list below IS THE CONTRACT. It is CONTROLLER-SCOPED: it
 * introspects `PaymentsController` and `ContestsController` ONLY. A money route
 * added to ANY OTHER controller is NOT auto-detected — it MUST be added to this
 * enumerated list explicitly (Pitfall 11). Enforcing presence/absence through
 * `Reflect.getMetadata` (not a hand-maintained boolean) means a money handler
 * that forgets `@RegionGated()` fails this suite.
 *
 * Enforcement scope is D-04 (money-moving operations only): payments
 * `initialize`/`verify`/`createRecipient`/`withdraw`/`transfer`/`finalizeWithdrawal`
 * plus contest money operations `create`/`accept` (escrow debits) and
 * `vote`/`settle` (payout triggers — CR-01). Reads/browse stay open so a
 * disallowed-region user can still browse.
 *
 * Both controllers are imported at module scope; that pulls in their sibling
 * service imports and (for contests) a module-level `diskStorage(...)` call.
 * This is side-effect-free for a unit test — no DB or DI is booted.
 */

type Proto = Record<string, unknown>;

/** Money handlers that MUST carry `@RegionGated()`. */
const PAYMENTS_MONEY_HANDLERS = [
  'initialize',
  'verify',
  'createRecipient',
  'withdraw',
  'transfer',
  'finalizeWithdrawal',
] as const;

/** Webhook + read handlers that MUST NOT carry `@RegionGated()`. */
const PAYMENTS_UNGATED_HANDLERS = [
  'handleWebhook',
  'getRecipients',
  'verifyWithdrawal',
  'listBanks',
  'resolveAccount',
  'getSavedAccounts',
  'deleteSavedAccount',
] as const;

/**
 * Contest handlers that MUST carry `@RegionGated()`.
 *
 * CR-01: `vote` and `settle` are money-moving, not reads. Both reach
 * `ContestsService.executePayout` (escrow -> winner balance):
 *   - `settle` -> `settleContest` -> `executePayout` (with no region check of
 *     its own — only that the winner is an accepted participant).
 *   - `vote` -> `VotingService.castVote` -> `evaluateVotes` -> `executePayout`
 *     on a 1v1 self-vote, a team-captain cross-vote, or an absolute-majority.
 * Gating only `create`/`accept` left the payout triggers open, so a
 * disallowed-region user could move money while the guard's denial message
 * claimed money movement was disabled.
 */
const CONTESTS_MONEY_HANDLERS = [
  'create',
  'accept',
  'vote',
  'settle',
] as const;

/**
 * Contest reads + non-payout handlers that MUST NOT carry `@RegionGated()`.
 *
 * WR-01 (reviewed decision): `update`/`decline`/`cancel` DO write
 * `User.balance`, but only to REFUND the user's own already-held stake
 * (`balance: { increment }` for a released stake / `{ decrement }` for a
 * re-staked one) — they do not initiate a payout from escrow. Blocking them
 * would trap the staked funds of a disallowed-region user (they could neither
 * update, decline, nor cancel to reclaim their stake). Per D-06 admins bypass
 * the gate, so operators can still force these through. The exemption is
 * therefore a deliberate scope decision, not an oversight — keep it documented
 * here so a future reviewer does not "fix" it back open accidentally.
 */
const CONTESTS_UNGATED_HANDLERS = [
  'update',
  'getUserContests',
  'getHighestStakes',
  'getPublicContests',
  'getPreview',
  'getOne',
  'decline',
  'cancel',
  'start',
  'acceptReferee',
  'declineReferee',
  'getVotes',
  'dispute',
  'getDispute',
] as const;

/** Read `@RegionGated()` metadata from a controller handler; `=== true` only. */
function isRegionGated(proto: Proto, name: string): boolean {
  const handler = proto[name];
  expect(typeof handler).toBe('function'); // a renamed handler fails loudly
  return Reflect.getMetadata(IS_REGION_GATED_KEY, handler as object) === true;
}

describe('money-route @RegionGated() coverage (D-05)', () => {
  describe('PaymentsController (controller-scoped contract)', () => {
    const proto = PaymentsController.prototype as unknown as Proto;

    it.each(PAYMENTS_MONEY_HANDLERS)('gates the money handler %s', (name) => {
      expect(isRegionGated(proto, name)).toBe(true);
    });

    it.each(PAYMENTS_UNGATED_HANDLERS)(
      'leaves the webhook/read handler %s ungated',
      (name) => {
        expect(isRegionGated(proto, name)).toBe(false);
      },
    );
  });

  describe('ContestsController (controller-scoped contract)', () => {
    const proto = ContestsController.prototype as unknown as Proto;

    it.each(CONTESTS_MONEY_HANDLERS)(
      'gates the stake-moving handler %s',
      (name) => {
        expect(isRegionGated(proto, name)).toBe(true);
      },
    );

    it.each(CONTESTS_UNGATED_HANDLERS)(
      'leaves the read/settle/refund handler %s ungated',
      (name) => {
        expect(isRegionGated(proto, name)).toBe(false);
      },
    );
  });
});
