import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon from 'argon2';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * SEC-03 authorization e2e (Phase 8 / plan 08-01).
 *
 * Proves the whole chain for `GET /dashboard/summary`:
 *   token claims -> global JwtAuthGuard -> PermissionsGuard -> handler
 *
 * Cases (D-11):
 *   1. unauthenticated -> 401
 *   2. plain `user` claim set (no permission, no super-admin role) -> 403
 *   3. `admin` role token WITHOUT a permission claim -> 403
 *      (PermissionsGuard reads the JWT claim only, never the DB role)
 *   4. token with `permissions: ['view dashboard']` -> 200 + envelope intact
 *   5. `super admin` role token without a permission claim -> 200 (guard bypass)
 *   6. DB provisioning: the permission row exists and is linked to the `admin` role
 *   7. full issuance -> guard chain: a real admin with a DIRECT
 *      `user_permissions` grant logs in through `POST /auth/login`
 *      (`source: 'dashboard'`) and the returned access token gets 200.
 *
 * Case 7 is the only one that traverses `AuthService.extractUserAuthData`'s
 * DIRECT-permission merge (`auth.service.ts:393,397`); the `mintToken` cases
 * hand-mint claims and skip it. The login role include at `auth.service.ts:205`
 * (`roles.role.permissions: true`) does NOT load the nested `permission`
 * relation, so a role-ONLY admin token carries `permissions: []` and would 403
 * (H1, plan 08-01 cycle 3). The direct grant is therefore required — and it is
 * exactly how the migration provisions real admins.
 */
describeDb('Dashboard authorization (e2e) — SEC-03', () => {
  const TEST_PASSWORD = 'Admin.Passw0rd!';

  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);

    // Deterministic provisioning assertion on a fresh test database: the
    // migration's role-link insert is a cross-join over existing `roles` rows,
    // and `cleanDatabase` never deletes roles. Upserting here makes the
    // assertion stable regardless of prior seeding.
    for (const name of ['admin', 'super admin']) {
      await prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  const getSummary = (token?: string) => {
    const req = request(app.getHttpServer()).get('/api/v1/dashboard/summary');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('returns 401 for an unauthenticated request', async () => {
    expect((await getSummary()).status).toBe(401);
  });

  it('returns 403 for a plain user without the permission claim', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({ sub: user.id, email: user.email });

    expect((await getSummary(token)).status).toBe(403);
  });

  it('returns 403 for an admin-role token without the permission claim', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({ sub: user.id, email: user.email, roles: ['admin'] });

    expect((await getSummary(token)).status).toBe(403);
  });

  it('returns 200 with the envelope for a token carrying view dashboard', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({
      sub: user.id,
      email: user.email,
      permissions: ['view dashboard'],
    });

    const res = await getSummary(token);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeDefined();
  });

  it('returns 200 for a super admin role token without an explicit permission', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({ sub: user.id, email: user.email, roles: ['super admin'] });

    expect((await getSummary(token)).status).toBe(200);
  });

  it('provisions the view dashboard permission and links it to the admin role', async () => {
    const permission = await prisma.permission.findUnique({
      where: { name: 'view dashboard' },
    });
    expect(permission).not.toBeNull();

    const link = await prisma.rolePermission.findFirst({
      where: {
        permissionId: permission!.id,
        role: { name: 'admin' },
      },
    });
    expect(link).not.toBeNull();
  });

  it('issues a token via /auth/login for a directly-granted admin and authorizes the route', async () => {
    const permission = await prisma.permission.findUnique({
      where: { name: 'view dashboard' },
    });
    expect(permission).not.toBeNull();

    const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
    expect(adminRole).not.toBeNull();

    // A real user row with a verifiable argon hash (seedUser's placeholder hash
    // fails argon.verify and produces a 500). Required, no-default columns:
    // `email` (unique) and `firstname`/`lastname`; `username` is optional/unique.
    const suffix = randomUUID();
    const admin = await prisma.user.create({
      data: {
        email: `dash-admin-${suffix}@example.com`,
        username: `dash_admin_${suffix.replace(/-/g, '').slice(0, 10)}`,
        firstname: 'Test',
        lastname: 'Admin',
        password: await argon.hash(TEST_PASSWORD),
        country: 'NG',
        status: 'active',
      },
    });

    await prisma.userRole.create({
      data: { userId: admin.id, roleId: adminRole!.id },
    });

    // Direct grant — mirrors the migration's third insert and how real admins
    // are provisioned. Role-only permissions are dropped at login (H1).
    await prisma.userPermission.create({
      data: { userId: admin.id, permissionId: permission!.id },
    });

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: admin.email, password: TEST_PASSWORD, source: 'dashboard' });

    expect(login.status).toBe(200);
    expect(login.body.data?.access_token).toBeTruthy();

    const res = await getSummary(login.body.data.access_token);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
