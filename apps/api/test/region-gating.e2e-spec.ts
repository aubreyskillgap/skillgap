import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const WITHDRAW = '/api/v1/payments/withdraw';
const REGISTER = '/api/v1/auth/register';
const ALLOW = ['NG', 'US', 'GB', 'CA', 'GH'];

/**
 * Phase 7 / plan 07-01 — server-side region gating (WEB-03 criterion #2).
 *
 * Boots the real AppModule against DATABASE_URL_TEST so the full guard chain
 * (JwtAuthGuard -> RolesGuard -> PermissionsGuard -> RegionGuard -> ThrottlerGuard)
 * is exercised. `RegionGuard` runs BEFORE `ThrottlerGuard`, so region-denied
 * requests never reach the rate limiter; the suite keeps its *passing*
 * `POST /withdraw` hits within the route's 5/min limit (three in total).
 *
 * The toggle is driven ONLY through `SystemSettingsService.updateSettings(...)`
 * (cache-observable instantly) and never a raw `prisma.systemSettings` write,
 * which would leave the 60 s in-memory cache stale and make the assertions
 * order-dependent/flaky.
 */
describeDb('Region gating (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let settings: SystemSettingsService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    settings = app.get(SystemSettingsService);
    // Deterministic settings row + warm the in-memory cache.
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
    await settings.getSettings();
  });

  afterAll(async () => {
    // Restore the fail-open default (D-08) so the shared test DB row is not left
    // gated for other suites.
    await setGate(false, []);
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  // The DTO does not yet declare the region fields (07-03 Task 1 adds them); an
  // in-process call bypasses ValidationPipe and `updateSettings` spreads the DTO
  // into the Prisma write, refreshing the cache instantly.
  const setGate = (enabled: boolean, allowed: string[] = ALLOW) =>
    settings.updateSettings({
      regionGatingEnabled: enabled,
      allowedCountries: allowed,
    } as any);

  const withdraw = (token: string) =>
    request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 1000, bankCode: '058', accountNumber: '0123456789' });

  it('(a) denies a disallowed-region user with 403 REGION_NOT_ALLOWED', async () => {
    await setGate(true);
    const br = await seedUser(prisma, { country: 'BR' });

    const res = await withdraw(mintToken({ sub: br.id, email: br.email }));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('REGION_NOT_ALLOWED');
  });

  it('(b) allows an allow-listed-region user past the gate', async () => {
    await setGate(true);
    const ng = await seedUser(prisma, { country: 'NG' });

    const res = await withdraw(mintToken({ sub: ng.id, email: ng.email }));

    // `RegionGuard` runs before the handler; the request proceeds past the gate
    // and receives the handler's own non-region outcome (400 insufficient
    // balance, since the seeded balance is 0) — never the region 403.
    expect(res.body?.code).not.toBe('REGION_NOT_ALLOWED');
    expect(res.status).not.toBe(403);
  });

  it('(b2) DENIES a blank/unresolvable country while gating is enabled', async () => {
    await setGate(true);
    const blank = await seedUser(prisma, { country: '' });

    const res = await withdraw(
      mintToken({ sub: blank.id, email: blank.email }),
    );

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('REGION_NOT_ALLOWED');
  });

  it('(c) with the toggle OFF a disallowed-region user passes the gate', async () => {
    await setGate(false);
    const br = await seedUser(prisma, { country: 'BR' });

    const res = await withdraw(mintToken({ sub: br.id, email: br.email }));

    expect(res.body?.code).not.toBe('REGION_NOT_ALLOWED');
    expect(res.status).not.toBe(403);
  });

  it('(d) admin bypasses while gating is ENABLED; non-admin BR still denied', async () => {
    // Re-enable FIRST so the bypass cannot be attributed to gating being OFF.
    await setGate(true);
    const br = await seedUser(prisma, { country: 'BR' });

    const adminRes = await withdraw(
      mintToken({ sub: br.id, email: br.email, roles: ['admin'] }),
    );
    expect(adminRes.body?.code).not.toBe('REGION_NOT_ALLOWED');
    expect(adminRes.status).not.toBe(403);

    // Same gating-ON state, non-admin token -> still denied (proves the pass
    // above is attributable to the admin role alone).
    const nonAdminRes = await withdraw(
      mintToken({ sub: br.id, email: br.email }),
    );
    expect(nonAdminRes.status).toBe(403);
    expect(nonAdminRes.body.code).toBe('REGION_NOT_ALLOWED');
  });

  it('(e) normalizes a raw display-name seed at guard comparison (Ghana -> GH) and denies it', async () => {
    // Allow-list excludes GH. The seeded value is the RAW name 'Ghana' (stored
    // verbatim by seedUser); RegionGuard normalizes it to 'GH' at comparison
    // time and denies it — proving the normalizer is on the enforcement path.
    await setGate(true, ['NG', 'US', 'GB', 'CA']);
    const ghana = await seedUser(prisma, { country: 'Ghana' });

    const res = await withdraw(mintToken({ sub: ghana.id, email: ghana.email }));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('REGION_NOT_ALLOWED');
  });

  it('(f) registration persists a non-allow-listed name as its ISO code (Brazil -> BR, not NG) and denies it', async () => {
    await setGate(true, ALLOW);

    const res = await request(app.getHttpServer())
      .post(REGISTER)
      .field('firstname', 'Braz')
      .field('lastname', 'Silva')
      .field('username', 'braz_user')
      .field('email', 'braz@example.com')
      .field('country', 'Brazil')
      .field('phone', '08000000001')
      .field('password', 'Passw0rd!')
      .field('confirmPassword', 'Passw0rd!');

    expect(res.status).toBe(201);

    const created = await prisma.user.findUnique({
      where: { email: 'braz@example.com' },
    });
    // Server normalized the display name to ISO — NOT the allow-listed default.
    expect(created?.country).toBe('BR');

    const moneyRes = await withdraw(
      mintToken({ sub: created!.id, email: created!.email }),
    );
    expect(moneyRes.status).toBe(403);
    expect(moneyRes.body.code).toBe('REGION_NOT_ALLOWED');
  });

  it("(g) registration persists an unresolvable name as the sentinel '' (not NG) and denies it", async () => {
    await setGate(true, ALLOW);

    const res = await request(app.getHttpServer())
      .post(REGISTER)
      .field('firstname', 'Atl')
      .field('lastname', 'Antis')
      .field('username', 'atl_user')
      .field('email', 'atlantis@example.com')
      .field('country', 'Atlantis')
      .field('phone', '08000000002')
      .field('password', 'Passw0rd!')
      .field('confirmPassword', 'Passw0rd!');

    expect(res.status).toBe(201);

    const created = await prisma.user.findUnique({
      where: { email: 'atlantis@example.com' },
    });
    // Sentinel, NOT undefined (which would apply the allow-listed default) and
    // NOT the schema default 'Nigeria'.
    expect(created?.country).toBe('');

    const moneyRes = await withdraw(
      mintToken({ sub: created!.id, email: created!.email }),
    );
    expect(moneyRes.status).toBe(403);
    expect(moneyRes.body.code).toBe('REGION_NOT_ALLOWED');
  });

  it('(h) preserves the user-visible country display at /users/me (stored NG -> Nigeria)', async () => {
    // MEDIUM review fix: the ISO representation switch must not leak a bare code
    // into the UI. `/users/me` reads through UsersService.getUserById, which maps
    // the stored ISO back to a display name.
    const ng = await seedUser(prisma, { country: 'NG' });

    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${mintToken({ sub: ng.id, email: ng.email })}`);

    expect(res.status).toBe(200);
    expect(res.body.data.country).toBe('Nigeria'); // not the raw ISO 'NG'
  });
});
