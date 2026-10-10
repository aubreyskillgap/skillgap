import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * NOTF-01 authorization e2e (05-02 Task 3): `manage notifications` is required
 * on every broadcast route; super admin bypasses; the POST is throttled.
 */
describeDb('Broadcast authorization (e2e) — NOTF-01', () => {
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

  const postBroadcast = (token: string) =>
    request(app.getHttpServer())
      .post('/api/v1/broadcast')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Hello', body: 'World', segment: 'all' });

  const getCount = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/broadcast/recipients/count?segment=all')
      .set('Authorization', `Bearer ${token}`);

  const seedRecipient = async () => {
    const recipient = await seedUser(prisma);
    await prisma.pushToken.create({
      data: { userId: recipient.id, token: `ExpoPushToken[${recipient.id}]` },
    });
    return recipient;
  };

  it('returns 403 for a user without manage notifications', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({ sub: user.id, email: user.email });

    expect((await postBroadcast(token)).status).toBe(403);
    expect((await getCount(token)).status).toBe(403);
  });

  it('allows a user with manage notifications', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({
      sub: user.id,
      email: user.email,
      permissions: ['manage notifications'],
    });
    await seedRecipient();

    expect((await postBroadcast(token)).status).toBe(201);
    expect((await getCount(token)).status).toBe(200);
  });

  it('bypasses for a super admin without an explicit permission', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({
      sub: user.id,
      email: user.email,
      roles: ['super admin'],
    });
    await seedRecipient();

    expect((await postBroadcast(token)).status).toBe(201);
  });

  it('throttles the POST route (5/60s)', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({
      sub: user.id,
      email: user.email,
      permissions: ['manage notifications'],
    });
    await seedRecipient();

    let sawThrottle = false;
    for (let i = 0; i < 8; i += 1) {
      const res = await postBroadcast(token);
      if (res.status === 429) {
        sawThrottle = true;
        break;
      }
    }
    expect(sawThrottle).toBe(true);
  });
});
