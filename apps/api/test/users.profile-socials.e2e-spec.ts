import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * PROF-01 / D-12/D-13/D-15/D-16 e2e coverage: profile-detail responses expose an
 * ADDITIVE nested `socials` object (exactly 5 keys, `tikTok` casing) while the
 * existing flat `twitter/tikTok/instagram/youtube/facebook` fields are retained.
 * A user with no handles must serialize `socials` as five nulls, not error.
 *
 * `seedUser` has no social columns, so the subject's handles are written with a
 * follow-up `prisma.user.update` (mirroring the directory fixture's direct-column
 * approach in 03-02).
 */
describeDb('User profile socials (e2e) — PROF-01', () => {
  let app: INestApplication;
  let prisma: PrismaService;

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

  const getById = (id: string, token: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/users/${id}`)
      .set('Authorization', `Bearer ${token}`);

  const getByUsername = (username: string, token: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/users/username/${username}`)
      .set('Authorization', `Bearer ${token}`);

  const HANDLES = {
    twitter: 'mytwitter',
    tikTok: 'mytiktok',
    instagram: 'myinsta',
    youtube: 'mytube',
    facebook: 'myfb',
  } as const;

  it('returns the nested socials object with 5 keys (tikTok casing) and retains flat fields on both detail routes', async () => {
    const viewer = await seedUser(prisma);
    const subject = await seedUser(prisma);

    await prisma.user.update({
      where: { id: subject.id },
      data: { ...HANDLES },
    });

    const token = mintToken({ sub: viewer.id, email: viewer.email });

    const byId = await getById(subject.id, token);
    const byUsername = await getByUsername(subject.username, token);

    for (const res of [byId, byUsername]) {
      expect(res.status).toBe(200);

      const data = res.body.data;

      // Nested additive object: exactly the five canonical keys, tikTok casing.
      expect(Object.keys(data.socials).sort()).toEqual([
        'facebook',
        'instagram',
        'tikTok',
        'twitter',
        'youtube',
      ]);
      expect(data.socials).toEqual(HANDLES);

      // Flat fields retained for already-shipped builds.
      expect(data.twitter).toBe(HANDLES.twitter);
      expect(data.tikTok).toBe(HANDLES.tikTok);
      expect(data.instagram).toBe(HANDLES.instagram);
      expect(data.youtube).toBe(HANDLES.youtube);
      expect(data.facebook).toBe(HANDLES.facebook);
    }
  });

  it('returns socials as five nulls (not an error) when the user set no handles', async () => {
    const viewer = await seedUser(prisma);
    const subject = await seedUser(prisma);
    const token = mintToken({ sub: viewer.id, email: viewer.email });

    const res = await getById(subject.id, token);
    expect(res.status).toBe(200);
    expect(res.body.data.socials).toEqual({
      twitter: null,
      instagram: null,
      tikTok: null,
      youtube: null,
      facebook: null,
    });
  });
});
