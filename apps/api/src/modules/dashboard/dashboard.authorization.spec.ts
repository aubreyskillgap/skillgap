import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../permissions/decorators/permissions.decorator';
import { DashboardController } from './dashboard.controller';

/**
 * Phase 8 / SEC-03 / D-11 — dashboard controller permission-metadata contract.
 *
 * This is a DB-FREE Jest UNIT spec (`rootDir: src`, `testRegex: .*\.spec\.ts$`),
 * deliberately NOT wrapped in `describeDb`: the SEC-03 route-gate guarantee must
 * execute unconditionally, so it never self-skips when `DATABASE_URL_TEST` is
 * unset. No `TestingModule`, no `createTestApp`, no database — it imports the
 * controller class and reads real decorator metadata off its prototype.
 *
 * Metadata is resolved with
 * `new Reflector().getAllAndOverride(PERMISSIONS_KEY, [handler, DashboardController])`
 * — the SAME resolution the runtime guard uses (`permissions.guard.ts:10-13`,
 * `getAllAndOverride([handler, class])`, where the handler value overrides the
 * class value). `DashboardController` carries NO class-level `@Permissions`
 * today, so handler-only metadata currently equals the effective metadata;
 * reading via `getAllAndOverride` keeps this spec in lockstep with the guard, so
 * a future class-level `@Permissions` that would change the effective gate also
 * fails it (review finding 08-02-cycle2).
 *
 * The enumerated handler list below IS THE CONTRACT: a renamed/removed handler
 * fails loudly (`required` asserts the property is a function), and any
 * deliberate permission change must update this spec.
 */

type Proto = Record<string, unknown>;

const reflector = new Reflector();

/**
 * Read the effective `@Permissions` metadata for a handler, mirroring the guard.
 * Returns `undefined` when no metadata is present (the guard treats that as
 * "open"), so an accidental decorator removal surfaces as a mismatch, not a pass.
 */
function required(proto: Proto, name: string): string[] | undefined {
  const handler = proto[name];
  expect(typeof handler).toBe('function'); // a renamed/removed handler fails loudly
  return reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
    handler as Function,
    DashboardController,
  ]);
}

describe('dashboard controller @Permissions metadata (SEC-03 / D-11)', () => {
  const proto = DashboardController.prototype as unknown as Proto;

  it("gates GET /dashboard/summary with ['view dashboard']", () => {
    expect(required(proto, 'getSummary')).toEqual(['view dashboard']);
  });

  // Locks every sibling handler's exact permission array so activating the
  // summary gate cannot silently disturb another route's gate.
  it.each<[string, string[]]>([
    ['getPlayers', ['manage players']],
    ['getAdmins', ['manage admins']],
    ['getRolesPermissionsSummary', ['manage admins', 'manage roles', 'manage permissions']],
    ['getPlayerStats', ['manage players']],
    ['getPlayerById', ['manage players']],
    ['updatePlayerStatus', ['manage players']],
    ['suspendAdmin', ['manage admins']],
    ['removeAdmin', ['manage admins']],
    ['getAdminById', ['manage admins']],
    ['updateAdmin', ['manage admins']],
  ])('locks the permission gate for %s', (name, permissions) => {
    expect(required(proto, name)).toEqual(permissions);
  });
});
