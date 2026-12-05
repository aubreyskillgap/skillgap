import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { seedPlayer } from './helpers/contest-fixtures';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * NOTF-01/NOTF-02 audience resolution e2e (05-02 Task 3): segment ∪ picked-ids
 * union, dedupe, null-safe eligibility, malformed-token exclusion, the
 * count-preview endpoint, and the server-side zero-recipient 400 gate.
 */
describeDb('Broadcast audience (e2e) — NOTF-01/NOTF-02', () => {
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

  const addToken = (userId: string, token: string) =>
    prisma.pushToken.create({ data: { userId, token } });

  const getCount = (token: string, query: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/broadcast/recipients/count?${query}`)
      .set('Authorization', `Bearer ${token}`);

  const postBroadcast = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/v1/broadcast')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const seedAdminToken = async () => {
    const admin = await seedUser(prisma);
    return mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage notifications'],
    });
  };

  it('counts the distinct eligible audience per segment, excluding deleted/blocked/tokenless/malformed', async () => {
    const token = await seedAdminToken();

    const uActive = await seedUser(prisma);
    const uNull = await seedUser(prisma);
    const uDeleted = await seedUser(prisma);
    const uBlocked = await seedUser(prisma);
    const uTokenless = await seedUser(prisma);
    const uMalformed = await seedUser(prisma);
    const uOpen = await seedUser(prisma);
    const uOnline = await seedUser(prisma);
    const uPlayer = await seedPlayer(prisma);

    // Keep segment flags disjoint so per-segment counts are deterministic.
    await prisma.user.update({
      where: { id: uActive.id },
      data: { openToContest: false, isOnline: false },
    });
    await prisma.user.update({
      where: { id: uNull.id },
      data: { status: null, openToContest: false, isOnline: false },
    });
    await prisma.user.update({
      where: { id: uDeleted.id },
      data: { deletedAt: new Date(), openToContest: false, isOnline: false },
    });
    await prisma.user.update({
      where: { id: uBlocked.id },
      data: { status: 'blocked', openToContest: false, isOnline: false },
    });
    await prisma.user.update({
      where: { id: uMalformed.id },
      data: { openToContest: false, isOnline: false },
    });
    await prisma.user.update({
      where: { id: uOpen.id },
      data: { openToContest: true, isOnline: false },
    });
    await prisma.user.update({
      where: { id: uOnline.id },
      data: { openToContest: false, isOnline: true },
    });
    await prisma.user.update({
      where: { id: uPlayer.id },
      data: { openToContest: false, isOnline: false },
    });

    await addToken(uActive.id, 'ExpoPushToken[active]');
    await addToken(uNull.id, 'ExpoPushToken[null]');
    await addToken(uDeleted.id, 'ExpoPushToken[deleted]');
    await addToken(uBlocked.id, 'ExpoPushToken[blocked]');
    await addToken(uMalformed.id, 'not-a-token');
    await addToken(uOpen.id, 'ExpoPushToken[open]');
    await addToken(uOnline.id, 'ExpoPushToken[online]');
    await addToken(uPlayer.id, 'ExpoPushToken[player]');
    void uTokenless;

    // all = active + null + open + online + player (deleted/blocked/tokenless/malformed excluded)
    const all = await getCount(token, 'segment=all');
    expect(all.status).toBe(200);
    expect(all.body.data.count).toBe(5);

    // review HIGH regression guard: the null-status user is eligible.
    const online = await getCount(token, 'segment=onlineNow');
    expect(online.body.data.count).toBe(1);
    const open = await getCount(token, 'segment=openToContest');
    expect(open.body.data.count).toBe(1);
    const players = await getCount(token, 'segment=playersOnly');
    expect(players.body.data.count).toBe(1);
  });

  it('unions picked ids with the segment and dedupes', async () => {
    const token = await seedAdminToken();
    const uActive = await seedUser(prisma);
    const uOnline = await seedUser(prisma);
    await prisma.user.update({
      where: { id: uActive.id },
      data: { openToContest: false, isOnline: false },
    });
    await prisma.user.update({
      where: { id: uOnline.id },
      data: { openToContest: false, isOnline: true },
    });
    await addToken(uActive.id, 'ExpoPushToken[active]');
    await addToken(uOnline.id, 'ExpoPushToken[online]');

    // onlineNow alone = 1; adding uActive via userIds = 2.
    const union = await getCount(
      token,
      `segment=onlineNow&userIds=${uActive.id}`,
    );
    expect(union.body.data.count).toBe(2);

    // picking a user already in the segment dedupes back to 1.
    const dedup = await getCount(
      token,
      `segment=onlineNow&userIds=${uOnline.id}`,
    );
    expect(dedup.body.data.count).toBe(1);
  });

  it('returns a paginated searchable audience picker list', async () => {
    const token = await seedAdminToken();
    await seedUser(prisma, { username: 'pickable_alice' });

    const res = await request(app.getHttpServer())
      .get('/api/v1/broadcast/audience?search=pickable')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.data)).toBe(true);
    expect(res.body.data.data.length).toBeGreaterThan(0);
    expect(res.body.data.data[0]).toHaveProperty('username');
  });

  it('rejects a zero-recipient broadcast with 400 and enqueues nothing', async () => {
    const token = await seedAdminToken();
    // Only a token-less user exists -> no eligible recipients.
    await seedUser(prisma);

    const res = await postBroadcast(token, {
      title: 'Hello',
      body: 'World',
      segment: 'all',
    });

    expect(res.status).toBe(400);
    expect(await prisma.broadcast.count()).toBe(0);
  });
});
