import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { PrismaService } from '../src/prisma/prisma.service';
import { describeDb } from './helpers/describe-db';

/**
 * Quick task 261026-de7 — release-metadata route coverage.
 *
 * `GET /api/v1/app/version` must be anonymously reachable and must keep
 * answering while maintenance mode is ON (an obsolete build still needs to learn
 * that it must update). The route is `@Public()` + `@MaintenanceExempt()`; this
 * spec proves that at the route level rather than trusting decorator metadata.
 *
 * Ordering matters: `SystemSettingsService.getSettings()` caches for 60 s. The
 * non-exempt `/system-settings/public` control is therefore the FIRST settings
 * read in this app instance, so the 503 proves maintenance is genuinely active
 * before the exempt `/app/version` 200 is asserted. `cleanDatabase()` does not
 * touch `systemSettings`, and e2e runs with `maxWorkers: 1` against a shared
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
      update: { maintenanceMode: false },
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
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: { maintenanceMode: true },
      create: { id: 'default', maintenanceMode: true },
    });

    // Non-exempt control first: proves maintenance is active for this request
    // and warms the settings cache with `maintenanceMode: true`.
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
