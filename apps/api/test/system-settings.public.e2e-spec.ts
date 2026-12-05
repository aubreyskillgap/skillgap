import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { describeDb } from './helpers/describe-db';

/**
 * WEB-01 / WEB-02 integration coverage.
 *
 * `GET /system-settings/public` is anonymously reachable and must expose ONLY
 * the non-secret contact/social fields plus the two mobile download URLs — never
 * the full `SystemSettings` row (D-14 / T-06-04) and never the version policy
 * (T-k07-02). The admin write path (`PUT /system-settings`, gated by
 * `manage settings`) must accept and persist the new fields without a whitelist
 * 400 (D-13 / T-06-06).
 */
describeDb('System settings public read (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    // WR-04: the region-gating test below sets `regionGatingEnabled: true`.
    // `cleanDatabase` does NOT clear `systemSettings` and e2e suites run with
    // `maxWorkers: 1` against one shared database, so without this reset a later
    // suite boots with gating ENABLED (order-dependent cross-file coupling).
    // Quick task 261026-k07: same reasoning for the four release-policy columns.
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {
        regionGatingEnabled: false,
        allowedCountries: [],
        appLatestVersion: null,
        appMinimumVersion: null,
        appIosUpdateUrl: null,
        appAndroidUpdateUrl: null,
      },
      create: { id: 'default' },
    });
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  const getPublic = () =>
    request(app.getHttpServer()).get('/api/v1/system-settings/public');

  const getAppVersion = () =>
    request(app.getHttpServer()).get('/api/v1/app/version');

  const putSettings = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .put('/api/v1/system-settings')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  it('is reachable without a token and exposes only contact/social + appLinks', async () => {
    const res = await getPublic();
    expect(res.status).toBe(200);

    const body = res.body.data as Record<string, unknown>;
    expect(body).toHaveProperty('contactPhone');
    expect(body).toHaveProperty('contactEmail');
    expect(body).toHaveProperty('socials');

    const socials = body.socials as Record<string, unknown>;
    expect(Object.keys(socials).sort()).toEqual([
      'instagram',
      'linkedin',
      'tiktok',
      'x',
    ]);

    // T-k07-02: URLs only — the public payload carries no version policy.
    const appLinks = body.appLinks as Record<string, unknown>;
    expect(Object.keys(appLinks).sort()).toEqual(['android', 'ios']);
    expect(body).not.toHaveProperty('latestVersion');
    expect(body).not.toHaveProperty('minimumVersion');

    // No credential key may appear anywhere in the payload.
    expect(body).not.toHaveProperty('paystackSecretKey');
    expect(body).not.toHaveProperty('cloudinaryApiSecret');
    expect(body).not.toHaveProperty('cloudinaryApiKey');
  });

  it('never exposes credential keys even when a secret is present in the row', async () => {
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {
        paystackSecretKey: 'plain-secret-value',
        cloudinaryApiSecret: 'plain-cloud-secret',
      },
      create: {
        id: 'default',
        paystackSecretKey: 'plain-secret-value',
        cloudinaryApiSecret: 'plain-cloud-secret',
      },
    });

    const res = await getPublic();
    expect(res.status).toBe(200);

    const body = res.body.data as Record<string, unknown>;
    expect(body).not.toHaveProperty('paystackSecretKey');
    expect(body).not.toHaveProperty('cloudinaryApiSecret');
    expect(JSON.stringify(body)).not.toContain('plain-secret-value');
    expect(JSON.stringify(body)).not.toContain('plain-cloud-secret');
  });

  it('admin PUT persists the six contact/social fields and the public read reflects them', async () => {
    const admin = await seedUser(prisma, {
      email: 'settings-admin@example.com',
    });
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage settings'],
    });

    const payload = {
      contactPhone: '+234 800 000 0000',
      contactEmail: 'contact@skillgap.co',
      socialX: 'https://x.com/new',
      socialInstagram: 'https://instagram.com/new',
      socialLinkedin: 'https://linkedin.com/company/new',
      socialTiktok: 'https://tiktok.com/@new',
    };

    const put = await putSettings(token, payload);
    expect(put.status).toBe(200);

    const res = await getPublic();
    expect(res.status).toBe(200);
    expect(res.body.data.contactPhone).toBe(payload.contactPhone);
    expect(res.body.data.contactEmail).toBe(payload.contactEmail);
    expect(res.body.data.socials).toEqual({
      x: payload.socialX,
      instagram: payload.socialInstagram,
      linkedin: payload.socialLinkedin,
      tiktok: payload.socialTiktok,
    });
  });

  it('admin PUT rejects an unknown field (forbidNonWhitelisted unchanged)', async () => {
    const admin = await seedUser(prisma, {
      email: 'settings-admin2@example.com',
    });
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage settings'],
    });

    const res = await putSettings(token, { totallyUnknownField: 'x' });
    expect(res.status).toBe(400);
  });

  it('admin PUT persists region gating fields and the admin read reflects them', async () => {
    const admin = await seedUser(prisma, {
      email: 'settings-region-admin@example.com',
    });
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage settings'],
    });

    // WEB-03 criterion #3 / D-07: the allow-list + toggle round-trip through the
    // existing `PUT /system-settings` (`manage settings`) with no whitelist 400.
    const payload = {
      allowedCountries: ['NG', 'US', 'GB', 'CA', 'GH'],
      regionGatingEnabled: true,
    };

    const put = await putSettings(token, payload);
    expect(put.status).toBe(200);
    expect(put.body.data.allowedCountries).toEqual(payload.allowedCountries);
    expect(put.body.data.regionGatingEnabled).toBe(true);

    // The source of truth must round-trip on the admin read.
    const res = await request(app.getHttpServer())
      .get('/api/v1/system-settings')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.allowedCountries).toEqual(payload.allowedCountries);
    expect(res.body.data.regionGatingEnabled).toBe(true);

    // T-07-10: the region config must NOT leak through the anonymous public read.
    const pub = await getPublic();
    expect(pub.status).toBe(200);
    const pubBody = pub.body.data as Record<string, unknown>;
    expect(pubBody).not.toHaveProperty('allowedCountries');
    expect(pubBody).not.toHaveProperty('regionGatingEnabled');
  });

  it('admin PUT rejects a non-ISO-2 country code (400)', async () => {
    const admin = await seedUser(prisma, {
      email: 'settings-region-admin2@example.com',
    });
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage settings'],
    });

    // T-07-09: the DTO `@Matches(/^[A-Z]{2}$/, { each: true })` rejects a
    // lowercase/non-ISO entry rather than persisting it.
    const res = await putSettings(token, { allowedCountries: ['ng'] });
    expect(res.status).toBe(400);
  });

  // ---------------------------------------------------------------------------
  // Quick task 261026-k07 — release policy round-trip through the public route.
  // ---------------------------------------------------------------------------
  const RELEASE_PAYLOAD = {
    appLatestVersion: 'v2.0.0',
    appMinimumVersion: '1.5.0',
    appIosUpdateUrl: 'https://apps.apple.com/ng/app/skillgap-app/id6760603637',
    appAndroidUpdateUrl: 'https://skillgap.co/downloads/app-v2.0.0.apk',
  };

  it('DB values win over env on /app/version and clearing them restores the env fallback', async () => {
    const admin = await seedUser(prisma, {
      email: 'settings-release-admin@example.com',
    });
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage settings'],
    });

    const put = await putSettings(token, RELEASE_PAYLOAD);
    expect(put.status).toBe(200);

    // The admin read returns the raw row, with the leading `v` normalized.
    const adminRead = await request(app.getHttpServer())
      .get('/api/v1/system-settings')
      .set('Authorization', `Bearer ${token}`);
    expect(adminRead.status).toBe(200);
    expect(adminRead.body.data.appLatestVersion).toBe('2.0.0');
    expect(adminRead.body.data.appMinimumVersion).toBe('1.5.0');
    expect(adminRead.body.data.appIosUpdateUrl).toBe(
      RELEASE_PAYLOAD.appIosUpdateUrl,
    );
    expect(adminRead.body.data.appAndroidUpdateUrl).toBe(
      RELEASE_PAYLOAD.appAndroidUpdateUrl,
    );

    // `/app/version` serves the DB values and keeps its exact shape.
    const version = await getAppVersion();
    expect(version.status).toBe(200);
    expect(version.body.data).toEqual({
      latestVersion: '2.0.0',
      minimumVersion: '1.5.0',
      updateUrls: {
        ios: RELEASE_PAYLOAD.appIosUpdateUrl,
        android: RELEASE_PAYLOAD.appAndroidUpdateUrl,
      },
    });

    // The public payload carries the same URLs (no versions).
    const pub = await getPublic();
    expect(pub.body.data.appLinks).toEqual({
      ios: RELEASE_PAYLOAD.appIosUpdateUrl,
      android: RELEASE_PAYLOAD.appAndroidUpdateUrl,
    });

    // Clearing all four persists NULL and restores the env fallback.
    const cleared = await putSettings(token, {
      appLatestVersion: '',
      appMinimumVersion: '',
      appIosUpdateUrl: '',
      appAndroidUpdateUrl: '',
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.appLatestVersion).toBeNull();
    expect(cleared.body.data.appMinimumVersion).toBeNull();
    expect(cleared.body.data.appIosUpdateUrl).toBeNull();
    expect(cleared.body.data.appAndroidUpdateUrl).toBeNull();

    const envFallback = await getAppVersion();
    expect(envFallback.status).toBe(200);
    expect(envFallback.body.data).toEqual({
      latestVersion: process.env.APP_LATEST_VERSION ?? null,
      minimumVersion: process.env.APP_MIN_VERSION ?? null,
      updateUrls: {
        ios: process.env.APP_IOS_UPDATE_URL ?? null,
        android: process.env.APP_ANDROID_UPDATE_URL ?? null,
      },
    });
  });

  it('admin PUT rejects minimum > latest (400)', async () => {
    const admin = await seedUser(prisma, {
      email: 'settings-release-admin2@example.com',
    });
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage settings'],
    });

    const res = await putSettings(token, {
      appLatestVersion: '1.0.3',
      appMinimumVersion: '2.0.0',
    });
    expect(res.status).toBe(400);
  });
});
