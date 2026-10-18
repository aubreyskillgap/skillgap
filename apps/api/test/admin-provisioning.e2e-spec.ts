import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';
import { RolesService } from '../src/modules/roles/roles.service';
import { AdminInvitesService } from '../src/modules/admin-invites/admin-invites.service';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';

/**
 * SEC-03 admin-provisioning regression (Phase 8 / plan 08-07).
 *
 * The website `GET /users/me` nav gate reads DIRECT `user_permissions` only,
 * while the API login claim is the UNION of direct + role-derived permissions.
 * To keep the two surfaces in agreement, every admin/super-admin provisioning
 * write path must ensure a direct `view dashboard` grant — and must NOT grant
 * it to any other role.
 *
 * Cases:
 *   1. assignRoleToUser('admin') -> exactly one direct grant (idempotent).
 *   2. assignRoleToUser('admin') for a user who ALREADY holds the role (the
 *      hasRole early-return branch) -> still exactly one direct grant.
 *   3. missing-permission create-or-fail-closed: with the `view dashboard`
 *      permission row deleted, assignRoleToUser('admin') re-creates it and
 *      grants it (no raw 500 / no `permission.id of null`).
 *   4. assignRoleToUser('user') -> NO view dashboard grant (role-scoped).
 *   5. completeInvite for an `admin` invite with empty permissionNames ->
 *      direct grant for the created user.
 *   6. updateAdmin(id, admin, []) -> the destructive replace preserves the grant.
 *   7. updateAdmin(id, user, []) -> NO view dashboard grant (default must not leak).
 *   8. completeInvite for an `admin` invite whose permissionNames INCLUDE
 *      `view dashboard` -> no composite-PK P2002, exactly one direct grant.
 *   9. assignRoleToUser demotes admin -> user -> the direct grant is revoked.
 *  10. revokeRoleFromUser('admin') -> the direct grant is revoked.
 *  11. assignRoleToUser demotes admin -> user -> the prior session is deleted
 *      (ME-03 live-credential invalidation).
 *  12. revokeRoleFromUser('admin') -> the prior session is deleted (ME-03).
 */
describeDb('Admin provisioning default grant (e2e) — SEC-03 / 08-07', () => {
  const VIEW_DASHBOARD = 'view dashboard';
  const ADMIN_PASSWORD = 'Admin.Passw0rd!';

  let app: INestApplication;
  let prisma: PrismaService;
  let rolesService: RolesService;
  let adminInvitesService: AdminInvitesService;
  let dashboardService: DashboardService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    rolesService = app.get(RolesService);
    adminInvitesService = app.get(AdminInvitesService);
    dashboardService = app.get(DashboardService);

    for (const name of ['admin', 'super admin', 'user']) {
      await prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      });
    }

    await prisma.permission.upsert({
      where: { name: VIEW_DASHBOARD },
      update: {},
      create: { name: VIEW_DASHBOARD },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  /** Count the user's DIRECT `view dashboard` grants (0 or 1 by composite PK). */
  const countGrants = async (userId: string): Promise<number> => {
    const permission = await prisma.permission.findUnique({
      where: { name: VIEW_DASHBOARD },
    });
    if (!permission) return 0;
    return prisma.userPermission.count({
      where: { userId, permissionId: permission.id },
    });
  };

  const assignRole = async (userId: string, roleId: string) =>
    prisma.userRole.create({ data: { userId, roleId } });

  const roleByName = async (name: string) =>
    prisma.role.findUnique({ where: { name } });

  it("creates exactly one direct view dashboard grant via assignRoleToUser('admin')", async () => {
    const user = await seedUser(prisma);

    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });
    expect(await countGrants(user.id)).toBe(1);

    // A repeat call (now on the hasRole branch) must not throw or duplicate.
    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });
    expect(await countGrants(user.id)).toBe(1);
  });

  it('still grants on the already-has-role early-return branch', async () => {
    const user = await seedUser(prisma);
    const adminRole = await roleByName('admin');
    expect(adminRole).not.toBeNull();

    // User ALREADY holds admin... but has NO direct grant yet (the population
    // the gap names). This is exactly the hasRole early-return path.
    await assignRole(user.id, adminRole!.id);
    expect(await countGrants(user.id)).toBe(0);

    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });
    expect(await countGrants(user.id)).toBe(1);

    // Idempotent: a second call adds no duplicate.
    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });
    expect(await countGrants(user.id)).toBe(1);
  });

  it("does NOT grant view dashboard for a non-admin role via assignRoleToUser('user')", async () => {
    const user = await seedUser(prisma);

    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'user' });

    expect(await countGrants(user.id)).toBe(0);
  });

  it('grants view dashboard on completeInvite for an admin invite that omits it', async () => {
    const suffix = randomUUID();
    const email = `invited-admin-${suffix}@example.com`;
    const token = `invite-token-${suffix}`;

    await prisma.adminInvite.create({
      data: {
        email,
        firstName: 'Invited',
        lastName: 'Admin',
        roleName: 'admin',
        permissionNames: [], // deliberately omits view dashboard
        token,
        status: 'pending',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    await adminInvitesService.completeInvite(token, {
      firstName: 'Invited',
      lastName: 'Admin',
      username: `invited_admin_${suffix.replace(/-/g, '').slice(0, 10)}`,
      phone: `+234${suffix.replace(/\D/g, '').slice(0, 10)}`,
      password: ADMIN_PASSWORD,
      confirmPassword: ADMIN_PASSWORD,
    });

    const created = await prisma.user.findUnique({ where: { email } });
    expect(created).not.toBeNull();
    expect(await countGrants(created!.id)).toBe(1);
  });

  it('completes an admin invite whose permissionNames INCLUDE view dashboard (HI-01: no duplicate-insert P2002)', async () => {
    const suffix = randomUUID();
    const email = `invited-admin-with-perm-${suffix}@example.com`;
    const token = `invite-token-perm-${suffix}`;

    await prisma.adminInvite.create({
      data: {
        email,
        firstName: 'Invited',
        lastName: 'Admin',
        roleName: 'admin',
        // The website admin dialog populates this from the selected role's
        // permission list, which (Phase 8) includes `view dashboard`. This must
        // NOT collide with the default grant written by
        // ensureDefaultAdminPermission (composite PK (userId, permissionId)).
        permissionNames: [VIEW_DASHBOARD],
        token,
        status: 'pending',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    // Must resolve (no ConflictException / P2002) and must not double-insert.
    await adminInvitesService.completeInvite(token, {
      firstName: 'Invited',
      lastName: 'Admin',
      username: `invited_admin_perm_${suffix.replace(/-/g, '').slice(0, 10)}`,
      phone: `+234${suffix.replace(/\D/g, '').slice(0, 10)}`,
      password: ADMIN_PASSWORD,
      confirmPassword: ADMIN_PASSWORD,
    });

    const created = await prisma.user.findUnique({ where: { email } });
    expect(created).not.toBeNull();
    // Exactly one direct grant — the default and the invite's own entry dedupe.
    expect(await countGrants(created!.id)).toBe(1);

    const invite = await prisma.adminInvite.findUnique({ where: { token } });
    expect(invite?.status).toBe('accepted');
  });

  it('preserves the direct grant when updateAdmin keeps an admin role and omits it', async () => {
    const user = await seedUser(prisma);
    const adminRole = await roleByName('admin');
    await assignRole(user.id, adminRole!.id);

    await dashboardService.updateAdmin(user.id, {
      roleName: 'admin',
      permissionNames: [],
    });

    expect(await countGrants(user.id)).toBe(1);
  });

  it('does NOT grant view dashboard when updateAdmin assigns a non-admin role', async () => {
    const user = await seedUser(prisma);
    const adminRole = await roleByName('admin');
    const permission = await prisma.permission.findUnique({
      where: { name: VIEW_DASHBOARD },
    });
    await assignRole(user.id, adminRole!.id);
    await prisma.userPermission.create({
      data: { userId: user.id, permissionId: permission!.id },
    });
    expect(await countGrants(user.id)).toBe(1);

    await dashboardService.updateAdmin(user.id, {
      roleName: 'user',
      permissionNames: [],
    });

    expect(await countGrants(user.id)).toBe(0);
  });

  it('revokes the direct grant when an admin is demoted to the user role (ME-01)', async () => {
    const user = await seedUser(prisma);

    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });
    expect(await countGrants(user.id)).toBe(1);

    // Demotion replaces the role set with `user`; the auto-granted direct
    // `view dashboard` grant must not survive the demotion.
    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'user' });
    expect(await countGrants(user.id)).toBe(0);
  });

  it('revokes the direct grant when the admin role is revoked (ME-01)', async () => {
    const user = await seedUser(prisma);

    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });
    expect(await countGrants(user.id)).toBe(1);

    await rolesService.revokeRoleFromUser({
      userId: user.id,
      roleName: 'admin',
    });
    expect(await countGrants(user.id)).toBe(0);
    expect(await rolesService.listUserRoles(user.id)).not.toContain('admin');
  });

  it('deletes the prior session when an admin is demoted to the user role (ME-03)', async () => {
    const user = await seedUser(prisma);
    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });

    await prisma.userSession.create({
      data: { userId: user.id, refreshToken: 'hashed-refresh-token', device: 'test' },
    });
    expect(
      await prisma.userSession.count({ where: { userId: user.id } }),
    ).toBe(1);

    // Demotion changes the effective claim set; the pre-existing session must
    // not survive it, so the refresh path re-derives clean claims from the DB.
    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'user' });

    expect(
      await prisma.userSession.count({ where: { userId: user.id } }),
    ).toBe(0);
  });

  it('deletes the prior session when the admin role is revoked (ME-03)', async () => {
    const user = await seedUser(prisma);
    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });

    await prisma.userSession.create({
      data: { userId: user.id, refreshToken: 'hashed-refresh-token', device: 'test' },
    });
    expect(
      await prisma.userSession.count({ where: { userId: user.id } }),
    ).toBe(1);

    await rolesService.revokeRoleFromUser({
      userId: user.id,
      roleName: 'admin',
    });

    expect(
      await prisma.userSession.count({ where: { userId: user.id } }),
    ).toBe(0);
  });

  // Runs last: it deletes the shared `view dashboard` permission row (and its
  // FK-restricting dependents) and relies on the code-under-test to re-create
  // it, so it must not affect the ordering of any earlier case.
  it('re-creates a missing view dashboard permission and grants it (create-or-fail-closed)', async () => {
    const user = await seedUser(prisma);

    await prisma.rolePermission.deleteMany({
      where: { permission: { name: VIEW_DASHBOARD } },
    });
    await prisma.userPermission.deleteMany({
      where: { permission: { name: VIEW_DASHBOARD } },
    });
    await prisma.permission.delete({ where: { name: VIEW_DASHBOARD } });
    expect(
      await prisma.permission.findUnique({ where: { name: VIEW_DASHBOARD } }),
    ).toBeNull();

    // Must not throw a raw 500 / `permission.id of null`.
    await rolesService.assignRoleToUser({ userId: user.id, roleName: 'admin' });

    const permission = await prisma.permission.findUnique({
      where: { name: VIEW_DASHBOARD },
    });
    expect(permission).not.toBeNull();
    expect(await countGrants(user.id)).toBe(1);
  });
});
