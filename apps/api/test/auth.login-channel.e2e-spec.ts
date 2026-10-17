import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon from 'argon2';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { describeDb } from './helpers/describe-db';

/**
 * SEC-05 login-channel regression suite (Phase 8 / plan 08-04).
 *
 * These cases lock the compensating controls that remain after the dead
 * admin-login PIN block was removed from `AuthService.login`:
 *   - `source: 'dashboard'` rejects a `user`-only account (403).
 *   - `source: 'mobile'` rejects any non-`user` account (403).
 *   - a stray `pin` on a dashboard login is inert: it neither 400s (the DTO
 *     field is retained for `forbidNonWhitelisted` compatibility) nor gates or
 *     elevates access.
 *   - `POST /auth/create-pin` still works and persists `User.pin` (the live
 *     mobile transaction-PIN surface is untouched).
 *
 * They are expected to pass before and after the dead-code removal (the removed
 * block was commented and never executed), so a failure means the live channel
 * gates or the transaction-PIN surface changed.
 */
describeDb('Login channel gates after SEC-05 (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const LOGIN = '/api/v1/auth/login';
  const CREATE_PIN = '/api/v1/auth/create-pin';
  const PASSWORD = 'Passw0rd!';

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  /**
   * Local seed helper. `seedUser` (test/helpers/db.ts) writes the placeholder
   * password `'test-password-hash'`, which makes `argon.verify` fail (500), so
   * create the row directly with a real argon hash here.
   */
  async function seedWithRole(role: string | null) {
    const suffix = Math.random().toString(36).slice(2, 12);
    const user = await prisma.user.create({
      data: {
        email: `u-${suffix}@example.com`,
        username: `u_${suffix}`,
        firstname: 'Test',
        lastname: 'User',
        status: 'active',
        balance: 0,
        country: 'NG',
        password: await argon.hash(PASSWORD),
      },
    });

    if (role) {
      const r = await prisma.role.upsert({
        where: { name: role },
        update: {},
        create: { name: role },
      });
      await prisma.userRole.create({
        data: { userId: user.id, roleId: r.id },
      });
    }

    return user;
  }

  const login = (body: object) =>
    request(app.getHttpServer()).post(LOGIN).send(body);

  it('dashboard rejects an account whose only role is user (403)', async () => {
    const user = await seedWithRole('user');

    const res = await login({
      email: user.email,
      password: PASSWORD,
      source: 'dashboard',
    });

    expect(res.status).toBe(403);
    expect(res.body.statusCode).toBe(403);
    expect(res.body.message).toBe('Invalid credentials');
    expect(res.body.data).toBeUndefined();
    // The API registers no HTTP exception filter, so the default body carries
    // no `success` key (undefined) -- explicitly NOT `false`.
    expect(res.body.success).not.toBe(false);
  });

  it('mobile rejects a non-user account (403)', async () => {
    const user = await seedWithRole('admin');

    const res = await login({
      email: user.email,
      password: PASSWORD,
      source: 'mobile',
    });

    expect(res.status).toBe(403);
    expect(res.body.statusCode).toBe(403);
    expect(res.body.message).toBe(
      'Mobile access is restricted to player accounts only',
    );
    expect(res.body.data).toBeUndefined();
    expect(res.body.success).not.toBe(false);
  });

  it('a stray pin neither 400s nor gates admin dashboard login (200)', async () => {
    const user = await seedWithRole('admin');

    const res = await login({
      email: user.email,
      password: PASSWORD,
      source: 'dashboard',
      pin: '0000',
    });

    // Was 403 'PIN is required for admin login' before SEC-05; the removed
    // block was dead code, so the compensating control is the channel gate.
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('POST /auth/create-pin still persists User.pin (transaction-PIN surface untouched)', async () => {
    const user = await seedWithRole('user');

    const res = await request(app.getHttpServer())
      .post(CREATE_PIN)
      .set(
        'Authorization',
        `Bearer ${mintToken({ sub: user.id, email: user.email, roles: ['user'] })}`,
      )
      .send({ pin: '1234' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const updated = await prisma.user.findUnique({ where: { id: user.id } });
    expect(updated?.pin).not.toBeNull();
  });
});
