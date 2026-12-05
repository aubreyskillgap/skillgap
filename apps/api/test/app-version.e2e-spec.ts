import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { PrismaService } from '../src/prisma/prisma.service';
import { mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';

/**
 * Quick task 261026-de7 — release-metadata route coverage.
 *
 * `GET /api/v1/app/version` must be anonymously reachable and must keep
 * answering while maintenance mode is ON (an obsolete build still needs to learn
 * that it must update). The route is `@Public()` + `@MaintenanceExempt()`; this
 * spec proves that at the route level rather than trusting decorator metadata.
 *
 * Ordering matters: `SystemSettingsService.getSettings()` caches for 60 s, and
 * since quick task 261026-k07 `/app/version` itself performs a settings read the
 * cache is warm after the first test. Maintenance is therefore toggled through
 * the admin `PUT /system-settings` (which refreshes the cache on the handling
 * instance) rather than a direct DB write, so the non-exempt
 * `/system-settings/public` control genuinely returns 503 before the exempt
 * `/app/version` 200 is asserted. `cleanDatabase()` does not touch
 * `systemSettings`, and e2e runs with `maxWorkers: 1` against a shared
 * database, so `afterAll` restores `maintenanceMode: false` on both upsert
 * branches.
 */
describeDb('App version public endpoint (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {
        maintenanceMode: false,
        // Quick task 261026-k07: reset the DB-backed release policy so the
        // exact-key assertions above cannot be affected by a previous suite's
        // saved values (e2e shares one database, maxWorkers: 1).
        appLatestVersion: null,
        appMinimumVersion: null,
        appIosUpdateUrl: null,
        appAndroidUpdateUrl: null,
      },
      create: { id: 'default', maintenanceMode: false },
    });
    await app.close();
  });

  const getAppVersion = () =>
    request(app.getHttpServer()).get('/api/v1/app/version');

  it('returns release metadata anonymously', async () => {
    const res = await getAppVersion();

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const data = res.body.data as Record<string, unknown>;
    expect(Object.keys(data).sort()).toEqual([
      'latestVersion',
      'minimumVersion',
      'updateUrls',
    ]);

    const updateUrls = data.updateUrls as Record<string, unknown>;
    expect(Object.keys(updateUrls).sort()).toEqual(['android', 'ios']);
  });

  it('still answers anonymously while maintenance mode is ON', async () => {
    // Toggle maintenance through the admin API so the per-process settings
    // cache is refreshed (updateSettings writes the fresh row back into it).
    // A direct DB write would be invisible for up to CACHE_TTL_MS now that
    // `/app/version` reads settings itself.
    const admin = await seedUser(prisma, {
      email: `app-version-admin-${Date.now()}@example.com`,
    });
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage settings'],
    });
    const maintenance = await request(app.getHttpServer())
      .put('/api/v1/system-settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ maintenanceMode: true });
    expect(maintenance.status).toBe(200);

    // Non-exempt control first: proves maintenance is active for this request.
    const control = await request(app.getHttpServer()).get(
      '/api/v1/system-settings/public',
    );
    expect(control.status).toBe(503);

    const res = await getAppVersion();
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('latestVersion');
    expect(res.body.data).toHaveProperty('minimumVersion');
    expect(res.body.data).toHaveProperty('updateUrls');
  });
});
