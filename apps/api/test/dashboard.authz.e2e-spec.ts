import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import * as argon from 'argon2';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * SEC-03 authorization e2e (Phase 8 / plan 08-01, extended 08-07).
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
 *   8. full issuance -> guard chain for a role-ONLY admin (an `admin` role link
 *      to `view dashboard`, NO direct `user_permissions` row): login carries the
 *      role-derived permission and the summary route returns 200 (closes H1).
 *   9. login-vs-refresh parity: `POST /auth/refresh` issues the SAME permission
 *      set as login for a role-only admin.
 *
 * Case 7 traverses `AuthService.extractUserAuthData`'s DIRECT-permission merge;
 * the `mintToken` cases hand-mint claims and skip it. Cases 8-9 exercise the
 * ROLE-derived merge: the login role include at `auth.service.ts:205` now loads
 * the nested `permission` relation (`permissions: { include: { permission: true } }`),
 * matching `refreshTokens`/`createSession`, so role-only admins are authorized
 * (plan 08-07 — login include fix).
 */
describeDb('Dashboard authorization (e2e) — SEC-03', () => {
  const TEST_PASSWORD = 'Admin.Passw0rd!';

  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);

    // Deterministic provisioning on a fresh test database (plan 08-07): on a
    // fresh database `prisma migrate deploy` runs BEFORE `seed.ts` creates the
    // roles, so the migration's role-link insert matches zero rows — it is a
    // BACKFILL for pre-existing `roles` rows, not fresh-install provisioning.
    // The `view dashboard` permission and its `admin`/`super admin` links are
    // therefore provisioned deterministically HERE (idempotent upserts
    // mirroring seed.ts, whose `predefinedPermissions` loop is the real
    // fresh-install path). This keeps BOTH the pre-existing provisioning
    // assertion (case 6) and the role-only login case stable regardless of
    // prior seeding: case 6 proves the permission is linked to `admin` after
    // THIS `beforeAll` provisioning — it does NOT prove the migration's own
    // insert did it on a fresh DB. `cleanDatabase` never deletes
    // `permission`/`role`/`rolePermissions`, so these upserts are stable.
    for (const name of ['admin', 'super admin']) {
      await prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      });
    }

    const permission = await prisma.permission.upsert({
      where: { name: 'view dashboard' },
      update: {},
      create: { name: 'view dashboard' },
    });

    for (const name of ['admin', 'super admin']) {
      const role = await prisma.role.findUnique({ where: { name } });
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role!.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: { roleId: role!.id, permissionId: permission.id },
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

  it('issues a token via /auth/login for a ROLE-ONLY admin (no direct grant) and authorizes the route', async () => {
    const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
    expect(adminRole).not.toBeNull();

    // Role-ONLY admin: a real user with an argon-verifiable password and an
    // `admin` role link. The permission/role→permission link is owned by the
    // suite `beforeAll`. Deliberately NO `userPermission` row — the role grant
    // is the only source, and that absence is the whole point (H1).
    const suffix = randomUUID();
    const admin = await prisma.user.create({
      data: {
        email: `role-only-admin-${suffix}@example.com`,
        username: `role_only_admin_${suffix.replace(/-/g, '').slice(0, 10)}`,
        firstname: 'Role',
        lastname: 'Only',
        password: await argon.hash(TEST_PASSWORD),
        country: 'NG',
        status: 'active',
      },
    });

    await prisma.userRole.create({
      data: { userId: admin.id, roleId: adminRole!.id },
    });

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: admin.email, password: TEST_PASSWORD, source: 'dashboard' });

    expect(login.status).toBe(200);
    expect(login.body.data?.access_token).toBeTruthy();

    // Login and refresh tokens carry the SAME permission set, both including
    // the role-derived `view dashboard`.
    const jwt = new JwtService({});
    const accessClaims = jwt.decode(login.body.data.access_token) as any;
    const refreshClaims = jwt.decode(login.body.data.refresh_token) as any;
    expect(accessClaims.permissions).toEqual(
      expect.arrayContaining(['view dashboard']),
    );
    expect(refreshClaims.permissions).toEqual(accessClaims.permissions);

    const res = await getSummary(login.body.data.access_token);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('issues the same permission set on login and refresh for a role-only admin', async () => {
    const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
    expect(adminRole).not.toBeNull();

    const suffix = randomUUID();
    const admin = await prisma.user.create({
      data: {
        email: `role-only-refresh-${suffix}@example.com`,
        username: `role_only_refresh_${suffix.replace(/-/g, '').slice(0, 10)}`,
        firstname: 'Role',
        lastname: 'Refresh',
        password: await argon.hash(TEST_PASSWORD),
        country: 'NG',
        status: 'active',
      },
    });

    await prisma.userRole.create({
      data: { userId: admin.id, roleId: adminRole!.id },
    });

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: admin.email, password: TEST_PASSWORD, source: 'dashboard' });
    expect(login.status).toBe(200);

    // Refresh is @Public() behind RefreshTokenGuard: it reads the login
    // `refresh_token` from the bearer header.
    const refresh = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Authorization', `Bearer ${login.body.data.refresh_token}`);

    expect(refresh.status).toBe(200);
    expect(refresh.body.data?.access_token).toBeTruthy();

    const jwt = new JwtService({});
    const loginPermissions = (jwt.decode(login.body.data.access_token) as any)
      .permissions;
    const refreshPermissions = (jwt.decode(refresh.body.data.access_token) as any)
      .permissions;
    expect(refreshPermissions).toEqual(loginPermissions);
    expect(refreshPermissions).toEqual(
      expect.arrayContaining(['view dashboard']),
    );
  });
});
