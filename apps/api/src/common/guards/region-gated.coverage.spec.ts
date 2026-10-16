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
 * Enforcement scope is exactly D-04 (money-moving operations only): payments
 * `initialize`/`verify`/`createRecipient`/`withdraw`/`transfer`/`finalizeWithdrawal`
 * plus contest stake operations `create`/`accept`. Reads/browse stay open so a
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

/** Contest stake handlers that MUST carry `@RegionGated()`. */
const CONTESTS_MONEY_HANDLERS = ['create', 'accept'] as const;

/** Contest reads + settle/cancel/refund/referee/vote handlers that MUST NOT. */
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
  'settle',
  'acceptReferee',
  'declineReferee',
  'vote',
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
