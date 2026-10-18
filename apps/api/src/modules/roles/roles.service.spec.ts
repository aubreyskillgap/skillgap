import { ForbiddenException } from '@nestjs/common';
import { RolesService } from './roles.service';
import type { PrismaService } from 'src/prisma/prisma.service';
import type { EventsGateway } from '../events/events.gateway';

/**
 * Phase 8 / ME-03 — DB-FREE unit spec (rootDir `src`, `testRegex .*\.spec\.ts$`).
 *
 * Deliberately NOT wrapped in `describeDb`: the session-invalidation guarantee
 * must execute unconditionally, so it never self-skips when `DATABASE_URL_TEST`
 * is unset (review LO-08). The DB-backed counterpart lives in
 * `test/admin-provisioning.e2e-spec.ts` (it asserts a real `user_session` row is
 * deleted); this spec asserts the calls the service makes, with a mocked
 * `PrismaService`.
 *
 * A role replacement/revocation changes the effective role + permission claim
 * set, but `JwtAuthGuard` authorizes from the token claims and does not validate
 * `sid`. Deleting the user's sessions is what forces the refresh path to
 * re-derive a clean claim set from the DB.
 */
const USER_ID = 'user-1';

function createTx() {
  return {
    userRole: {
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest
        .fn()
        .mockResolvedValue({ userId: USER_ID, roleId: 'role-new' }),
      delete: jest
        .fn()
        .mockResolvedValue({ userId: USER_ID, roleId: 'role-admin' }),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    userPermission: {
      upsert: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    permission: {
      upsert: jest.fn().mockResolvedValue({ id: 'perm-view-dashboard' }),
      findUnique: jest.fn().mockResolvedValue({ id: 'perm-view-dashboard' }),
    },
    userSession: {
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

function createHarness() {
  const tx = createTx();
  const prisma = {
    role: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    userRole: { findUnique: jest.fn() },
    $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const eventsGateway = { emitToUser: jest.fn() };
  const service = new RolesService(
    prisma as unknown as PrismaService,
    eventsGateway as unknown as EventsGateway,
  );
  return { service, prisma, tx, eventsGateway };
}

describe('RolesService — ME-03 live-credential invalidation', () => {
  it('invalidates every live session when a role replacement demotes an admin', async () => {
    const { service, prisma, tx } = createHarness();
    prisma.role.findUnique.mockResolvedValue({ id: 'role-user', name: 'user' });
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      roles: [{ role: { name: 'admin' } }],
    });

    await service.assignRoleToUser({ userId: USER_ID, roleName: 'user' });

    expect(tx.userSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER_ID },
    });
  });

  it('invalidates every live session when a role is revoked', async () => {
    const { service, prisma, tx } = createHarness();
    prisma.role.findUnique.mockResolvedValue({
      id: 'role-admin',
      name: 'admin',
    });
    prisma.user.findUnique.mockResolvedValue({ id: USER_ID });
    prisma.userRole.findUnique.mockResolvedValue({
      userId: USER_ID,
      roleId: 'role-admin',
    });

    await service.revokeRoleFromUser({ userId: USER_ID, roleName: 'admin' });

    expect(tx.userSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER_ID },
    });
  });

  it('invalidates sessions on the early-return path when a stale default grant is revoked', async () => {
    const { service, prisma, tx } = createHarness();
    prisma.role.findUnique.mockResolvedValue({ id: 'role-user', name: 'user' });
    // The user ALREADY holds the non-admin role, but carries a stale default
    // grant: `stillAdmin` is null and the revoke deletes one row.
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      roles: [{ role: { name: 'user' } }],
    });

    await service.assignRoleToUser({ userId: USER_ID, roleName: 'user' });

    expect(tx.userPermission.deleteMany).toHaveBeenCalled();
    expect(tx.userSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER_ID },
    });
  });

  it('does NOT invalidate sessions on an idempotent admin re-assignment (no authorization change)', async () => {
    const { service, prisma, tx } = createHarness();
    prisma.role.findUnique.mockResolvedValue({
      id: 'role-admin',
      name: 'admin',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      roles: [{ role: { name: 'admin' } }],
    });
    // User still holds an admin role, so the revoke helper is a no-op.
    tx.userRole.findFirst.mockResolvedValue({ userId: USER_ID });

    await service.assignRoleToUser({ userId: USER_ID, roleName: 'admin' });

    expect(tx.userSession.deleteMany).not.toHaveBeenCalled();
  });
});

/**
 * Phase 8 / H-01 — privilege re-escalation regression (DB-free, runs
 * unconditionally).
 *
 * A demoted seeded super admin can still carry a direct `manage roles` grant in
 * its token (`POST /roles/assign` is gated by an any-of check). These cases lock
 * the service-layer guard that refuses admin-tier grants from a non-super-admin
 * caller and refuses any self-targeted admin-tier assignment.
 */
describe('RolesService — H-01 privilege re-escalation guard', () => {
  const TARGET_ID = 'target-user';

  it('rejects a demoted super admin re-assigning itself super admin', async () => {
    const { service, prisma } = createHarness();

    // The demoted account still holds `manage roles` in its token, but its
    // token no longer carries the `super admin` role.
    await expect(
      service.assignRoleToUser(
        { userId: USER_ID, roleName: 'super admin' },
        { sub: USER_ID, roles: ['user'] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // The guard rejects before any lookup or write.
    expect(prisma.role.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects an admin (non-super-admin) granting the admin role to another user', async () => {
    const { service } = createHarness();

    await expect(
      service.assignRoleToUser(
        { userId: TARGET_ID, roleName: 'admin' },
        { sub: USER_ID, roles: ['admin'] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a non-super-admin granting super admin to another user', async () => {
    const { service } = createHarness();

    await expect(
      service.assignRoleToUser(
        { userId: TARGET_ID, roleName: 'super admin' },
        { sub: USER_ID, roles: ['admin'] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a super admin assigning an admin role to their own account', async () => {
    const { service } = createHarness();

    await expect(
      service.assignRoleToUser(
        { userId: USER_ID, roleName: 'super admin' },
        { sub: USER_ID, roles: ['super admin'] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a super admin to grant an admin-tier role to another account', async () => {
    const { service, prisma, tx } = createHarness();
    prisma.role.findUnique.mockResolvedValue({
      id: 'role-admin',
      name: 'admin',
    });
    prisma.user.findUnique.mockResolvedValue({ id: TARGET_ID, roles: [] });

    await expect(
      service.assignRoleToUser(
        { userId: TARGET_ID, roleName: 'admin' },
        { sub: USER_ID, roles: ['super admin'] },
      ),
    ).resolves.toBeDefined();

    expect(tx.userRole.create).toHaveBeenCalledWith({
      data: { userId: TARGET_ID, roleId: 'role-admin' },
    });
  });

  it('still allows a non-super-admin to assign a non-admin role', async () => {
    const { service, prisma, tx } = createHarness();
    prisma.role.findUnique.mockResolvedValue({ id: 'role-user', name: 'user' });
    prisma.user.findUnique.mockResolvedValue({ id: TARGET_ID, roles: [] });
    tx.userRole.findFirst.mockResolvedValue(null);

    await expect(
      service.assignRoleToUser(
        { userId: TARGET_ID, roleName: 'user' },
        { sub: USER_ID, roles: ['user'] },
      ),
    ).resolves.toBeDefined();

    expect(tx.userRole.create).toHaveBeenCalledWith({
      data: { userId: TARGET_ID, roleId: 'role-user' },
    });
  });
});
